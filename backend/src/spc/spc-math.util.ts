/**
 * Statistical Process Control (SPC) and process-capability mathematics.
 *
 * This file is deliberately pure: no Nest, no TypeORM, no I/O. Every function
 * is deterministic and side-effect free so the control-limit maths can be
 * audited, unit-tested and reused by other modules (production planning,
 * incoming quality inspection, customer returns) without dragging in the
 * persistence layer.
 *
 * Reference standards implemented here:
 *  - AIAG SPC manual, 2nd edition (X-bar/R, X-bar/S, I-MR, c, u, p, np charts)
 *  - NIST/SEMATECH e-Handbook of Statistical Methods (capability indices)
 *  - ISO 22514-2 (process capability and performance)
 *
 * Design rules:
 *  - Sample standard deviation (n-1) is used throughout; the population
 *    estimator is only used where a finite population is explicitly declared.
 *  - Control limits are *estimated* from the data (Phase I). They are never
 *    confused with specification limits (LSL/USL), which come from the
 *    customer or the design authority.
 *  - Every divisor is guarded: a chart that cannot be computed reports
 *    `undefined` rather than NaN or Infinity.
 */

/** Supported chart families. */
export const SPC_CHART_TYPES = [
  'xbar_r',
  'xbar_s',
  'i_mr',
  'c',
  'u',
  'p',
  'np',
] as const;
export type SpcChartType = (typeof SPC_CHART_TYPES)[number];

/** Lifecycle states of a control chart definition. */
export const SPC_CHART_STATUSES = [
  'draft',
  'active',
  'paused',
  'archived',
] as const;
export type SpcChartStatus = (typeof SPC_CHART_STATUSES)[number];

/** Variable charts require a continuous measurement; attribute charts require counts. */
export const VARIABLE_CHART_TYPES: readonly SpcChartType[] = [
  'xbar_r',
  'xbar_s',
  'i_mr',
];
export const ATTRIBUTE_CHART_TYPES: readonly SpcChartType[] = ['c', 'u', 'p', 'np'];

/**
 * AIAG constant tables. Indexed by subgroup size `n` (2..25).
 * `A2` scales the range chart into the X-bar chart limits.
 * `D3`/`D4` bound the range chart itself.
 * `B3`/`B4` bound the standard-deviation chart.
 */
export const A2_CONSTANTS: Readonly<Record<number, number>> = {
  2: 1.880,
  3: 1.023,
  4: 0.729,
  5: 0.577,
  6: 0.483,
  7: 0.419,
  8: 0.373,
  9: 0.337,
  10: 0.308,
  11: 0.285,
  12: 0.266,
  13: 0.249,
  14: 0.235,
  15: 0.223,
  16: 0.212,
  17: 0.203,
  18: 0.194,
  19: 0.187,
  20: 0.180,
  21: 0.173,
  22: 0.167,
  23: 0.162,
  24: 0.157,
  25: 0.153,
};

export const D3_CONSTANTS: Readonly<Record<number, number>> = {
  2: 0,
  3: 0,
  4: 0,
  5: 0,
  6: 0,
  7: 0.23,
  8: 0.32,
  9: 0.36,
  10: 0.41,
  11: 0.45,
  12: 0.48,
  13: 0.51,
  14: 0.54,
  15: 0.56,
  16: 0.59,
  17: 0.61,
  18: 0.64,
  19: 0.66,
  20: 0.68,
  21: 0.70,
  22: 0.72,
  23: 0.74,
  24: 0.76,
  25: 0.78,
};

export const D4_CONSTANTS: Readonly<Record<number, number>> = {
  2: 3.267,
  3: 2.574,
  4: 2.282,
  5: 2.114,
  6: 2.004,
  7: 1.924,
  8: 1.864,
  9: 1.816,
  10: 1.777,
  11: 1.744,
  12: 1.717,
  13: 1.693,
  14: 1.672,
  15: 1.653,
  16: 1.637,
  17: 1.622,
  18: 1.608,
  19: 1.597,
  20: 1.585,
  21: 1.575,
  22: 1.566,
  23: 1.557,
  24: 1.548,
  25: 1.541,
};

export const B3_CONSTANTS: Readonly<Record<number, number>> = {
  2: 0,
  3: 0,
  4: 0,
  5: 0,
  6: 0.03,
  7: 0.08,
  8: 0.12,
  9: 0.15,
  10: 0.18,
  11: 0.21,
  12: 0.23,
  13: 0.25,
  14: 0.27,
  15: 0.29,
  16: 0.31,
  17: 0.32,
  18: 0.34,
  19: 0.35,
  20: 0.36,
  21: 0.37,
  22: 0.38,
  23: 0.39,
  24: 0.40,
  25: 0.41,
};

export const B4_CONSTANTS: Readonly<Record<number, number>> = {
  2: 3.267,
  3: 2.572,
  4: 2.568,
  5: 2.660,
  6: 2.709,
  7: 2.797,
  8: 2.855,
  9: 2.912,
  10: 2.959,
  11: 3.006,
  12: 3.051,
  13: 3.094,
  14: 3.135,
  15: 3.175,
  16: 3.214,
  17: 3.251,
  18: 3.287,
  19: 3.322,
  20: 3.356,
  21: 3.390,
  22: 3.422,
  23: 3.454,
  24: 3.484,
  25: 3.514,
};

