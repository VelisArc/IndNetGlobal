/**
 * FX hedging & exposure math.
 *
 * Pure, deterministic functions for forward-rate computation, hedge ratio /
 * notional sizing, hedge-effectiveness testing (IAS 39 / IFRS 9 critical-terms
 * and dollar-offset methods), and mark-to-market unrealized P&L. All amounts
 * are rounded to 2 decimals; rates to 6 decimals.
 */

export type HedgeMathView = {
  notional: number;
  contractRate: number;
  spotRateAtInitiation: number;
  maturityDate: Date;
};

export type ExposureMathView = {
  amount: number;
  currency: string;
  dueDate: Date;
  spotRate: number;
};

const CENT = 100;
const RATE_SCALE = 1_000_000;

function round2(value: number): number {
  return Math.round(value * CENT) / CENT;
}

function round6(value: number): number {
  return Math.round(value * RATE_SCALE) / RATE_SCALE;
}

export { round2, round6 };

/**
 * Compute the outright forward rate from spot and interest-rate differential:
 * F = S * (1 + i_price * t) / (1 + i_base * t), where t = days/360.
 */
export function forwardRate(
  spot: number,
  priceInterestRate: number,
  baseInterestRate: number,
  days: number,
): number {
  const t = Math.max(0, days) / 360;
  const f = round6(spot * (1 + priceInterestRate * t) / (1 + baseInterestRate * t));
  return f;
}

/** Compute forward points = forward rate - spot rate. */
export function forwardPoints(forward: number, spot: number): number {
  return round6(forward - spot);
}

/**
 * Size the hedge notional for an exposure given a hedge ratio (percent of
 * exposure to hedge). Returns notional in the exposure currency.
 */
export function sizeHedgeNotional(exposureAmount: number, hedgeRatioPercent: number): number {
  const ratio = Math.min(100, Math.max(0, hedgeRatioPercent)) / 100;
  return round2(exposureAmount * ratio);
}

/**
 * Compute the hedge ratio achieved = hedge notional / exposure amount (percent).
 */
export function computeHedgeRatio(hedgeNotional: number, exposureAmount: number): number {
  if (!exposureAmount) return 0;
  return round2((hedgeNotional / exposureAmount) * 100);
}

/**
 * Dollar-offset effectiveness: compare the change in value of the hedging
 * instrument to the change in value of the hedged exposure. Returns the
 * effectiveness percentage (80-125 range generally considered effective under
 * IFRS 9 / IAS 39).
 */
export function dollarOffsetEffectiveness(
  instrumentChange: number,
  exposureChange: number,
): number {
  if (!exposureChange) return instrumentChange === 0 ? 100 : 0;
  return round2(Math.abs((instrumentChange / exposureChange) * 100));
}

/** Classify effectiveness result from a percentage. */
export function classifyEffectiveness(percent: number): 'effective' | 'ineffective' | 'watch' {
  if (percent >= 80 && percent <= 125) return 'effective';
  if ((percent >= 60 && percent < 80) || (percent > 125 && percent <= 140)) return 'watch';
  return 'ineffective';
}

/**
 * Compute mark-to-market value of a forward contract:
 * MtM = notional * (contractRate - currentSpot) / currentSpot (price currency).
 * For simplicity expressed in the notional currency units.
 */
export function markToMarketForward(
  notional: number,
  contractRate: number,
  currentSpot: number,
): number {
  return round2(notional * (contractRate - currentSpot));
}

/**
 * Unrealized P&L on an open forward = MtM value at current spot minus any
 * previously realized amount.
 */
export function unrealizedPl(
  mtmValue: number,
  previouslyRealized: number,
): number {
  return round2(mtmValue - previouslyRealized);
}

/**
 * Determine whether a hedge has matured relative to a reference date.
 */
export function isMatured(maturityDate: Date, referenceDate: Date): boolean {
  return new Date(maturityDate).getTime() <= new Date(referenceDate).getTime();
}

/**
 * Days between two dates (integer, used for forward-rate tenor).
 */
export function daysBetween(start: Date, end: Date): number {
  const ms = new Date(end).getTime() - new Date(start).getTime();
  return Math.max(0, Math.ceil(ms / (1000 * 60 * 60 * 24)));
}

export {
  forwardRate,
  forwardPoints,
  sizeHedgeNotional,
  computeHedgeRatio,
  dollarOffsetEffectiveness,
  classifyEffectiveness,
  markToMarketForward,
  unrealizedPl,
  isMatured,
  daysBetween,
};
