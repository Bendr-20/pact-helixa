/**
 * @helixa/pact-verifier — Core verifier
 * Chamber 2: Cred Gate for PACT Protocol mandates
 */

import { verifyMandate as pactVerify } from '../pact-sdk/dist/verifier.js';
import { HelixaClient } from './client.js';
import { tierMeetsMinimum } from './tiers.js';

export class HelixaVerifier {
  constructor(config = {}) {
    this.client = new HelixaClient(config);
    this.minScore = config.minScore ?? 20;
    this.minTier = config.minTier;
    this.requireSoulBound = config.requireSoulBound ?? false;
  }

  /**
   * Verify a PACT mandate with Helixa cred gating.
   * 1. Standard PACT verification (signature, expiry, revocation)
   * 2. Lookup grantor + grantee cred
   * 3. Enforce thresholds
   */
  async verifyMandate(mandate, grantorSecret, revocationLedger = [], asOf) {
    // Step 1: Standard PACT verification
    const pactResult = pactVerify(mandate, grantorSecret, revocationLedger, asOf);
    if (!pactResult.valid) {
      return { valid: false, reason: `pact:${pactResult.reason}` };
    }

    // Step 2: Lookup cred
    const [grantorCred, granteeCred] = await Promise.all([
      this.client.lookupCred(mandate.grantor),
      this.client.lookupCred(mandate.grantee),
    ]);

    // Step 3: Enforce thresholds
    const grantorCheck = this._checkCred(grantorCred, 'grantor');
    if (!grantorCheck.passed) {
      return { valid: false, reason: grantorCheck.reason, grantorCred, granteeCred };
    }

    const granteeCheck = this._checkCred(granteeCred, 'grantee');
    if (!granteeCheck.passed) {
      return { valid: false, reason: granteeCheck.reason, grantorCred, granteeCred };
    }

    return { valid: true, grantorCred, granteeCred };
  }

  /** Pre-flight check for a single agent */
  async checkAgent(agentId) {
    const cred = await this.client.lookupCred(agentId);
    return this._checkCred(cred, 'agent');
  }

  /** Get raw cred data */
  async getCred(agentId) {
    return this.client.lookupCred(agentId);
  }

  _checkCred(cred, role) {
    if (!cred) return { passed: false, cred: null, reason: `${role}:not_found` };

    if (this.minTier && !tierMeetsMinimum(cred.tier, this.minTier)) {
      return { passed: false, cred, reason: `${role}:tier_too_low:${cred.tier}<${this.minTier}` };
    }
    if (cred.score < this.minScore) {
      return { passed: false, cred, reason: `${role}:score_too_low:${cred.score}<${this.minScore}` };
    }
    if (this.requireSoulBound && !cred.soulBound) {
      return { passed: false, cred, reason: `${role}:not_soulbound` };
    }
    return { passed: true, cred };
  }

  clearCache() { this.client.clearCache(); }
}
