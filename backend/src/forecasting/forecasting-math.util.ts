/**
 * Statistical forecasting primitives for the demand forecasting engine.
 *
 * Every function is pure and deterministic so the same history plus the same
 * parameters always produce the same forecast. The forecasting service is the
 * only place that touches the database; this module is exercised directly by
 * unit tests (`forecasting-math.util.spec.ts`).
 *
 * Implemented models:
 *  - Weighted moving average (WMA) over the trailing window.
 *  - Holt's linear exponential smoothing (level + trend), the default model.
 *  - Multiplicative monthly seasonality factors blended toward 1.0 when the
 *    history is too short to estimate them reliably.
 *  - Safety stock from a service-level z-score, including lead-time demand and
 *    lead-time variability terms.
 *  - Economic order quantity with an explicit holding-cost fraction.
 *  - Hold-out backtesting with MAPE, bias and hit-rate summaries.
 */

export interface SmoothingParams {
  /** Level smoothing factor for Holt's linear method (0 < alpha <= 1). */
  alpha: number;
  /** Trend smoothing factor for Holt's linear method (0 < beta <= 1). */
  beta: number;
  /** Seasonal smoothing factor (0 < gamma <= 1). */
  gamma: number;
}

export const DEFAULT_SMOOTHING: SmoothingParams = {
  alpha: 0.35,
  beta: 0.12,
  gamma: 0.25,
};

export interface SeasonalFactors {
  /** Multiplicative factor per calendar month (1-12). */
  byMonth: number[];
  /** Number of historical periods that carried a same-month observation. */
  samples: number;
  /** How much of the raw seasonal signal survived blending toward 1.0. */
  confidence: number;
}

export interface ForecastInput {
  /** Demand observations in chronological order, oldest first. */
  history: number[];
  /** Horizon length in periods. */
  horizon: number;
  /** Model to run. */
  model?: 'holt' | 'wma';
  /** Moving-average window used by the `wma` model. */
  window?: number;
  smoothing?: Partial<SmoothingParams>;
}

export interface ForecastPoint {
  /** 1-based period index from the end of history. */
  period: number;
  /** Calendar label of the forecast period (yyyy-mm). */
  period_key: string;
  value: number;
  /** Upper one-sigma band. */
  upper: number;
  /** Lower band, floored at zero demand. */
  lower: number;
  /** Seasonal factor that applied to this period. */
  seasonal_factor: number;
}

export interface ForecastResult {
  model: 'holt' | 'wma';
  points: ForecastPoint[];
  /** Average forecast demand per period over the horizon (deseasonalised base). */
  base_demand: number;
  /** Standard deviation of per-period demand across history. */
  sigma: number;
  seasonal: SeasonalFactors;
  /** Estimated linear trend added per period. */
  trend: number;
}

const EPSILON = 1e-9;

export function clamp(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return min;
  return Math.min(Math.max(value, min), max);
}

export function mean(values: number[]): number {
  if (values.length === 0) return 0;
  let sum = 0;
  for (const value of values) sum += value;
  return sum / values.length;
}

export function variance(values: number[]): number {
  if (values.length < 2) return 0;
  const avg = mean(values);
  let acc = 0;
  for (const value of values) acc += (value - avg) ** 2;
  return acc / (values.length - 1);
}

export function stdDev(values: number[]): number {
  return Math.sqrt(Math.max(0, variance(values)));
}

/**
 * Least-squares slope of demand against period index. A flat history returns 0
 * so a stable SKU never accumulates phantom drift.
 */
export function trendSlope(values: number[]): number {
  if (values.length < 2) return 0;
  const n = values.length;
  const xMean = (n - 1) / 2;
  const yMean = mean(values);
  let numerator = 0;
  let denominator = 0;
  for (let i = 0; i < n; i += 1) {
    const dx = i - xMean;
    numerator += dx * (values[i] - yMean);
    denominator += dx * dx;
  }
  if (denominator < EPSILON) return 0;
  return numerator / denominator;
}