/** d2 converts the average range into a standard-deviation estimate. */
export const D2_CONSTANT = 1.128;
/** d3 converts the average moving range into a standard-deviation estimate. */
export const D3_MOVING_RANGE_CONSTANT = 1.128;

/** Maximum subgroup size supported by the AIAG constant tables. */
export const MAX_SUBGROUP_SIZE = 25;
/** Minimum number of subgroups required before limits are meaningful (AIAG). */
export const MIN_SUBGROUPS_FOR_LIMITS = 2;

export interface DescriptiveStats {
  count: number;
  mean: number;
  /** Sample standard deviation (n-1 denominator). */
  stdDev: number;
  min: number;
  max: number;
  range: number;
}

/**
 * Arithmetic mean. Returns `undefined` for an empty sample rather than NaN so
 * callers can distinguish "no data" from "a real zero".
 */
export function mean(values: readonly number[]): number | undefined {
  if (!values.length) return undefined;
  let sum = 0;
  for (const value of values) sum += value;
  return sum / values.length;
}

/**
 * Sample standard deviation using the Bessel-corrected (n-1) denominator.
 * A single observation has no dispersion, so the result is 0.
 */
export function sampleStdDev(values: readonly number[]): number | undefined {
  if (!values.length) return undefined;
  if (values.length === 1) return 0;
  const avg = mean(values)!;
  let sumSquares = 0;
  for (const value of values) {
    const delta = value - avg;
    sumSquares += delta * delta;
  }
  return Math.sqrt(sumSquares / (values.length - 1));
}

/**
 * Full descriptive summary used by the service layer and the UI.
 *
 * Named `describeStats` rather than `describe`: a module-level export called
 * `describe` shadows Jest's own global in every spec that imports it.
 */
export function describeStats(
  values: readonly number[],
): DescriptiveStats | undefined {
  if (!values.length) return undefined;
  const avg = mean(values)!;
  let min = values[0];
  let max = values[0];
  for (const value of values) {
    if (value < min) min = value;
    if (value > max) max = value;
  }
  return {
    count: values.length,
    mean: avg,
    stdDev: sampleStdDev(values)!,
    min,
    max,
    range: max - min,
  };
}

/** Range of a subgroup: max - min. */
export function rangeOf(values: readonly number[]): number | undefined {
  if (!values.length) return undefined;
  let min = values[0];
  let max = values[0];
  for (const value of values) {
    if (value < min) min = value;
    if (value > max) max = value;
  }
  return max - min;
}

/**
 * Split a flat observation list into fixed-size subgroups.
 *
 * The final subgroup is kept only when it is complete; a partial trailing
 * subgroup would bias the range and standard-deviation estimators and is
 * therefore discarded (and reported through `discardedObservations`).
 */
export function toSubgroups(
  values: readonly number[],
  subgroupSize: number,
): { subgroups: number[][]; discardedObservations: number } {
  if (!Number.isInteger(subgroupSize) || subgroupSize < 1) {
    return { subgroups: [], discardedObservations: values.length };
  }
  const subgroups: number[][] = [];
  const usable = Math.floor(values.length / subgroupSize) * subgroupSize;
  for (let start = 0; start < usable; start += subgroupSize) {
    subgroups.push(values.slice(start, start + subgroupSize));
  }
  return { subgroups, discardedObservations: values.length - usable };
}

export interface ControlLimits {
  centerLine: number;
  ucl: number;
  lcl: number;
  /** Process standard-deviation estimate used to derive the limits. */
  sigma: number;
  /** Number of subgroups/points the limits were estimated from. */
  sampleSize: number;
}

/**
 * X-bar / R chart limits.
 *
 * CL = X-double-bar, UCL/LCL = X-double-bar +/- A2 * R-bar, and the
 * dispersion estimate is sigma = R-bar / d2.
 */
export function xbarRLimits(
  subgroups: readonly number[][],
): ControlLimits | undefined {
  if (subgroups.length < MIN_SUBGROUPS_FOR_LIMITS) return undefined;
  const sizes = new Set(subgroups.map((s) => s.length));
  if (sizes.size !== 1) return undefined;
  const n = subgroups[0].length;
  if (n < 2 || n > MAX_SUBGROUP_SIZE) return undefined;

  const means = subgroups.map((s) => mean(s)!);
  const ranges = subgroups.map((s) => rangeOf(s)!);
  const grandMean = mean(means)!;
  const rBar = mean(ranges)!;
  const a2 = A2_CONSTANTS[n];
  if (a2 === undefined) return undefined;

  const sigma = rBar / D2_CONSTANT;
  return {
    centerLine: grandMean,
    ucl: grandMean + a2 * rBar,
    lcl: grandMean - a2 * rBar,
    sigma,
    sampleSize: subgroups.length,
  };
}

/**
 * X-bar / S chart limits.
 *
 * Uses the standard-deviation chart for small subgroups where the range
 * estimator becomes inefficient (typically n <= 10).
 */
