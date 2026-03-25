/**
 * @helixa/pact-verifier — Core verifier
 * 
 * Wraps PACT's verifyMandate with a Helixa cred gate.
 * Before a mandate is accepted, both grantor and grantee must meet
 * the configured credibility threshold.
 * 
 * This is Chamber 2 of the PACT integration — the Cred Gate.
 */

import type { Mandate, RevocationEntry } from '../pact-sdk/dist/types.js';
import { verifyMandate as pactVerify } from '../pact-sdk/dist/verifier.js';
import type { CredVerifyResult, CredResult, HelixaVerifierConfig } from './types.js';
import type { CredTier } from './types.js';
import { HelixaClient } from './client.js';
import { tierMeetsMinimum, TIER_THRESHOLDS } from './tiers.js';

// ---------------------------------------------------------------------------
// Extended verify result
// ---------------------------------------------------------------------------

export type PactHelixaResult =
  | { valid: true; grantorCred: CredResult; granteeCred: CredResult }
  | { valid: false; reason: string; grantorCred?: CredResult | null; granteeCred?: CredResult | null };

// ---------------------------------------------------------------------------
// Helixa-enhanced mandate verifier
// ---------------------------------------------------------------------------

export class HelixaVerifier {
  private client: HelixaClient;
  private minScore: number;
  private minTier?: CredTier;
  private requireSoulBound: boolean;

  constructor(config: HelixaVerifierConfig = {}) {
    this.client = new HelixaClient(config);
    this.minScore = config.minScore ?? 20; // MARGINAL minimum
    this.minTier = config.minTier;
    this.requireSoulBound = config.requireSoulBound ?? false;
  }

  /**
   * Verify a PACT mandate with Helixa cred gating.
   * 
   * Steps:
   * 1. Standard PACT verification (signature, expiry, revocation)
   * 2. Lookup grantor cred score
   * 3. Lookup grantee cred score
   * 4. Enforce minimum cred thresholds
   * 5. Optionally enforce soulbound requirement
   */
  async verifyMandate(
    mandate: Mandate,
    grantorSecret: string,
    revocationLedger: RevocationEntry[] = [],
    asOf?: string
  ): Promise<PactHelixaResult> {
    // Step 1: Standard PACT verification
    const pactResult = pactVerify(mandate, grantorSecret, revocationLedger, asOf);
    if (!pactResult.valid) {
      return { valid: false, reason: `pact:${pactResult.reason}` };
    }

    // Step 2-3: Lookup cred for both parties
    const [grantorCred, granteeCred] = await Promise.all([
      this.client.lookupCred(mandate.grantor),
      this.client.lookupCred(mandate.grantee),
    ]);

    // Step 4: Enforce cred thresholds
    const grantorCheck = this.checkCred(grantorCred, 'grantor');
    if (!grantorCheck.passed) {
      return { valid: false, reason: grantorCheck.reason, grantorCred, granteeCred };
    }

    const granteeCheck = this.checkCred(granteeCred, 'grantee');
    if (!granteeCheck.passed) {
      return { valid: false, reason: granteeCheck.reason, grantorCred, granteeCred };
    }

    return {
      valid: true,
      grantorCred: grantorCred!,
      granteeCred: granteeCred!,
    };
  }

  /**
   * Lightweight check — just verify an agent's cred without a mandate.
   * Useful for pre-flight checks before mandate creation.
   */
  async checkAgent(agentId: string): Promise<CredVerifyResult> {
    const cred = await this.client.lookupCred(agentId);
    return this.checkCred(cred, 'agent');
  }

  /**
   * Get raw cred data for an agent.
   */
  async getCred(agentId: string): Promise<CredResult | null> {
    return this.client.lookupCred(agentId);
  }

  private checkCred(
    cred: CredResult | null,
    role: string
  ): CredVerifyResult {
    if (!cred) {
      return { passed: false, cred: null, reason: `${role}:not_found` };
    }

    // Tier check (if configured)
    if (this.minTier && !tierMeetsMinimum(cred.tier, this.minTier)) {
      return {
        passed: false,
        cred,
        reason: `${role}:tier_too_low:${cred.tier}<${this.minTier}`,
      };
    }

    // Score check
    if (cred.score < this.minScore) {
      return {
        passed: false,
        cred,
        reason: `${role}:score_too_low:${cred.score}<${this.minScore}`,
      };
    }

    // Soulbound check
    if (this.requireSoulBound && !cred.soulBound) {
      return {
        passed: false,
        cred,
        reason: `${role}:not_soulbound`,
      };
    }

    return { passed: true, cred };
  }

  /** Clear the internal cred cache */
  clearCache(): void {
    this.client.clearCache();
  }
}
