/**
 * Pure arithmetic for withholding tax (TDS / TCS) management.
 * No Nest, TypeORM or database imports live here.
 */

export type WithholdingKind = 'tds' | 'tcs';

export function round2(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

/** Section 288A rounds tax to the nearest rupee; keep a dedicated helper. */
export function roundRupee(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.round(value);
}

export interface SectionRule {
  kind: WithholdingKind;
  rate_percent: number;
  threshold_amount: number;
  higher_rate_percent?: number | null;
}

/**
 * Resolve the effective rate. When PAN is unavailable and the section defines a
 * higher rate, the higher statutory rate applies (e.g. 20% under 206AA).
 */
export function resolveRate(section: SectionRule, panAvailable: boolean): number {
  const base = Math.max(0, Number(section?.rate_percent) || 0);
  if (!panAvailable) {
    const higher = Number(section?.higher_rate_percent);
    if (Number.isFinite(higher) && higher > base) return round2(higher);
  }
  return round2(base);
}

export interface DeductionInput {
  gross_amount: number;
  rate_percent: number;
  threshold_remaining: number;
  kind: WithholdingKind;
}

export interface DeductionResult {
  taxable_amount: number;
  tax_amount: number;
  threshold_applied: number;
  effective_rate_percent: number;
}

/**
 * Withholding is computed on the amount that exceeds the remaining threshold.
 * The threshold is consumed once per deductee/section and never produces a
 * negative tax. TDS is rounded to the nearest rupee; TCS keeps paise.
 */
export function computeDeduction(input: DeductionInput): DeductionResult {
  const gross = Math.max(0, Number(input?.gross_amount) || 0);
  const remaining = Math.max(0, Number(input?.threshold_remaining) || 0);
  const rate = Math.max(0, Number(input?.rate_percent) || 0);
  const thresholdApplied = Math.min(gross, remaining);
  const taxable = round2(Math.max(0, gross - thresholdApplied));
  const raw = (taxable * rate) / 100;
  const tax = input?.kind === 'tcs' ? round2(raw) : roundRupee(raw);
  return {
    taxable_amount: taxable,
    tax_amount: round2(tax),
    threshold_applied: round2(thresholdApplied),
    effective_rate_percent: rate,
  };
}

/** Remaining threshold after prior deductions already consumed this period. */
export function thresholdRemaining(
  thresholdAmount: number,
  priorTaxableAmount: number,
): number {
  const threshold = Math.max(0, Number(thresholdAmount) || 0);
  const prior = Math.max(0, Number(priorTaxableAmount) || 0);
  return round2(Math.max(0, threshold - prior));
}

/** Indian financial year (April–March) label, e.g. 2026-27. */
export function financialYearOf(date: string | Date): string {
  const d = new Date(date);
  if (Number.isNaN(d.getTime())) return '';
  const year = d.getUTCFullYear();
  const month = d.getUTCMonth(); // 0-11
  const startYear = month >= 3 ? year : year - 1;
  const end = (startYear + 1) % 100;
  return `${startYear}-${String(end).padStart(2, '0')}`;
}

/** Quarter within the Indian financial year: Q1 Apr–Jun … Q4 Jan–Mar. */
export function quarterOf(date: string | Date): string {
  const d = new Date(date);
  if (Number.isNaN(d.getTime())) return '';
  const month = d.getUTCMonth();
  if (month >= 3 && month <= 5) return 'Q1';
  if (month >= 6 && month <= 8) return 'Q2';
  if (month >= 9 && month <= 11) return 'Q3';
  return 'Q4';
}

/** Server-side certificate number, stable and unique per sequence. */
export function certificateNumber(
  prefix: string,
  sequence: number,
  financialYear: string,
): string {
  const fy = String(financialYear || '').replace(/[^0-9]/g, '') || '0000';
  return `${String(prefix || 'TDS').toUpperCase()}-${fy}-${String(
    Math.max(0, Math.trunc(sequence)),
  ).padStart(5, '0')}`;
}

export interface CertificateAggregateInput {
  deductee_id: string;
  section_id: string;
  financial_year: string;
  quarter: string;
  gross_amount: number;
  tax_amount: number;
}

export interface CertificateAggregate {
  deductee_id: string;
  section_id: string;
  financial_year: string;
  quarter: string;
  gross_amount: number;
  total_deducted: number;
  entry_count: number;
}

/** Aggregate deductions into quarterly per-deductee/section certificates. */
export function aggregateCertificates(
  entries: CertificateAggregateInput[],
): CertificateAggregate[] {
  const buckets = new Map<string, CertificateAggregate>();
  for (const entry of entries || []) {
    const key = `${entry.deductee_id}|${entry.section_id}|${entry.financial_year}|${entry.quarter}`;
    const existing = buckets.get(key);
    if (existing) {
      existing.gross_amount = round2(existing.gross_amount + (Number(entry.gross_amount) || 0));
      existing.total_deducted = round2(
        existing.total_deducted + (Number(entry.tax_amount) || 0),
      );
      existing.entry_count += 1;
    } else {
      buckets.set(key, {
        deductee_id: entry.deductee_id,
        section_id: entry.section_id,
        financial_year: entry.financial_year,
        quarter: entry.quarter,
        gross_amount: round2(Number(entry.gross_amount) || 0),
        total_deducted: round2(Number(entry.tax_amount) || 0),
        entry_count: 1,
      });
    }
  }
  return [...buckets.values()];
}

export interface ChallanInput {
  challan_no: string;
  amount: number;
}

export interface ReconciliationResult {
  total_deducted: number;
  total_deposited: number;
  difference: number;
  balanced: boolean;
  unlinked_challans: string[];
}

/**
 * Reconcile total tax deducted against government challans. A positive
 * difference means tax is deducted but not yet deposited.
 */
export function reconcileChallans(
  totalDeducted: number,
  challans: ChallanInput[],
): ReconciliationResult {
  const deducted = round2(Math.max(0, Number(totalDeducted) || 0));
  const deposited = round2(
    (challans || []).reduce((sum, c) => sum + Math.max(0, Number(c?.amount) || 0), 0),
  );
  const difference = round2(deducted - deposited);
  return {
    total_deducted: deducted,
    total_deposited: deposited,
    difference,
    balanced: Math.abs(difference) < 0.01,
    unlinked_challans: (challans || [])
      .filter((c) => !(Number(c?.amount) > 0))
      .map((c) => c.challan_no),
  };
}

export interface WithholdingStatsInput {
  status: string;
  tax_amount?: number;
}

export function withholdingStats(deductions: WithholdingStatsInput[]) {
  const rows = deductions || [];
  const totalTax = rows.reduce((sum, row) => sum + Math.max(0, Number(row.tax_amount) || 0), 0);
  const deposited = rows.filter((row) => row.status === 'deposited' || row.status === 'reconciled');
  const accrued = rows.filter((row) => row.status === 'accrued');
  return {
    total: rows.length,
    total_tax: round2(totalTax),
    deposited_count: deposited.length,
    accrued_count: accrued.length,
    deposited_amount: round2(
      deposited.reduce((sum, row) => sum + Math.max(0, Number(row.tax_amount) || 0), 0),
    ),
    outstanding_amount: round2(
      accrued.reduce((sum, row) => sum + Math.max(0, Number(row.tax_amount) || 0), 0),
    ),
  };
}