export function xbarSLimits(
  subgroups: readonly number[][],
): ControlLimits | undefined {
  if (subgroups.length < MIN_SUBGROUPS_FOR_LIMITS) return undefined;
  const sizes = new Set(subgroups.map((s) => s.length));
  if (sizes.size !== 1) return undefined;
  const n = subgroups[0].length;
  if (n < 2 || n > MAX_SUBGROUP_SIZE) return undefined;

  const means = subgroups.map((s) => mean(s)!);
  const stdDevs = subgroups.map((s) => sampleStdDev(s)!);
  const grandMean = mean(means)!;
  const sBar = mean(stdDevs)!;
  const a2 = A2_CONSTANTS[n];
  const b3 = B3_CONSTANTS[n];
  const b4 = B4_CONSTANTS[n];
  if (a2 === undefined || b3 === undefined || b4 === undefined) return undefined;

  return {
    centerLine: grandMean,
    ucl: grandMean + a2 * sBar,
    lcl: grandMean - a2 * sBar,
    sigma: sBar,
    sampleSize: subgroups.length,
  };
}

/**
 * I-MR (individuals and moving range) chart limits for single observations.
 */
export function iMrLimits(values: readonly number[]): ControlLimits | undefined {
  if (values.length < MIN_SUBGROUPS_FOR_LIMITS) return undefined;
  const movingRanges: number[] = [];
  for (let i = 1; i < values.length; i += 1) {
    movingRanges.push(Math.abs(values[i] - values[i - 1]));
  }
  if (!movingRanges.length) return undefined;

  const grandMean = mean(values)!;
  const mrBar = mean(movingRanges)!;
  const sigma = mrBar / D3_MOVING_RANGE_CONSTANT;
  return {
    centerLine: grandMean,
    ucl: grandMean + 3 * sigma,
    lcl: grandMean - 3 * sigma,
    sigma,
    sampleSize: values.length,
  };
}

/**
 * `c` chart limits for the count of defects per inspection unit.
 */
export function cLimits(defectCounts: readonly number[]): ControlLimits | undefined {
  if (defectCounts.length < MIN_SUBGROUPS_FOR_LIMITS) return undefined;
  const cBar = mean(defectCounts)!;
  const sigma = Math.sqrt(cBar);
  return {
    centerLine: cBar,
    ucl: cBar + 3 * sigma,
    lcl: Math.max(0, cBar - 3 * sigma),
    sigma,
    sampleSize: defectCounts.length,
  };
}

/**
 * `u` chart limits for defects per unit when sample size varies.
 */
export function uLimits(
  defectCounts: readonly number[],
  unitsInspected: readonly number[],
): ControlLimits | undefined {
  if (defectCounts.length !== unitsInspected.length) return undefined;
  if (defectCounts.length < MIN_SUBGROUPS_FOR_LIMITS) return undefined;
  let totalDefects = 0;
  let totalUnits = 0;
  for (let i = 0; i < defectCounts.length; i += 1) {
    const units = unitsInspected[i];
    if (!Number.isFinite(units) || units <= 0) return undefined;
    totalDefects += defectCounts[i];
    totalUnits += units;
  }
  if (totalUnits <= 0) return undefined;

  const uBar = totalDefects / totalUnits;
  const sigma = Math.sqrt(uBar / totalUnits);
  return {
    centerLine: uBar,
    ucl: uBar + 3 * sigma,
    lcl: Math.max(0, uBar - 3 * sigma),
    sigma,
    sampleSize: defectCounts.length,
  };
}

/**
 * `p` chart limits for the proportion of defective units.
 */
export function pLimits(
  defectCounts: readonly number[],
  unitsInspected: readonly number[],
): ControlLimits | undefined {
  if (defectCounts.length !== unitsInspected.length) return undefined;
  if (defectCounts.length < MIN_SUBGROUPS_FOR_LIMITS) return undefined;
  let totalDefects = 0;
  let totalUnits = 0;
  for (let i = 0; i < defectCounts.length; i += 1) {
    const units = unitsInspected[i];
    if (!Number.isFinite(units) || units <= 0) return undefined;
    totalDefects += defectCounts[i];
    totalUnits += units;
  }
  if (totalUnits <= 0) return undefined;

  const pBar = totalDefects / totalUnits;
  const sigma = Math.sqrt((pBar * (1 - pBar)) / totalUnits);
  return {
    centerLine: pBar,
    ucl: Math.min(1, pBar + 3 * sigma),
    lcl: Math.max(0, pBar - 3 * sigma),
    sigma,
    sampleSize: defectCounts.length,
  };
}

/**
 * `np` chart limits for the number of defective units (constant n).
 */
export function npLimits(
  defectCounts: readonly number[],
  subgroupSize: number,
): ControlLimits | undefined {
  if (!Number.isInteger(subgroupSize) || subgroupSize <= 0) return undefined;
  if (defectCounts.length < MIN_SUBGROUPS_FOR_LIMITS) return undefined;

  const pBar = mean(defectCounts)! / subgroupSize;
  const sigma = Math.sqrt(subgroupSize * pBar * (1 - pBar));
  return {
    centerLine: pBar * subgroupSize,
    ucl: Math.min(subgroupSize, pBar * subgroupSize + 3 * sigma),
    lcl: Math.max(0, pBar * subgroupSize - 3 * sigma),
    sigma,
    sampleSize: defectCounts.length,
  };
}

/**
 * Dispatch to the correct estimator for a chart family.
 *
 * `observations` are raw values for variable charts, defect counts for
 * attribute charts. `unitsInspected` is only used by `u` and `p`.
 */
