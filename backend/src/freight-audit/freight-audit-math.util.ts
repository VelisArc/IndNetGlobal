/**
 * Pure arithmetic for freight invoice audit and payment.
 * No Nest, TypeORM or database imports live here.
 */

export type FreightMode = 'ftl' | 'ltl' | 'parcel' | 'ocean' | 'air' | 'rail';
export type FindingSeverity = 'info' | 'low' | 'medium' | 'high';

export function round2(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

export interface RateCardRule {
  base_rate: number;
  per_kg_rate: number;
  min_charge: number;
  fuel_surcharge_pct: number;
}

/**
 * Expected freight cost from a governed rate card. Linehaul is the greater of
 * the base rate and the per-kg charge plus base; the minimum charge floors the
 * linehaul; fuel is applied on top; accessorials are added last.
 */
export function expectedFreight(
  rate: RateCardRule,
  weightKg: number,
  accessorialsTotal: number,
): number {
  const base = Math.max(0, Number(rate?.base_rate) || 0);
  const perKg = Math.max(0, Number(rate?.per_kg_rate) || 0);
  const min = Math.max(0, Number(rate?.min_charge) || 0);
  const fuelPct = Math.max(0, Number(rate?.fuel_surcharge_pct) || 0);
  const weight = Math.max(0, Number(weightKg) || 0);
  const accessorials = Math.max(0, Number(accessorialsTotal) || 0);
  const weightCharge = base + perKg * weight;
  const linehaul = Math.max(min, weightCharge);
  const fuel = linehaul * (fuelPct / 100);
  return round2(linehaul + fuel + accessorials);
}

export interface AuditInput {
  billed_amount: number;
  expected_amount: number;
  tolerance_pct: number;
  tolerance_abs: number;
}

export interface AuditResult {
  variance_amount: number;
  variance_pct: number;
  within_tolerance: boolean;
  severity: FindingSeverity;
}

/**
 * Compare billed vs expected. Variance is billed minus expected (positive means
 * overbilled). A finding is only raised when the absolute variance exceeds both
 * the absolute and percentage tolerance floors.
 */
export function auditVariance(input: AuditInput): AuditResult {
  const billed = Math.max(0, Number(input?.billed_amount) || 0);
  const expected = Math.max(0, Number(input?.expected_amount) || 0);
  const variance = round2(billed - expected);
  const variancePct = expected > 0 ? round2((Math.abs(variance) / expected) * 100) : billed > 0 ? 100 : 0;
  const tolerancePct = Math.max(0, Number(input?.tolerance_pct) || 0);
  const toleranceAbs = Math.max(0, Number(input?.tolerance_abs) || 0);
  const allowed = Math.max(toleranceAbs, expected * (tolerancePct / 100));
  const withinTolerance = Math.abs(variance) <= allowed + 0.001;
  let severity: FindingSeverity = 'info';
  if (!withinTolerance) {
    if (variancePct >= 50 || Math.abs(variance) >= 5000) severity = 'high';
    else if (variancePct >= 10) severity = 'medium';
    else severity = 'low';
  }
  return {
    variance_amount: variance,
    variance_pct: variancePct,
    within_tolerance: withinTolerance,
    severity,
  };
}

export interface DuplicateInput {
  carrier: string;
  invoice_number: string;
}

/** Detect invoices sharing a carrier + invoice number (potential double billing). */
export function findDuplicates(invoices: DuplicateInput[]): string[][] {
  const groups = new Map<string, string[]>();
  for (const invoice of invoices || []) {
    const key = `${String(invoice.carrier || '').trim().toLowerCase()}|${String(
      invoice.invoice_number || '',
    ).trim().toLowerCase()}`;
    const list = groups.get(key) || [];
    list.push(invoice.invoice_number);
    groups.set(key, list);
  }
  return [...groups.values()].filter((group) => group.length > 1);
}

export interface PaymentRunInput {
  status: string;
  amount: number;
}

export interface PaymentRunSummary {
  invoice_count: number;
  total_amount: number;
  approved_amount: number;
  disputed_amount: number;
  average_amount: number;
}

/** Summarise a set of invoices for a payment run. */
export function paymentRunSummary(invoices: PaymentRunInput[]): PaymentRunSummary {
  const rows = invoices || [];
  const total = rows.reduce((sum, row) => sum + Math.max(0, Number(row.amount) || 0), 0);
  const approved = rows.filter((row) => row.status === 'approved' || row.status === 'paid');
  const disputed = rows.filter((row) => row.status === 'disputed');
  const approvedAmount = approved.reduce((sum, row) => sum + Math.max(0, Number(row.amount) || 0), 0);
  const disputedAmount = disputed.reduce((sum, row) => sum + Math.max(0, Number(row.amount) || 0), 0);
  return {
    invoice_count: rows.length,
    total_amount: round2(total),
    approved_amount: round2(approvedAmount),
    disputed_amount: round2(disputedAmount),
    average_amount: rows.length > 0 ? round2(total / rows.length) : 0,
  };
}

/** Server-side payment run number, stable and unique per sequence. */
export function paymentRunNumber(prefix: string, sequence: number, date: Date | string): string {
  const stamp = new Date(date).toISOString().slice(0, 10).replace(/-/g, '');
  return `${String(prefix || 'FAP').toUpperCase()}-${stamp}-${String(
    Math.max(0, Math.trunc(sequence)),
  ).padStart(5, '0')}`;
}

export interface FreightStatsInput {
  status: string;
  billed_amount?: number;
  variance_amount?: number | null;
}

export function freightStats(invoices: FreightStatsInput[]) {
  const rows = invoices || [];
  const billed = rows.reduce((sum, row) => sum + Math.max(0, Number(row.billed_amount) || 0), 0);
  const audited = rows.filter((row) => ['audited', 'approved', 'paid'].includes(row.status));
  const pending = rows.filter((row) => row.status === 'pending');
  const disputed = rows.filter((row) => row.status === 'disputed');
  const overbilled = rows.filter((row) => Number(row.variance_amount) > 0);
  const recoverable = overbilled.reduce(
    (sum, row) => sum + Math.max(0, Number(row.variance_amount) || 0),
    0,
  );
  return {
    total: rows.length,
    total_billed: round2(billed),
    pending_count: pending.length,
    audited_count: audited.length,
    disputed_count: disputed.length,
    overbilled_count: overbilled.length,
    recoverable_amount: round2(recoverable),
  };
}