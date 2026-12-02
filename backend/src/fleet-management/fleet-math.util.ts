/**
 * Pure fleet lifecycle arithmetic. Deterministic, no Nest or database
 * dependencies, so depreciation, efficiency and maintenance rules can be
 * tested exhaustively.
 */

export type DepreciationMethod = 'straight_line' | 'declining_balance';

export function round2(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

function nonNegative(value: unknown): number {
  const parsed = Number(value);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : 0;
}

export interface DepreciationResult {
  monthly: number;
  accumulated: number;
  book_value: number;
}

/**
 * Straight-line depreciation: the depreciable base (cost less salvage) is
 * spread evenly across the useful life. Accumulated depreciation is capped so
 * the book value never falls below the salvage value.
 */
export function straightLineDepreciation(
  cost: number,
  salvage: number,
  lifeMonths: number,
  elapsedMonths: number,
): DepreciationResult {
  const totalCost = nonNegative(cost);
  const residual = Math.min(totalCost, nonNegative(salvage));
  const life = Math.max(0, Math.trunc(nonNegative(lifeMonths)));
  const elapsed = Math.max(0, Math.trunc(nonNegative(elapsedMonths)));
  const base = Math.max(0, totalCost - residual);
  const monthly = life > 0 ? round2(base / life) : 0;
  const cappedMonths = life > 0 ? Math.min(elapsed, life) : 0;
  const accumulated = round2(Math.min(base, monthly * cappedMonths));
  return {
    monthly,
    accumulated,
    book_value: round2(totalCost - accumulated),
  };
}

/**
 * Declining-balance depreciation at an accelerated rate applied to the opening
 * book value, floored at the salvage value. The final book value never drops
 * below salvage.
 */
export function decliningBalanceDepreciation(
  cost: number,
  salvage: number,
  lifeMonths: number,
  elapsedMonths: number,
  annualRatePct?: number,
): DepreciationResult {
  const totalCost = nonNegative(cost);
  const residual = Math.min(totalCost, nonNegative(salvage));
  const life = Math.max(1, Math.trunc(nonNegative(lifeMonths)) || 1);
  const elapsed = Math.max(0, Math.trunc(nonNegative(elapsedMonths)));
  const annualRate =
    annualRatePct !== undefined && Number.isFinite(Number(annualRatePct))
      ? Math.max(0, Number(annualRatePct)) / 100
      : Math.min(1, 2 / life);
  const monthlyRate = Math.pow(1 - annualRate, 1 / 12);
  let book = totalCost;
  const depreciableBase = Math.max(0, totalCost - residual);
  let accumulated = 0;
  for (let month = 0; month < elapsed; month += 1) {
    if (book <= residual) break;
    const next = book * monthlyRate;
    const floored = Math.max(residual, next);
    accumulated += book - floored;
    book = floored;
  }
  accumulated = round2(Math.min(depreciableBase, accumulated));
  const monthly = life > 0 ? round2(depreciableBase / life) : 0;
  return {
    monthly,
    accumulated,
    book_value: round2(totalCost - accumulated),
  };
}

export function depreciate(
  method: DepreciationMethod,
  cost: number,
  salvage: number,
  lifeMonths: number,
  elapsedMonths: number,
  annualRatePct?: number,
): DepreciationResult {
  return method === 'declining_balance'
    ? decliningBalanceDepreciation(cost, salvage, lifeMonths, elapsedMonths, annualRatePct)
    : straightLineDepreciation(cost, salvage, lifeMonths, elapsedMonths);
}

/** Distance covered per unit of fuel (km per litre). Zero when no fuel used. */
export function fuelEfficiency(distanceKm: number, fuelLiters: number): number {
  const distance = nonNegative(distanceKm);
  const fuel = nonNegative(fuelLiters);
  if (fuel <= 0) return 0;
  return round2(distance / fuel);
}

/** Operating cost per kilometre for a total cost over a distance. */
export function costPerKm(totalCost: number, distanceKm: number): number {
  const distance = nonNegative(distanceKm);
  if (distance <= 0) return 0;
  return round2(nonNegative(totalCost) / distance);
}

/** Fleet utilisation as a 0-100 percentage of available days actually used. */
export function utilizationScore(availableDays: number, usedDays: number): number {
  const available = nonNegative(availableDays);
  if (available <= 0) return 0;
  const used = Math.min(available, nonNegative(usedDays));
  return round2((used / available) * 100);
}

export interface MaintenanceDue {
  due: boolean;
  remainingKm: number;
  overdueKm: number;
}

/**
 * Determine whether a service is due from the odometer reading against a
 * target odometer. `remainingKm` is how far until due (0 when reached);
 * `overdueKm` is how far past due (0 when not yet due).
 */
export function maintenanceDue(odometerKm: number, dueOdometerKm: number): MaintenanceDue {
  const odometer = nonNegative(odometerKm);
  const target = nonNegative(dueOdometerKm);
  if (target <= 0) return { due: false, remainingKm: 0, overdueKm: 0 };
  if (odometer >= target) {
    return { due: true, remainingKm: 0, overdueKm: round2(odometer - target) };
  }
  return { due: false, remainingKm: round2(target - odometer), overdueKm: 0 };
}

/**
 * Predict the odometer reading at a future date from an average monthly
 * distance, used to forecast the next service interval.
 */
export function projectedOdometer(
  currentOdometerKm: number,
  avgMonthlyKm: number,
  monthsAhead: number,
): number {
  const months = Math.max(0, Math.trunc(nonNegative(monthsAhead)));
  return round2(nonNegative(currentOdometerKm) + nonNegative(avgMonthlyKm) * months);
}

export interface TcoInput {
  acquisition_cost: number;
  fuel_cost: number;
  maintenance_cost: number;
  insurance_cost?: number;
  other_cost?: number;
  distance_km: number;
}

export interface TcoResult {
  total_cost: number;
  cost_per_km: number;
}

/** Total cost of ownership and unit cost over a distance. */
export function totalCostOfOwnership(input: TcoInput): TcoResult {
  const total = round2(
    nonNegative(input.acquisition_cost) +
      nonNegative(input.fuel_cost) +
      nonNegative(input.maintenance_cost) +
      nonNegative(input.insurance_cost) +
      nonNegative(input.other_cost),
  );
  return {
    total_cost: total,
    cost_per_km: costPerKm(total, input.distance_km),
  };
}

/** Months of useful life already consumed, clamped to the life. */
export function monthsInService(acquisitionDate: string | Date, asOf: string | Date): number {
  const from = new Date(acquisitionDate);
  const to = new Date(asOf);
  if (!Number.isFinite(from.getTime()) || !Number.isFinite(to.getTime()) || to < from) return 0;
  return (
    (to.getUTCFullYear() - from.getUTCFullYear()) * 12 +
    (to.getUTCMonth() - from.getUTCMonth())
  );
}

export function fleetSummary(rows: DepreciationResult[]) {
  const list = rows || [];
  return {
    vehicles: list.length,
    total_book_value: round2(list.reduce((sum, row) => sum + row.book_value, 0)),
    total_accumulated: round2(list.reduce((sum, row) => sum + row.accumulated, 0)),
  };
}