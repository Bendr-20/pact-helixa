/** Tier thresholds (inclusive lower bound) */
export const TIER_THRESHOLDS = { JUNK: 0, MARGINAL: 15, QUALIFIED: 35, PRIME: 55, PREFERRED: 75 };
export const TIER_ORDER = ['JUNK', 'MARGINAL', 'QUALIFIED', 'PRIME', 'PREFERRED'];

export function tierFromScore(score) {
  if (score >= 75) return 'PREFERRED';
  if (score >= 55) return 'PRIME';
  if (score >= 35) return 'QUALIFIED';
  if (score >= 15) return 'MARGINAL';
  return 'JUNK';
}

export function compareTiers(a, b) {
  return Math.sign(TIER_ORDER.indexOf(a) - TIER_ORDER.indexOf(b));
}

export function tierMeetsMinimum(tier, minTier) {
  return compareTiers(tier, minTier) >= 0;
}