export function computeControlLimits(
  chartType: SpcChartType,
  observations: readonly number[],
  options: { subgroupSize?: number; unitsInspected?: readonly number[] } = {},
): ControlLimits | undefined {
  switch (chartType) {
    case 'xbar_r': {
      const size = options.subgroupSize ?? 1;
      const { subgroups } = toSubgroups(observations, size);
      return xbarRLimits(subgroups);
    }
    case 'xbar_s': {
      const size = options.subgroupSize ?? 1;
      const { subgroups } = toSubgroups(observations, size);
      return xbarSLimits(subgroups);
    }
    case 'i_mr':
      return iMrLimits(observations);
    case 'c':
      return cLimits(observations);
    case 'u':
      return options.unitsInspected
        ? uLimits(observations, options.unitsInspected)
        : undefined;
    case 'p':
      return options.unitsInspected
        ? pLimits(observations, options.unitsInspected)
        : undefined;
    case 'np':
      return options.subgroupSize
        ? npLimits(observations, options.subgroupSize)
        : undefined;
    default:
      return undefined;
  }
}

/**
 * Western Electric / Nelson rule violations.
 *
 * Rule 1  - a single point beyond 3 sigma
 * Rule 2  - nine consecutive points on the same side of the centre line
 * Rule 3  - six consecutive points steadily increasing or decreasing
 * Rule 4  - fourteen consecutive points alternating up and down
 * Rule 5  - two of three consecutive points beyond 2 sigma on the same side
 * Rule 6  - four of five consecutive points beyond 1 sigma on the same side
 * Rule 7  - fifteen consecutive points within 1 sigma of the centre line
 */
export const SPC_RULES = [
  'rule_1',
  'rule_2',
  'rule_3',
  'rule_4',
  'rule_5',
  'rule_6',
  'rule_7',
] as const;
export type SpcRule = (typeof SPC_RULES)[number];

export const SPC_RULE_LABELS: Record<SpcRule, string> = {
  rule_1: 'One point beyond 3 sigma',
  rule_2: 'Nine consecutive points on one side of the centre line',
  rule_3: 'Six consecutive points trending up or down',
  rule_4: 'Fourteen consecutive points alternating',
  rule_5: 'Two of three consecutive points beyond 2 sigma',
  rule_6: 'Four of five consecutive points beyond 1 sigma',
  rule_7: 'Fifteen consecutive points within 1 sigma',
};

/**
 * Collapse overlapping windows of the same rule into contiguous runs.
 *
 * The Western Electric rules are defined over sliding windows, so a single
 * out-of-control stretch produces many overlapping windows (for example
 * nine consecutive points below the centre line yields one window per
 * starting position). Industry practice reports the *run*, not every window:
 * an operator investigates one sustained shift, not thirty copies of it.
 *
 * Overlapping or adjacent windows of the same rule are therefore merged into
 * a single span. Windows of different rules are never merged, because a
 * pattern that is simultaneously a trend and a run is two distinct findings.
 */
export function collapseViolations(
  violations: readonly RuleViolation[],
): RuleViolation[] {
  const byRule = new Map<SpcRule, RuleViolation[]>();
  for (const violation of violations) {
    const bucket = byRule.get(violation.rule);
    if (bucket) bucket.push(violation);
    else byRule.set(violation.rule, [violation]);
  }

  const collapsed: RuleViolation[] = [];
  for (const [rule, bucket] of byRule) {
    const sorted = [...bucket].sort(
      (a, b) => a.startIndex - b.startIndex || a.endIndex - b.endIndex,
    );
    let current: RuleViolation | null = null;
    for (const violation of sorted) {
      if (current && violation.startIndex <= current.endIndex + 1) {
        // Overlapping or directly adjacent: extend the run.
        current = {
          ...current,
          endIndex: Math.max(current.endIndex, violation.endIndex),
          pointCount: Math.max(current.endIndex, violation.endIndex) -
            current.startIndex +
            1,
        };
        continue;
      }
      if (current) collapsed.push(current);
      current = { ...violation };
    }
    if (current) collapsed.push(current);
  }

  return collapsed.sort(
    (a, b) => a.startIndex - b.startIndex || a.rule.localeCompare(b.rule),
  );
}

export interface RuleViolation {
  rule: SpcRule;
  /** Index of the first point implicated in the violation. */
  startIndex: number;
  /** Index of the last point implicated in the violation. */
  endIndex: number;
  /** Human-readable description of the pattern. */
  description: string;
  /** How many points are involved in the pattern. */
  pointCount: number;
}

/**
 * Detect Western Electric rule violations against a control-limited chart.
 *
 * The detector works on the *plotted* statistic (subgroup means for X-bar
 * charts, individual values for I-MR and attribute charts), which the service
 * computes before calling in.
 *
 * Overlapping windows are collapsed into contiguous runs so one sustained
 * out-of-control stretch is reported once per rule instead of once per
 * sliding window.
 */