/**
 * Weighted moving average with linearly decaying weights (newest observation
 * carries the largest weight). Falls back to the last observation when the
 * supplied window is not usable.
 */
export function weightedMovingAverage(values: number[], window = 3): number {
  if (values.length === 0) return 0;
  const size = clamp(Math.round(window), 1, 12);
  const slice = values.slice(-size);
  let numerator = 0;
  let denominator = 0;
  slice.forEach((value, index) => {
    const weight = index + 1;
    numerator += value * weight;
    denominator += weight;
  });
  if (denominator < EPSILON) return 0;
  return numerator / denominator;
}

/**
 * Multiplicative monthly seasonality. For each calendar month the factor is
 * (mean demand in that month) / (mean demand overall). Factors are blended
 * toward 1.0 by sample confidence so two observations in a single month do not
 * produce a 4x seasonal swing.
 */
export function seasonalFactorsByMonth(
  history: number[],
  /** ISO period keys (`yyyy-mm`) aligned with history; newer periods last. */
  periodKeys: string[],
): SeasonalFactors {
  const byMonth: number[] = Array.from({ length: 12 }, () => 0);
  const counts: number[] = Array.from({ length: 12 }, () => 0);
  if (periodKeys.length !== history.length) {
    return { byMonth: byMonth.map(() => 1), samples: 0, confidence: 0 };
  }
  for (let i = 0; i < history.length; i += 1) {
    const month = Number.parseInt(periodKeys[i].slice(5, 7), 10);
    if (!Number.isInteger(month) || month < 1 || month > 12) continue;
    byMonth[month - 1] += history[i];
    counts[month - 1] += 1;
  }
  const overall = mean(history);
  const factors: number[] = [];
  let samples = 0;
  for (let month = 0; month < 12; month += 1) {
    samples += counts[month];
    if (counts[month] === 0 || overall < EPSILON) {
      factors.push(1);
      continue;
    }
    const monthMean = byMonth[month] / counts[month];
    const raw = clamp(monthMean / overall, 0.25, 4);
    // Blending: with `n` same-month observations the factor keeps
    // `n / (n + prior)` of its raw signal and (prior)-weight of neutral 1.0.
    const prior = 2;
    const confidence = counts[month] / (counts[month] + prior);
    factors.push(1 + (raw - 1) * confidence);
  }
  return {
    byMonth: factors,
    samples,
    confidence: samples === 0 ? 0 : clamp(samples / 24, 0, 1),
  };
}

/**
 * Holt's linear exponential smoothing. Initialises level with the mean of the
 * first four observations and trend with their first/last difference, then
 * rolls forward using one-step-ahead forecasts. The h-step-ahead projection
 * from the end of history is `level + h * trend`, which keeps a linear ramp
 * from being multiplied by the series length.
 */
export function holtLinearForecast(
  history: number[],
  horizon: number,
  params: Partial<SmoothingParams> = {},
): { level: number; trend: number; points: number[]; sigma: number } {
  if (history.length === 0) {
    return { level: 0, trend: 0, points: Array(horizon).fill(0), sigma: 0 };
  }
  const alpha = clamp(params.alpha ?? DEFAULT_SMOOTHING.alpha, 0.01, 1);
  const beta = clamp(params.beta ?? DEFAULT_SMOOTHING.beta, 0.01, 1);
  const initWindow = Math.min(history.length, 4);
  const seed = history.slice(0, initWindow);
  let level = mean(seed);
  let trend =
    seed.length > 1 ? (seed[seed.length - 1] - seed[0]) / (seed.length - 1) : 0;
  const residuals: number[] = [];
  for (let i = 0; i < history.length; i += 1) {
    // One-step-ahead forecast made with the state available before seeing
    // observation i: level_{i-1} + trend_{i-1} (the seeded state for i = 0).
    const oneStep = i === 0 ? level : level + trend;
    residuals.push(history[i] - oneStep);
    if (i > 0) {
      const previousLevel = level;
      const forecast = previousLevel + trend;
      level = alpha * history[i] + (1 - alpha) * forecast;
      trend = beta * (level - previousLevel) + (1 - beta) * trend;
    } else {
      level = alpha * history[i] + (1 - alpha) * level;
    }
  }
  const sigma = stdDev(residuals);
  const points: number[] = [];
  for (let step = 1; step <= horizon; step += 1) {
    points.push(Math.max(0, level + trend * step));
  }
  return { level, trend, points, sigma };
}

