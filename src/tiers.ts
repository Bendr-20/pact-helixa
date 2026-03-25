/**
 * @helixa/pact-verifier — Cred tier definitions
 * The Five Tiers of The Credence
 */

import type { CredTier } from './types.ts';

/** Tier thresholds (inclusive lower bound) */
export const TIER_THRESHOLDS: Record<CredTier, number> = {
  JUNK: 0,
  MARGINAL: 15,
  QUALIFIED: 35,
  PRIME: 55,
  PREFERRED: 75,
};

/** Ordered tiers from lowest to highest */
export const TIER_ORDER: CredTier[] = [
  'JUNK',
  'MARGINAL',
  'QUALIFIED',
  'PRIME',
  'PREFERRED',
];

/** Get tier from score */
export function tierFromScore(score: number): CredTier {
  if (score >= TIER_THRESHOLDS.PREFERRED) return 'PREFERRED';
  if (score >= TIER_THRESHOLDS.PRIME) return 'PRIME';
  if (score >= TIER_THRESHOLDS.QUALIFIED) return 'QUALIFIED';
  if (score >= TIER_THRESHOLDS.MARGINAL) return 'MARGINAL';
  return 'JUNK';
}

/** Compare tiers: returns -1, 0, or 1 */
export function compareTiers(a: CredTier, b: CredTier): number {
  const ai = TIER_ORDER.indexOf(a);
  const bi = TIER_ORDER.indexOf(b);
  return Math.sign(ai - bi);
}

/** Check if tier meets minimum */
export function tierMeetsMinimum(tier: CredTier, minTier: CredTier): boolean {
  return compareTiers(tier, minTier) >= 0;
}
