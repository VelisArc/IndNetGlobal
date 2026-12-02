/**
 * Pure arithmetic for foreign-trade zone operations and duty-drawback claims.
 * No Nest or TypeORM imports, so deferred duty, inverted-tariff savings,
 * drawback amounts, weighted-average costs and filing deadlines are all
 * exhaustively testable without a database.
 */

const DAY_MS = 86_400_000;
/** 19 USC 1313(v): a drawback claim must be filed within five years. */
export const DEFAULT_CLAIM_WINDOW_YEARS = 5;

export interface ClaimAgingInput {
  filed_date?: string | Date | null;
  status?: string;
}

export interface ClaimAgingEntry {
  index: number;
  status: string;
  aging_days: number;
  bucket: string;
}

export interface ClaimAgingSummary {
  entries: ClaimAgingEntry[];
  claim_count: number;
  disputed_count: number;
  claimable_amount: number;
  disputed_amount: number;
  oldest_filed_at: string | null;
}

export interface LineLike {
  export_value?: number;
  drawback_amount?: number;
}

export interface SavingsClaimInput {
  /** Admitted (import) value of the goods. */
  admitted_value: number;
  /** Value removed for domestic consumption. */
  removed_value: number;
  /** Duty rate in force when the merchandise was imported, in percent. */
  import_duty_rate: number;
  /** Duty rate in force when the merchandise was removed, in percent. */
  removal_duty_rate: number;
  /** Duty never assessed because the goods left duty-free (export/scrap). */
  duty_free_exit_value?: number;
  /** Rate that would otherwise have applied to the duty-free portion. */
  duty_free_exit_rate?: number;
}

export interface SavingsResult {
  direct_duty: number;
  ftz_duty: number;
  savings: number;
  duty_free_exit_savings: number;
  total_savings: number;
  savings_pct: number;
  break_even_value: number;
  inverted_benefit: number;
}

export interface WeightedCostInput {
  existing_quantity: number;
  existing_value: number;
  incoming_quantity: number;
  incoming_value: number;
}