/** Period key (`yyyy-mm`) for a date shifted by whole months. */
export function shiftPeriodKey(key: string, months: number): string {
  const match = /^(\d{4})-(\d{2})$/.exec(key);
  if (!match) return key;
  const year = Number.parseInt(match[1], 10);
  const month = Number.parseInt(match[2], 10);
  const total = year * 12 + (month - 1) + months;
  const nextYear = Math.floor(total / 12);
  const nextMonth = (total % 12) + 1;
  return `${nextYear}-${String(nextMonth).padStart(2, '0')}`;
}

/** Normal distribution quantile (z-score) for a service level 0.5–0.999. */
export function serviceLevelZScore(serviceLevel: number): number {
  const p = clamp(serviceLevel, 0.5, 0.999);
  // Acklam's inverse normal CDF approximation (absolute error < 1.15e-9).
  const a = [
    -3.969683028665376e1, 2.209460984245205e2, -2.759285104469687e2,
    1.38357751867269e2, -3.066479806614716e1, 2.506628277459239,
  ];
  const b = [
    -5.447609879822406e1, 1.615858368580409e2, -1.556989798598866e2,
    6.680131188771972e1, -1.328068155288572e1,
  ];
  const c = [
    -7.784894002430293e-3, -3.223964580411365e-1, -2.400758277161838,
    -2.549732539343734, 4.374664141464968, 2.938163982698783,
  ];
  const d = [
    7.784695709041462e-3, 3.224671290700398e-1, 2.445134137142996,
    3.754408661907416,
  ];
  const pLow = 0.02425;
  const pHigh = 1 - pLow;
  let q: number;
  let r: number;
  if (p < pLow) {
    q = Math.sqrt(-2 * Math.log(p));
    return (
      (((((c[0] * q + c[1]) * q + c[2]) * q + c[3]) * q + c[4]) * q + c[5]) /
      ((((d[0] * q + d[1]) * q + d[2]) * q + d[3]) * q + 1)
    );
  }
  if (p <= pHigh) {
    q = p - 0.5;
    r = q * q;
    return (
      (((((a[0] * r + a[1]) * r + a[2]) * r + a[3]) * r + a[4]) * r + a[5]) * q /
      (((((b[0] * r + b[1]) * r + b[2]) * r + b[3]) * r + b[4]) * r + 1)
    );
  }
  q = Math.sqrt(-2 * Math.log(1 - p));
  return (
    -(((((c[0] * q + c[1]) * q + c[2]) * q + c[3]) * q + c[4]) * q + c[5]) /
    ((((d[0] * q + d[1]) * q + d[2]) * q + d[3]) * q + 1)
  );
}

export interface SafetyStockInput {
  /** Mean demand per period (units). */
  dailyDemand: number;
  /** Standard deviation of per-period demand. */
  sigmaDemand: number;
  /** Lead time in periods. */
  leadTime: number;
  /** Standard deviation of lead time in periods (0 when deterministic). */
  sigmaLeadTime?: number;
  /** Desired service level (0.5–0.999). */
  serviceLevel: number;
}

/**
 * Safety stock for a continuous-review (s, Q) policy with both demand and
 * lead-time variability:
 *   z * sqrt(LT * sigma_d^2 + d^2 * sigma_lt^2)
 */
export function safetyStock(input: SafetyStockInput): number {
  const z = serviceLevelZScore(input.serviceLevel);
  const lt = Math.max(0, input.leadTime);
  const demandTerm = lt * input.sigmaDemand ** 2;
  const leadTerm =
    (input.sigmaLeadTime ?? 0) ** 2 * Math.max(0, input.dailyDemand) ** 2;
  return z * Math.sqrt(Math.max(0, demandTerm + leadTerm));
}

