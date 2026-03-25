/**
 * @helixa/pact-verifier — Type definitions
 */

/** Cred tier as defined by The Credence */
export type CredTier = 'JUNK' | 'MARGINAL' | 'QUALIFIED' | 'PRIME' | 'PREFERRED';

/** Result of a Helixa cred lookup */
export interface CredResult {
  /** Agent identifier (ERC-8004 token ID, wallet, or DID) */
  agentId: string;
  /** Cred score 0-100 */
  score: number;
  /** Cred tier */
  tier: CredTier;
  /** When the score was last computed */
  scoredAt: string;
  /** Whether the agent has a soulbound identity */
  soulBound: boolean;
}

/** Configuration for the Helixa PACT verifier */
export interface HelixaVerifierConfig {
  /** Helixa API base URL (default: https://api.helixa.xyz) */
  apiUrl?: string;
  /** API key for authenticated requests (optional, uses x402 if omitted) */
  apiKey?: string;
  /** Minimum cred score to pass verification (default: 20 = MARGINAL) */
  minScore?: number;
  /** Minimum cred tier to pass verification (overrides minScore if set) */
  minTier?: CredTier;
  /** Whether soulbound identity is required (default: false) */
  requireSoulBound?: boolean;
  /** Cache TTL in milliseconds (default: 300000 = 5 min) */
  cacheTtlMs?: number;
}

/** Cred verification result */
export type CredVerifyResult =
  | { passed: true; cred: CredResult; reason?: undefined }
  | { passed: false; cred: CredResult | null; reason: string };