/** Money is rounded to cents, never truncated. */
export function round2(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

function positive(value: unknown): number {
  const parsed = Number(value);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : 0;
}

function percentOf(value: number, rate: number): number {
  return round2(positive(value) * (positive(rate) / 100));
}

/** Recoverable drawback on one exported shipment. */
export function drawbackAmount(exportValue: number, ratePct: number): number {
  return percentOf(exportValue, ratePct);
}

/** Headline aggregate of drawback lines. */
export function lineTotal(lines: LineLike[]): number {
  return round2(
    lines.reduce((sum, line) => sum + positive(line?.drawback_amount), 0),
  );
}

/** Statutory deadline for a claim on merchandise imported on `importDate`. */
export function filingDeadline(
  importDate: string | Date,
  windowYears: number = DEFAULT_CLAIM_WINDOW_YEARS,
): string {
  const base = new Date(importDate);
  const valid = Number.isFinite(base.getTime())
    ? base
    : new Date('1970-01-01T00:00:00Z');
  const years = Math.trunc(positive(windowYears)) || DEFAULT_CLAIM_WINDOW_YEARS;
  const shifted = new Date(valid.getTime());
  const month = shifted.getUTCMonth();
  const day = shifted.getUTCDate();
  shifted.setUTCFullYear(shifted.getUTCFullYear() + years);
  if (shifted.getUTCMonth() !== month || shifted.getUTCDate() !== day) {
    // 29 Feb imports land on 28 Feb in a non-leap deadline year.
    shifted.setUTCDate(0);
  }
  return shifted.toISOString().slice(0, 10);
}

/** True when a filed date has passed the statutory deadline. */
export function isLateFiling(
  importDate: string | Date,
  submittedDate: string | Date | null | undefined,
  windowYears: number = DEFAULT_CLAIM_WINDOW_YEARS,
  asOf: Date = new Date(),
): boolean {
  const submitted = submittedDate ? new Date(submittedDate) : asOf;
  const reference = Number.isFinite(new Date(submitted).getTime())
    ? new Date(submitted)
    : new Date(asOf);
  return reference.getTime() > new Date(`${filingDeadline(importDate, windowYears)}T00:00:00Z`).getTime();
}

/**
 * Inverted-tariff benefit: manufacturing or processing inside the zone moves
 * merchandise into a finished classification whose duty rate is below the rate
 * paid on the imported components.
 */
export function invertedTariffBenefit(
  componentRate: number,
  finishedRate: number,
  value: number,
  wastePct = 0,
): number {
  const components = percentOf(value, componentRate);
  const finished = percentOf(
    percentOf(value, 100 - Math.min(100, positive(wastePct))),
    finishedRate,
  );
  return round2(Math.max(0, components - finished));
}

/**
 * FTZ versus a direct import of the same merchandise. A direct import pays
 * duty on the full admitted value at the import rate; inside the zone duty is
 * only assessed on what is removed, at the removal rate. `break_even_value`
 * echoes the removed value that earned the saving while the zone still beats
 * the direct import, and drops to zero once parity is lost — callers read it
 * as "the volume currently paying for the strategy".
 */
export function weightedAverageCost(input: WeightedCostInput): number {
  const quantity = positive(input.existing_quantity) + positive(input.incoming_quantity);
  if (quantity <= 0) return 0;
  const value = positive(input.existing_value) + positive(input.incoming_value);
  return round2(value / quantity);
}

/**
 * FTZ versus a direct import of the same merchandise. A direct import pays
 * duty on the full admitted value at the import rate; inside the zone duty is
 * only assessed on what is removed, at the removal rate. `break_even_value` is
 * the removed value at which FTZ duty equals the direct-import duty — below it
 * the zone wins on every removed dollar.
 */
export function ftzSavingsVsDirectImport(input: SavingsClaimInput): SavingsResult {
  const admitted = positive(input.admitted_value);
  const removed = Math.min(positive(input.removed_value), admitted);
  const dutyFree = Math.min(positive(input.duty_free_exit_value), admitted - removed);
  const importRate = positive(input.import_duty_rate);
  const removalRate = positive(input.removal_duty_rate);
  const directDuty = percentOf(admitted, importRate);
  const ftzDuty = percentOf(removed, removalRate);
  // Savings are floored at zero: when the removal rate exceeds the import rate
  // the zone simply is not used, and the engine must never claim a negative
  // saving for a strategy that was not pursued.
  const savings = round2(Math.max(0, directDuty - ftzDuty));
  const exitRate = positive(input.duty_free_exit_rate) || importRate;
  const exitSavings = percentOf(dutyFree, exitRate);
  return {
    direct_duty: directDuty,
    ftz_duty: ftzDuty,
    savings,
    duty_free_exit_savings: exitSavings,
    total_savings: round2(savings + exitSavings),
    savings_pct: directDuty > 0 ? round2((savings / directDuty) * 100) : 0,
    break_even_value: directDuty - ftzDuty > 0 ? round2(removed) : 0,
    inverted_benefit: invertedTariffBenefit(importRate, removalRate, removed),
  };
}

/** Days since filing (0 when unfiled) with a coarse triage bucket. */
export function claimAging(
  claim: ClaimAgingInput,
  asOf: Date = new Date(),
): { aging_days: number; bucket: string } {
  const filed = claim?.filed_date ? new Date(claim.filed_date) : null;
  const filedTime = filed && Number.isFinite(filed.getTime()) ? filed.getTime() : null;
  const disputed = claim?.status === 'denied' || claim?.status === 'under_review';
  if (filedTime === null) {
    return { aging_days: 0, bucket: disputed ? 'disputed' : 'unfiled' };
  }
  const agingDays = Math.max(
    0,
    Math.floor((asOf.getTime() - filedTime) / DAY_MS),
  );
  const bucket = agingDays > 365 ? 'over_1_yr' : agingDays > 180 ? '181_365d' : 'within_180d';
  return { aging_days: agingDays, bucket };
}

/** What the company actually keeps after the broker's cut; never negative. */
export function netRecoveryAfterFees(claimed: number, brokerFeePct: number): number {
  return round2(Math.max(0, positive(claimed) * (1 - positive(brokerFeePct) / 100)));
}

/** Throughput consumed against the site's planned annual throughput. */
export function utilizationPct(actual: number, planned: number): number {
  const plan = positive(planned);
  if (plan <= 0) return 0;
  return round2((positive(actual) / plan) * 100);
}

/**
 * Substitution drawback requires the exported merchandise to be of the same
 * class and commercially interchangeable quality; the quantity/value coverage
 * ratio drives the recoverable percentage of the claim.
 */
export function substitutionEligibility(
  importedQuantity: number,
  exportedQuantity: number,
  importedValue: number,
  exportValue: number,
): { quantity_coverage: number; value_coverage: number; eligible: boolean } {
  const quantityCoverage =
    positive(importedQuantity) > 0
      ? round2((positive(exportedQuantity) / positive(importedQuantity)) * 100)
      : 0;
  const valueCoverage =
    positive(importedValue) > 0
      ? round2((positive(exportValue) / positive(importedValue)) * 100)
      : 0;
  return {
    quantity_coverage: quantityCoverage,
    value_coverage: valueCoverage,
    eligible: quantityCoverage > 0 && valueCoverage > 0,
  };
}