export function detectRuleViolations(
  points: readonly number[],
  limits: ControlLimits,
): RuleViolation[] {
  const violations: RuleViolation[] = [];
  const { centerLine, sigma } = limits;
  if (!points.length || !Number.isFinite(sigma) || sigma <= 0) return violations;

  const upper3 = centerLine + 3 * sigma;
  const lower3 = centerLine - 3 * sigma;
  const upper2 = centerLine + 2 * sigma;
  const lower2 = centerLine - 2 * sigma;
  const upper1 = centerLine + sigma;
  const lower1 = centerLine - sigma;

  // Rule 1: a single point beyond 3 sigma.
  for (let i = 0; i < points.length; i += 1) {
    if (points[i] > upper3 || points[i] < lower3) {
      violations.push({
        rule: 'rule_1',
        startIndex: i,
        endIndex: i,
        description: `Point ${i + 1} (${round4(points[i])}) is beyond the 3-sigma control limits.`,
        pointCount: 1,
      });
    }
  }

  // Rule 2: nine consecutive points on the same side of the centre line.
  for (let i = 0; i + 9 <= points.length; i += 1) {
    const window = points.slice(i, i + 9);
    const above = window.every((p) => p > centerLine);
    const below = window.every((p) => p < centerLine);
    if (above || below) {
      violations.push({
        rule: 'rule_2',
        startIndex: i,
        endIndex: i + 8,
        description: `Nine consecutive points (${i + 1}-${i + 9}) are ${above ? 'above' : 'below'} the centre line.`,
        pointCount: 9,
      });
    }
  }

  // Rule 3: six consecutive points steadily increasing or decreasing.
  for (let i = 0; i + 6 <= points.length; i += 1) {
    const window = points.slice(i, i + 6);
    let rising = true;
    let falling = true;
    for (let j = 1; j < window.length; j += 1) {
      if (window[j] <= window[j - 1]) rising = false;
      if (window[j] >= window[j - 1]) falling = false;
    }
    if (rising || falling) {
      violations.push({
        rule: 'rule_3',
        startIndex: i,
        endIndex: i + 5,
        description: `Six consecutive points (${i + 1}-${i + 6}) trend ${rising ? 'upward' : 'downward'}.`,
        pointCount: 6,
      });
    }
  }

  // Rule 4: fourteen consecutive points alternating up and down.
  for (let i = 0; i + 14 <= points.length; i += 1) {
    const window = points.slice(i, i + 14);
    let alternating = true;
    for (let j = 1; j < window.length; j += 1) {
      const expectedUp = j % 2 === 1;
      const isUp = window[j] > window[j - 1];
      if (expectedUp ? !isUp : isUp) {
        alternating = false;
        break;
      }
    }
    if (alternating) {
      violations.push({
        rule: 'rule_4',
        startIndex: i,
        endIndex: i + 13,
        description: `Fourteen consecutive points (${i + 1}-${i + 14}) alternate up and down.`,
        pointCount: 14,
      });
    }
  }

  // Rule 5: two of three consecutive points beyond 2 sigma on the same side.
  for (let i = 0; i + 3 <= points.length; i += 1) {
    const window = points.slice(i, i + 3);
    const high = window.filter((p) => p > upper2).length;
    const low = window.filter((p) => p < lower2).length;
    if (high >= 2) {
      violations.push({
        rule: 'rule_5',
        startIndex: i,
        endIndex: i + 2,
        description: `Two of three consecutive points (${i + 1}-${i + 3}) are beyond 2 sigma above the centre line.`,
        pointCount: 3,
      });
    }
    if (low >= 2) {
      violations.push({
        rule: 'rule_5',
        startIndex: i,
        endIndex: i + 2,
        description: `Two of three consecutive points (${i + 1}-${i + 3}) are beyond 2 sigma below the centre line.`,
        pointCount: 3,
      });
    }
  }

  // Rule 6: four of five consecutive points beyond 1 sigma on the same side.
  for (let i = 0; i + 5 <= points.length; i += 1) {
    const window = points.slice(i, i + 5);
    const high = window.filter((p) => p > upper1).length;
    const low = window.filter((p) => p < lower1).length;
    if (high >= 4) {
      violations.push({
        rule: 'rule_6',
        startIndex: i,
        endIndex: i + 4,
        description: `Four of five consecutive points (${i + 1}-${i + 5}) are beyond 1 sigma above the centre line.`,
        pointCount: 5,
      });
    }
    if (low >= 4) {
      violations.push({
        rule: 'rule_6',
        startIndex: i,
        endIndex: i + 4,
        description: `Four of five consecutive points (${i + 1}-${i + 5}) are beyond 1 sigma below the centre line.`,
        pointCount: 5,
      });
    }
  }

  // Rule 7: fifteen consecutive points within 1 sigma of the centre line.
  for (let i = 0; i + 15 <= points.length; i += 1) {
    const window = points.slice(i, i + 15);
    if (window.every((p) => p <= upper1 && p >= lower1)) {
      violations.push({
        rule: 'rule_7',
        startIndex: i,
        endIndex: i + 14,
        description: `Fifteen consecutive points (${i + 1}-${i + 15}) lie within 1 sigma of the centre line.`,
        pointCount: 15,
      });
    }
  }

  return collapseViolations(violations);
}

/**
 * Standard normal cumulative distribution function.
 *
 * Uses the Abramowitz & Stegun 26.2.17 error-function approximation, whose
 * absolute error is below 7.5e-8 — more than enough for PPM reporting.
 */