export interface EconomicOrderInput {
  /** Annualised (or per-cycle) demand in units. */
  demand: number;
  /** Fixed ordering cost per purchase order. */
  orderingCost: number;
  /** Holding cost as a fraction of unit value per cycle. */
  holdingRate: number;
  /** Unit value used to translate the holding rate into currency. */
  unitCost: number;
}

export function economicOrderQuantity(input: EconomicOrderInput): number {
  const annualHolding = Math.max(EPSILON, input.holdingRate * input.unitCost);
  const argument = (2 * input.demand * input.orderingCost) / annualHolding;
  if (argument <= 0) return 0;
  return Math.round(Math.sqrt(argument));
}

export interface ReorderPlanInput {
  /** Average per-period demand (deseasonalised). */
  demand: number;
  /** Per-period demand standard deviation. */
  sigmaDemand: number;
  leadTime: number;
  sigmaLeadTime?: number;
  serviceLevel: number;
  /** Review period length in periods (1 = continuous review). */
  reviewPeriod?: number;
  onHand: number;
  onOrder: number;
  orderingCost: number;
  holdingRate: number;
  unitCost: number;
  /** Minimum order quantity from the supplier, when known. */
  moq?: number;
  /** Lead-time units in a pack/case, when the SKU is only sold in multiples. */
  packSize?: number;
  budgetCeiling?: number;
  /**
   * Lot-sizing policy. `exact` (default) orders exactly what is needed to
   * return to the order-up-to level, which is what a stock-out-avoidance
   * workflow expects. `eoq` rounds the order up to a full economic order
   * quantity when the gap is smaller than the EOQ (fixed lot-size sourcing).
   */
  lotSizing?: 'exact' | 'eoq';
}

export interface ReorderPlan {
  reorderPoint: number;
  safetyStock: number;
  cycleStock: number;
  economicOrderQuantity: number;
  /** Final suggested quantity after MOQ, pack rounding and budget clamping. */
  suggestedQuantity: number;
  /** Why the quantity differs from the raw EOQ. */
  adjustments: string[];
  /** True when projected stock falls below the reorder point inside the horizon. */
  shouldReorder: boolean;
  /** Periods of cover remaining at forecast demand before stock-out. */
  coverPeriods: number;
  estimatedCost: number;
  /** Projected stock one review period from now (before receiving new stock). */
  projectedStock: number;
}

export function buildReorderPlan(input: ReorderPlanInput): ReorderPlan {
  const review = Math.max(1, Math.round(input.reviewPeriod ?? 1));
  const demand = Math.max(0, input.demand);
  const safety = safetyStock({
    dailyDemand: demand,
    sigmaDemand: input.sigmaDemand,
    leadTime: input.leadTime,
    sigmaLeadTime: input.sigmaLeadTime ?? 0,
    serviceLevel: input.serviceLevel,
  });
  // (s, S) policy: reorder point covers demand during lead time plus the
  // review period, with safety stock protecting both windows.
  const reorderPoint = demand * (input.leadTime + review) + safety;
  const cycleStock = demand * review;
  const eoq = economicOrderQuantity({
    // Demand is per monthly period, so annualised demand scales by 12.
    demand: demand * 12,
    orderingCost: input.orderingCost,
    holdingRate: input.holdingRate,
    unitCost: input.unitCost,
  });
  const available = Math.max(0, input.onHand + input.onOrder - safety);
  const rawTarget = Math.max(0, reorderPoint + cycleStock - available);
  const adjustments: string[] = [];
  // `exact` orders only the shortfall; `eoq` tops the order up to a full
  // economic quantity when the shortfall is smaller.
  let quantity =
    input.lotSizing === 'eoq' && rawTarget > 0
      ? Math.max(rawTarget, eoq)
      : rawTarget;
  if (input.moq && input.moq > 0 && quantity < input.moq) {
    quantity = input.moq;
    adjustments.push('raised to supplier minimum order quantity');
  }
  if (input.packSize && input.packSize > 1) {
    const rounded = Math.ceil(quantity / input.packSize) * input.packSize;
    if (rounded !== quantity) {
      adjustments.push('rounded up to pack size');
    }
    quantity = rounded;
  }
  if (input.budgetCeiling && input.budgetCeiling > 0) {
    const affordable = Math.floor(input.budgetCeiling / Math.max(EPSILON, input.unitCost));
    if (affordable <= 0) {
      adjustments.push('budget ceiling below one unit: no order suggested');
      quantity = 0;
    } else if (affordable < quantity) {
      adjustments.push('clamped to remaining budget ceiling');
      quantity = input.packSize && input.packSize > 1
        ? Math.max(1, Math.floor(affordable / input.packSize) * input.packSize)
        : affordable;
    }
  }
  const projectedStock = Math.max(0, input.onHand + input.onOrder - cycleStock);
  const coverPeriods = demand > EPSILON ? projectedStock / demand : Number.POSITIVE_INFINITY;
  const shouldReorder =
    quantity > 0 && projectedStock <= reorderPoint + cycleStock;
  return {
    reorderPoint: round2(reorderPoint),
    safetyStock: round2(safety),
    cycleStock: round2(cycleStock),
    economicOrderQuantity: eoq,
    suggestedQuantity: round2(quantity),
    adjustments,
    shouldReorder,
    coverPeriods: Number.isFinite(coverPeriods) ? round2(coverPeriods) : coverPeriods,
    estimatedCost: round2(quantity * input.unitCost),
    projectedStock: round2(projectedStock),
  };
}

