/**
 * @helixa/pact-verifier
 * Helixa Cred gate for PACT Protocol mandates
 * 
 * Chamber 2 integration: agents must meet credibility thresholds
 * before mandates are issued or accepted.
 * 
 * @version 0.1.0
 */

// Core verifier
export { HelixaVerifier } from './verifier.ts';
export type { PactHelixaResult } from './verifier.ts';

// API client
export { HelixaClient } from './client.ts';

// Middleware
export { helixaCredGate } from './middleware.js';

// Types
export type {
  CredTier,
  CredResult,
  CredVerifyResult,
  HelixaVerifierConfig,
} from './types.ts';

// Tier utilities
export {
  TIER_THRESHOLDS,
  TIER_ORDER,
  tierFromScore,
  compareTiers,
  tierMeetsMinimum,
} from './tiers.ts';