export function normalCdf(z: number): number {
  if (!Number.isFinite(z)) return Number.NaN;
  const sign = z < 0 ? -1 : 1;
  const x = Math.abs(z) / Math.SQRT2;
  const t = 1 / (1 + 0.3275911 * x);
  const y =
    1 -
    ((((1.061405429 * t - 1.453152027) * t + 1.421413741) * t - 0.284496736) * t +
      0.254829592) *
      t *
      Math.exp(-x * x);
  return 0.5 * (1 + sign * y);
}

export interface CapabilityIndices {
  /** Potential capability (specification spread only). */
  cp: number | undefined;
  /** Actual capability (centring considered). */
  cpk: number | undefined;
  /** Overall performance (observed spread only). */
  pp: number | undefined;
  /** Overall performance (observed spread and centring). */
  ppk: number | undefined;
  /** Parts per million outside the upper specification limit. */
  ppmAbove: number | undefined;
  /** Parts per million outside the lower specification limit. */
  ppmBelow: number | undefined;
  /** Total parts per million out of specification. */
  ppmOutOfSpec: number | undefined;
  /** Capability verdict against the AIAG thresholds. */
  verdict: 'capable' | 'marginal' | 'incapable' | 'undefined';
  /** Human-readable rationale for the verdict. */
  rationale: string;
}

/**
 * Minimum sample size for a defensible capability study (AIAG recommends at
 * least 100 observations spread over a stable production window).
 */
export const MIN_CAPABILITY_SAMPLE = 25;

/**
 * Compute Cp/Cpk/Pp/Ppk and the expected defect rate.
 *
 * `withinSigma` are the *short-term* (within-subgroup) standard deviations,
 * used for Cp/Cpk; `overallSigma` is the *long-term* estimate, used for
 * Pp/Ppk. Both are estimated from the data when not supplied.
 */
export function computeCapability(
  values: readonly number[],
  options: {
    lowerSpecLimit?: number | null;
    upperSpecLimit?: number | null;
    target?: number | null;
    withinSigma?: number | null;
    overallSigma?: number | null;
  } = {},
): CapabilityIndices {
  const empty: CapabilityIndices = {
    cp: undefined,
    cpk: undefined,
    pp: undefined,
    ppk: undefined,
    ppmAbove: undefined,
    ppmBelow: undefined,
    ppmOutOfSpec: undefined,
    verdict: 'undefined',
    rationale: 'Not enough observations for a capability study.',
  };

  const lsl = options.lowerSpecLimit ?? null;
  const usl = options.upperSpecLimit ?? null;
  if (lsl === null && usl === null) {
    return {
      ...empty,
      rationale:
        'Both specification limits are required to compute capability indices.',
    };
  }
  if (lsl !== null && usl !== null && usl <= lsl) {
    return {
      ...empty,
      rationale: 'The upper specification limit must be greater than the lower.',
    };
  }
  if (values.length < MIN_CAPABILITY_SAMPLE) {
    return {
      ...empty,
      rationale: `A capability study needs at least ${MIN_CAPABILITY_SAMPLE} observations (received ${values.length}).`,
    };
  }

  const stats = describeStats(values)!;
  const overallSigma = options.overallSigma ?? stats.stdDev;
  const withinSigma = options.withinSigma ?? overallSigma;
  if (!(overallSigma > 0) || !(withinSigma > 0)) {
    return {
      ...empty,
      rationale: 'Process variation is zero; capability indices are not defined.',
    };
  }

  const specWidth = lsl !== null && usl !== null ? usl - lsl : undefined;
  const cp = specWidth !== undefined ? specWidth / (6 * withinSigma) : undefined;

  let cpk: number | undefined;
  if (lsl !== null && usl !== null) {
    cpk = Math.min(
      (usl - stats.mean) / (3 * withinSigma),
      (stats.mean - lsl) / (3 * withinSigma),
    );
  } else if (usl !== null) {
    cpk = (usl - stats.mean) / (3 * withinSigma);
  } else if (lsl !== null) {
    cpk = (stats.mean - lsl) / (3 * withinSigma);
  }

  const pp = specWidth !== undefined ? specWidth / (6 * overallSigma) : undefined;
  let ppk: number | undefined;
  if (lsl !== null && usl !== null) {
    ppk = Math.min(
      (usl - stats.mean) / (3 * overallSigma),
      (stats.mean - lsl) / (3 * overallSigma),
    );
  } else if (usl !== null) {
    ppk = (usl - stats.mean) / (3 * overallSigma);
  } else if (lsl !== null) {
    ppk = (stats.mean - lsl) / (3 * overallSigma);
  }

  const zUpper = usl !== null ? (usl - stats.mean) / overallSigma : undefined;
  const zLower = lsl !== null ? (stats.mean - lsl) / overallSigma : undefined;
  const ppmAbove =
    zUpper !== undefined ? (1 - normalCdf(zUpper)) * 1_000_000 : undefined;
  const ppmBelow =
    zLower !== undefined ? (1 - normalCdf(zLower)) * 1_000_000 : undefined;
  const ppmOutOfSpec =
    ppmAbove !== undefined || ppmBelow !== undefined
      ? (ppmAbove ?? 0) + (ppmBelow ?? 0)
      : undefined;

  const verdict = classifyCapability(cpk ?? ppk);
  const rationale = capabilityRationale(cpk ?? ppk, verdict, stats.mean, options.target ?? null, lsl, usl);

  return {
    cp,
    cpk,
    pp,
    ppk,
    ppmAbove,
    ppmBelow,
    ppmOutOfSpec,
    verdict,
    rationale,
  };
}

