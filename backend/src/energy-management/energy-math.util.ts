/**
 * Pure energy & carbon accounting arithmetic. Deterministic, no Nest or
 * database dependencies, so emissions, intensity and target rules can be
 * tested exhaustively. All emission factors are caller supplied (kg CO2e per
 * native unit) — nothing here guesses a market or grid factor.
 */

export type EnergyScope = 1 | 2 | 3;

export function round(value: number, dp = 2): number {
  if (!Number.isFinite(value)) return 0;
  const factor = Math.pow(10, dp);
  return Math.round((value + Number.EPSILON) * factor) / factor;
}

/** Normalise a YYYY-MM period; returns '' for an invalid value. */
export function periodOf(date: string | Date): string {
  const value = new Date(date);
  return Number.isFinite(value.getTime()) ? value.toISOString().slice(0, 7) : '';
}

/** Inclusive whole-month distance between two YYYY-MM periods. */
export function monthsBetween(from: string, to: string): number {
  const a = periodOf(from);
  const b = periodOf(to);
  if (!/^\d{4}-\d{2}$/.test(a) || !/^\d{4}-\d{2}$/.test(b)) return 0;
  const [ay, am] = a.split('-').map(Number);
  const [by, bm] = b.split('-').map(Number);
  return Math.max(0, (by - ay) * 12 + (bm - am) + 1);
}

/** Absolute emissions (kg CO2e) from a native-unit consumption figure. */
export function emission(consumption: number, factorKgPerUnit: number): number {
  const use = Math.max(0, Number(consumption) || 0);
  const factor = Math.max(0, Number(factorKgPerUnit) || 0);
  return round(use * factor, 3);
}

export interface EmissionReading {
  scope: EnergyScope;
  emissions: number;
}

/** Sum emissions by scope plus a grand total. */
export function scopeTotals(readings: EmissionReading[]) {
  let scope1 = 0;
  let scope2 = 0;
  let scope3 = 0;
  for (const reading of readings || []) {
    const value = Math.max(0, Number(reading.emissions) || 0);
    if (reading.scope === 1) scope1 += value;
    else if (reading.scope === 2) scope2 += value;
    else if (reading.scope === 3) scope3 += value;
  }
  return {
    scope1: round(scope1, 3),
    scope2: round(scope2, 3),
    scope3: round(scope3, 3),
    total: round(scope1 + scope2 + scope3, 3),
  };
}

/**
 * Carbon (or energy) intensity per unit of activity. Returns null — never a
 * guessed zero — when the denominator is missing or non-positive.
 */
export function intensity(numerator: number, denominator: number): number | null {
  const denom = Number(denominator);
  if (!Number.isFinite(denom) || denom <= 0) return null;
  const num = Math.max(0, Number(numerator) || 0);
  return round(num / denom, 4);
}

/** Renewable share of total consumption as a 0–100 percentage. */
export function renewableShare(renewableConsumption: number, totalConsumption: number): number {
  const total = Math.max(0, Number(totalConsumption) || 0);
  if (total <= 0) return 0;
  const renewable = Math.min(total, Math.max(0, Number(renewableConsumption) || 0));
  return round((renewable / total) * 100, 2);
}

export interface TargetProgressInput {
  baseline: number;
  current: number;
  target: number;
}

/**
 * Progress toward an absolute reduction target. A target is "met" only when the
 * achieved reduction meets or exceeds the required reduction; a target that
 * allows an increase (target >= baseline) is treated as already satisfied.
 */
export function targetProgress(input: TargetProgressInput) {
  const baseline = Math.max(0, Number(input.baseline) || 0);
  const current = Math.max(0, Number(input.current) || 0);
  const target = Math.max(0, Number(input.target) || 0);
  const achieved = baseline - current;
  const required = baseline - target;
  const achievedPct =
    required <= 0 ? 100 : achieved >= required ? 100 : round((achieved / required) * 100, 2);
  const remaining = Math.max(0, current - target);
  return {
    baseline: round(baseline),
    current: round(current),
    target: round(target),
    reduction_achieved: round(achieved),
    reduction_required: round(required),
    achieved_pct: achievedPct,
    remaining_to_target: round(remaining),
    on_track: required <= 0 ? true : achieved >= required,
  };
}

/**
 * Constant compound annual reduction rate required to move from a baseline to a
 * target over a whole number of years. Null when the inputs cannot produce a
 * meaningful rate.
 */
export function requiredAnnualReduction(
  baseline: number,
  target: number,
  years: number,
): number | null {
  const base = Math.max(0, Number(baseline) || 0);
  const goal = Math.max(0, Number(target) || 0);
  const span = Math.trunc(Number(years) || 0);
  if (base <= 0 || span <= 0) return null;
  if (goal <= 0) return 100;
  const ratio = goal / base;
  const rate = (1 - Math.pow(ratio, 1 / span)) * 100;
  return round(rate, 4);
}

/**
 * Weather / activity normalisation: scale an observed consumption figure from a
 * current-year factor to a base-year factor so periods are comparable.
 */
export function normalizeToBaseYear(
  consumption: number,
  baseYearFactor: number,
  currentYearFactor: number,
): number {
  const current = Number(currentYearFactor);
  if (!Number.isFinite(current) || current <= 0) return round(Math.max(0, Number(consumption) || 0));
  const base = Math.max(0, Number(baseYearFactor) || 0);
  return round((Math.max(0, Number(consumption) || 0) * base) / current, 3);
}

/** Average cost per native unit; null when there is no consumption. */
export function costPerUnit(cost: number, consumption: number): number | null {
  const use = Number(consumption);
  if (!Number.isFinite(use) || use <= 0) return null;
  return round(Math.max(0, Number(cost) || 0) / use, 4);
}

/**
 * Project an annual emissions figure forward by a number of years under a
 * constant compound reduction rate (percent per year).
 */
export function projectEmissions(
  currentAnnual: number,
  annualReductionPct: number,
  years: number,
): number {
  const base = Math.max(0, Number(currentAnnual) || 0);
  const span = Math.max(0, Math.trunc(Number(years) || 0));
  const rate = Math.min(100, Math.max(0, Number(annualReductionPct) || 0)) / 100;
  return round(base * Math.pow(1 - rate, span), 3);
}

/** Per-type consumption shares of a total, as 0–100 percentages. */
export function energyMix(consumptionByType: Record<string, number>) {
  const entries = Object.entries(consumptionByType || {});
  const total = entries.reduce((sum, [, value]) => sum + Math.max(0, Number(value) || 0), 0);
  const mix: Record<string, number> = {};
  for (const [key, value] of entries) {
    mix[key] = total > 0 ? round((Math.max(0, Number(value) || 0) / total) * 100, 2) : 0;
  }
  return { total: round(total, 3), mix };
}