export function round2(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.round(value * 100) / 100;
}

export interface BacktestSummary {
  /** Mean absolute percentage error over hold-out periods (%). */
  mape: number;
  /** Mean error; positive means the model under-forecast. */
  bias: number;
  /** Share of hold-out periods within one sigma of the forecast. */
  hitRate: number;
  periods: number;
}

/**
 * Hold-out backtest: fits the model on all but the last `holdout` periods and
 * scores the retained periods. Returns neutral scores when there is not enough
 * history to backtest honestly.
 */
export function backtest(
  history: number[],
  periodKeys: string[],
  model: 'holt' | 'wma',
  holdout = 3,
  smoothing?: Partial<SmoothingParams>,
  window = 3,
): BacktestSummary {
  if (history.length < holdout + 3) {
    return { mape: 0, bias: 0, hitRate: 0, periods: 0 };
  }
  const train = history.slice(0, history.length - holdout);
  const actual = history.slice(-holdout);
  const keys = periodKeys.slice(-holdout);
  const fitted =
    model === 'wma'
      ? weightedMovingAverage(train, window)
      : holtLinearForecast(
          train,
          holdout,
          smoothing,
        ).points;
  const seasonal = seasonalFactorsByMonth(train, periodKeys.slice(0, train.length));
  let absPctSum = 0;
  let biasSum = 0;
  let hits = 0;
  let counted = 0;
  for (let i = 0; i < holdout; i += 1) {
    const factor = seasonal.byMonth[Number.parseInt(keys[i].slice(5, 7), 10) - 1] || 1;
    const predicted = (fitted[i] ?? 0) * factor;
    const error = actual[i] - predicted;
    biasSum += error;
    if (actual[i] > EPSILON) {
      absPctSum += Math.abs(error / actual[i]);
      counted += 1;
    }
    const tolerance = Math.max(
      Math.abs(predicted) * 0.25,
      Math.sqrt(Math.max(0, predicted)),
    );
    if (Math.abs(error) <= tolerance) hits += 1;
  }
  return {
    mape: counted === 0 ? 0 : round2((absPctSum / counted) * 100),
    bias: round2(biasSum / holdout),
    hitRate: round2(hits / holdout),
    periods: holdout,
  };
}

/** Confidence grade derived from history depth and backtest MAPE. */
export function forecastGrade(
  historyLength: number,
  mape: number,
): 'insufficient_data' | 'provisional' | 'reliable' {
  if (historyLength < 6) return 'insufficient_data';
  if (mape === 0) return 'provisional';
  return mape <= 30 ? 'reliable' : 'provisional';
}