/**
 * AIAG capability classification.
 * Cpk >= 1.33 capable, 1.00-1.33 marginal, < 1.00 incapable.
 */
export function classifyCapability(
  index: number | undefined,
): CapabilityIndices['verdict'] {
  if (index === undefined || !Number.isFinite(index)) return 'undefined';
  if (index >= 1.33) return 'capable';
  if (index >= 1.0) return 'marginal';
  return 'incapable';
}

function capabilityRationale(
  index: number | undefined,
  verdict: CapabilityIndices['verdict'],
  observedMean: number,
  target: number | null,
  lsl: number | null,
  usl: number | null,
): string {
  if (verdict === 'undefined' || index === undefined) {
    return 'Capability could not be classified from the available data.';
  }
  const parts: string[] = [];
  parts.push(
    verdict === 'capable'
      ? `The process is capable (${index.toFixed(2)} >= 1.33).`
      : verdict === 'marginal'
        ? `The process is marginally capable (${index.toFixed(2)} between 1.00 and 1.33).`
        : `The process is not capable (${index.toFixed(2)} < 1.00).`,
  );
  if (target !== null) {
    parts.push(
      Math.abs(observedMean - target) < 1e-9
        ? 'The process is centred on target.'
        : `The process is off target by ${Math.abs(observedMean - target).toFixed(4)}.`,
    );
  }
  if (lsl !== null && usl !== null) {
    const margin = Math.min(observedMean - lsl, usl - observedMean);
    parts.push(
      margin < 0
        ? 'The observed mean lies outside the specification window.'
        : `The nearest specification limit is ${margin.toFixed(4)} away.`,
    );
  }
  return parts.join(' ');
}

/**
 * Observed process-performance ratio: the share of the specification window
 * the process actually occupies. Values below 1 mean the process fits.
 */
export function processPerformanceRatio(
  values: readonly number[],
  lowerSpecLimit: number | null,
  upperSpecLimit: number | null,
): number | undefined {
  if (lowerSpecLimit === null || upperSpecLimit === null) return undefined;
  if (upperSpecLimit <= lowerSpecLimit) return undefined;
  if (values.length < 2) return undefined;
  const stats = describeStats(values)!;
  if (!(stats.range > 0)) return undefined;
  return (6 * stats.stdDev) / (upperSpecLimit - lowerSpecLimit);
}

/** Gauge R&R variance components for an AIAG crossed study. */
export interface GaugeRRResult {
  /** Percentage of study variation contributed by the measurement system. */
  percentStudyVariation: number | undefined;
  /** Percentage of tolerance contributed by the measurement system. */
  percentTolerance: number | undefined;
  /** Repeatability (within-operator) standard deviation. */
  repeatabilityStdDev: number | undefined;
  /** Reproducibility (between-operator) standard deviation. */
  reproducibilityStdDev: number | undefined;
  /** Total measurement-system standard deviation. */
  totalStdDev: number | undefined;
  /** Part-to-part standard deviation. */
  partToPartStdDev: number | undefined;
  /** Number of distinct categories the study can distinguish. */
  ndc: number | undefined;
  /** AIAG acceptance verdict. */
  verdict: 'acceptable' | 'marginal' | 'unacceptable' | 'undefined';
  rationale: string;
}

/**
 * Minimal number of distinct categories for a usable measurement system.
 * Below 5 the system cannot distinguish parts; above 10 it is well behaved.
 */
export const MIN_ACCEPTABLE_NDC = 5;

/**
 * Compute an AIAG-style Gauge R&R from a crossed study.
 *
 * `parts` are the part identities (rows), `operators` the appraiser identities
 * (columns), and `measurements` the observed values in part-major order:
 * `measurements[partIndex * operatorCount + operatorIndex]`.
 *
 * The ANOVA method is used because it is the default in AIAG MSA, and it
 * separates repeatability from reproducibility.
 */
