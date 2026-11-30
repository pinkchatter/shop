/** Odds are stored as shares of this total. */
export const WEIGHT_TOTAL = 1_000_000;

/** Steepest tilt towards cheap prizes the solver may use. */
const MAX_TILT = 8;

export interface Budget {
  /** Stars a case may pay out per opening on average. */
  payout: { min: number; target: number; max: number };
  /** Prize values the case prefers to hold. */
  range: { min: number; max: number };
}

/** Average prize value when each prize is weighted by value^-tilt; falls as the tilt grows. */
function average(pool: number[], tilt: number): number {
  let sum = 0;
  let total = 0;
  for (const value of pool) {
    const share = (value / pool[0]) ** -tilt;
    sum += value * share;
    total += share;
  }
  return sum / total;
}

/**
 * Chooses which prizes go into a case and how likely each one is, so that the case pays out
 * `payout.target` on average whatever the prizes currently cost.
 *
 * Prizes inside `range` are taken first; cheaper or pricier ones are added only when the target
 * cannot be reached without them. A cheaper prize is never less likely than a pricier one.
 *
 * Returns one weight per value (0 = not in the case), or null when no mix stays within the
 * payout limits. A case without a mix must stay closed.
 */
export function balance(values: number[], { payout, range }: Budget): number[] | null {
  const order = values.map((_, i) => i).sort((a, b) => values[a] - values[b]);
  const sorted = order.map((i) => values[i]);
  const last = sorted.length - 1;
  if (last < 0) return null;

  let lo = Math.min(sorted.filter((v) => v < range.min).length, last);
  let hi = Math.max(sorted.filter((v) => v <= range.max).length - 1, lo);
  for (;;) {
    const pool = sorted.slice(lo, hi + 1);
    if (average(pool, 0) < payout.target) {
      if (hi === last) return null;
      hi++;
    } else if (average(pool, MAX_TILT) > payout.target) {
      if (lo === 0) return null;
      lo--;
    } else break;
  }

  const pool = sorted.slice(lo, hi + 1);
  let flat = 0;
  let steep = MAX_TILT;
  for (let i = 0; i < 60; i++) {
    const mid = (flat + steep) / 2;
    if (average(pool, mid) > payout.target) flat = mid;
    else steep = mid;
  }

  const shares = pool.map((value) => (value / pool[0]) ** -steep);
  const total = shares.reduce((sum, share) => sum + share, 0);
  const weights = shares.map((share) => Math.max(1, Math.floor((share / total) * WEIGHT_TOTAL)));
  // The cheapest prize absorbs the rounding remainder, which can only lower the payout.
  weights[0] += WEIGHT_TOTAL - weights.reduce((sum, weight) => sum + weight, 0);

  const paid = pool.reduce((sum, value, i) => sum + value * weights[i], 0) / WEIGHT_TOTAL;
  if (weights[0] < 1 || paid < payout.min || paid > payout.max) return null;

  const result = values.map(() => 0);
  weights.forEach((weight, i) => (result[order[lo + i]] = weight));
  return result;
}