export function computeGaugeRR(
  parts: readonly string[],
  operators: readonly string[],
  measurements: readonly number[],
): GaugeRRResult {
  const undefinedResult: GaugeRRResult = {
    percentStudyVariation: undefined,
    percentTolerance: undefined,
    repeatabilityStdDev: undefined,
    reproducibilityStdDev: undefined,
    totalStdDev: undefined,
    partToPartStdDev: undefined,
    ndc: undefined,
    verdict: 'undefined',
    rationale: 'The study does not contain enough data for a Gauge R&R analysis.',
  };

  const partCount = parts.length;
  const operatorCount = operators.length;
  if (partCount < 2 || operatorCount < 2) return undefinedResult;
  if (measurements.length !== partCount * operatorCount) return undefinedResult;

  // Build the value matrix [part][operator].
  const matrix: number[][] = [];
  for (let p = 0; p < partCount; p += 1) {
    const row: number[] = [];
    for (let o = 0; o < operatorCount; o += 1) {
      row.push(measurements[p * operatorCount + o]);
    }
    matrix.push(row);
  }

  const grandMean = mean(measurements)!;
  const partMeans = matrix.map((row) => mean(row)!);
  const operatorMeans: number[] = [];
  for (let o = 0; o < operatorCount; o += 1) {
    operatorMeans.push(mean(matrix.map((row) => row[o]))!);
  }

  // Sum of squares.
  let ssParts = 0;
  for (const pm of partMeans) {
    ssParts += operatorCount * (pm - grandMean) ** 2;
  }
  let ssOperators = 0;
  for (const om of operatorMeans) {
    ssOperators += partCount * (om - grandMean) ** 2;
  }
  let ssTotal = 0;
  for (const value of measurements) {
    ssTotal += (value - grandMean) ** 2;
  }
  let ssInteractions = 0;
  for (let p = 0; p < partCount; p += 1) {
    for (let o = 0; o < operatorCount; o += 1) {
      const interaction =
        matrix[p][o] - partMeans[p] - operatorMeans[o] + grandMean;
      ssInteractions += interaction ** 2;
    }
  }
  const ssError = ssTotal - ssParts - ssOperators - ssInteractions;

  const dfParts = partCount - 1;
  const dfOperators = operatorCount - 1;
  const dfInteractions = dfParts * dfOperators;
  const dfError = dfParts * dfOperators * (operatorCount - 1);
  if (dfParts <= 0 || dfOperators <= 0 || dfError <= 0) return undefinedResult;

  const msParts = ssParts / dfParts;
  const msOperators = ssOperators / dfOperators;
  const msInteractions = ssInteractions / dfInteractions;
  const msError = ssError / dfError;

  // Repeatability: pure error plus the part x operator interaction.
  const repeatabilityVariance =
    dfInteractions > 0
      ? (msInteractions + msError) / operatorCount
      : msError;
  const reproducibilityVariance =
    dfOperators > 0 ? (msOperators - msInteractions) / partCount : 0;
  const partVariance =
    dfParts > 0 ? (msParts - msInteractions) / operatorCount : 0;

  const repeatabilityStdDev = repeatabilityVariance > 0 ? Math.sqrt(repeatabilityVariance) : 0;
  const reproducibilityStdDev =
    reproducibilityVariance > 0 ? Math.sqrt(reproducibilityVariance) : 0;
  const partToPartStdDev = partVariance > 0 ? Math.sqrt(partVariance) : 0;

  const totalMeasurementVariance =
    repeatabilityVariance + Math.max(0, reproducibilityVariance);
  const totalStdDev = Math.sqrt(totalMeasurementVariance);
  const totalStudyVariance = totalMeasurementVariance + Math.max(0, partVariance);
  const studyStdDev = Math.sqrt(totalStudyVariance);

  const percentStudyVariation =
    studyStdDev > 0 ? (totalStdDev / studyStdDev) * 100 : undefined;
  const ndc =
    partToPartStdDev > 0
      ? Math.floor(1.41 * (partToPartStdDev / totalStdDev))
      : undefined;

  const verdict =
    percentStudyVariation === undefined
      ? 'undefined'
      : percentStudyVariation < 10 && (ndc ?? 0) >= MIN_ACCEPTABLE_NDC
        ? 'acceptable'
        : percentStudyVariation < 30
          ? 'marginal'
          : 'unacceptable';

  const rationale =
    percentStudyVariation === undefined
      ? 'Measurement-system variation could not be separated from part variation.'
      : `The measurement system contributes ${percentStudyVariation.toFixed(1)}% of the study variation` +
        (ndc !== undefined ? ` and distinguishes ${ndc} categories.` : '.');

  return {
    percentStudyVariation,
    percentTolerance: undefined,
    repeatabilityStdDev,
    reproducibilityStdDev,
    totalStdDev,
    partToPartStdDev,
    ndc,
    verdict,
    rationale,
  };
}

/**
 * Compute the percent-of-tolerance contribution of a measurement system.
 *
 * `tolerance` is the full specification width; the measurement system must
 * consume less than 10% of it for the readings to be trustworthy.
 */
export function percentTolerance(
  totalMeasurementStdDev: number | undefined,
  tolerance: number | null,
): number | undefined {
  if (totalMeasurementStdDev === undefined) return undefined;
  if (tolerance === null || !(tolerance > 0)) return undefined;
  return (6 * totalMeasurementStdDev * 100) / tolerance;
}

/**
 * Estimate the process sigma from a set of subgroup standard deviations
 * (pooled within-subgroup sigma used for Cp/Cpk).
 */
export function pooledWithinSigma(
  subgroups: readonly number[][],
): number | undefined {
  if (!subgroups.length) return undefined;
  const variances: number[] = [];
  for (const subgroup of subgroups) {
    if (subgroup.length < 2) continue;
    const stdDev = sampleStdDev(subgroup);
    if (stdDev !== undefined) variances.push(stdDev * stdDev);
  }
  if (!variances.length) return undefined;
  const pooled = mean(variances)!;
  return pooled > 0 ? Math.sqrt(pooled) : 0;
}

/** Round to a fixed number of decimals without floating-point drift. */
export function round(value: number, decimals = 4): number {
  if (!Number.isFinite(value)) return value;
  const factor = 10 ** decimals;
  return Math.round((value + Number.EPSILON) * factor) / factor;
}

function round4(value: number): number {
  return round(value, 4);
}
