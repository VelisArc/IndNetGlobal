/**
 * Pure IFRS 16 / ASC 842 style lease arithmetic. Deterministic, no Nest or
 * database dependencies, so measurement rules can be tested exhaustively.
 */

export type LeaseType = 'finance' | 'operating' | 'short_term' | 'low_value';

export function round2(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

/** Inclusive whole-month count between two YYYY-MM-DD dates. */
export function monthsBetween(start: string | Date, end: string | Date): number {
  const from = new Date(start);
  const to = new Date(end);
  if (!Number.isFinite(from.getTime()) || !Number.isFinite(to.getTime()) || to < from) return 0;
  return (
    (to.getUTCFullYear() - from.getUTCFullYear()) * 12 +
    (to.getUTCMonth() - from.getUTCMonth()) +
    1
  );
}

export function addMonthsIso(start: string | Date, months: number): string {
  const date = new Date(start);
  if (!Number.isFinite(date.getTime())) return '';
  const day = date.getUTCDate();
  date.setUTCDate(1);
  date.setUTCMonth(date.getUTCMonth() + Math.max(0, Math.trunc(months)));
  const lastDay = new Date(
    Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + 1, 0),
  ).getUTCDate();
  date.setUTCDate(Math.min(day, lastDay));
  return date.toISOString().slice(0, 10);
}

export function periodOf(date: string | Date): string {
  const value = new Date(date);
  return Number.isFinite(value.getTime()) ? value.toISOString().slice(0, 7) : '';
}

/** Convert an annual effective rate to an equivalent monthly rate. */
export function monthlyRate(annualRatePct: number): number {
  const annual = Math.max(-0.99, Number(annualRatePct) || 0) / 100;
  return Math.pow(1 + annual, 1 / 12) - 1;
}

/** Present value of equally spaced payments, with the first due in one month. */
export function presentValue(payment: number, monthlyRateValue: number, months: number): number {
  const count = Math.max(0, Math.trunc(months));
  const value = Math.max(0, Number(payment) || 0);
  const rate = Number(monthlyRateValue) || 0;
  if (count === 0) return 0;
  if (Math.abs(rate) < 1e-12) return round2(value * count);
  let total = 0;
  for (let period = 1; period <= count; period += 1) {
    total += value / Math.pow(1 + rate, period);
  }
  return round2(total);
}

/** Right-of-use asset at commencement: liability plus initial/provision costs. */
export function initialRouAsset(
  liability: number,
  initialDirectCosts = 0,
  restorationCost = 0,
  prepaidRent = 0,
): number {
  return round2(
    Math.max(0, Number(liability) || 0) +
      Math.max(0, Number(initialDirectCosts) || 0) +
      Math.max(0, Number(restorationCost) || 0) +
      Math.max(0, Number(prepaidRent) || 0),
  );
}

/**
 * Classification uses the 90% fair-value and 75% economic-life bright lines,
 * with explicit short-term and low-value exemptions. Ambiguous cases fall back
 * to operating rather than being forced into finance.
 */
export function classifyLease(input: {
  present_value: number;
  fair_value: number;
  term_months: number;
  useful_life_months: number;
  low_value?: boolean;
  effective_months?: number;
}): LeaseType {
  const term = Math.max(1, Math.trunc(Number(input.term_months) || 1));
  const effective = Math.max(0, Math.trunc(Number(input.effective_months ?? term)));
  if (effective <= 12) return 'short_term';
  if (input.low_value === true) return 'low_value';
  const fair = Math.max(0, Number(input.fair_value) || 0);
  const pv = Math.max(0, Number(input.present_value) || 0);
  const life = Math.max(0, Number(input.useful_life_months) || 0);
  if (fair > 0 && pv >= fair * 0.9) return 'finance';
  if (life > 0 && term >= life * 0.75) return 'finance';
  return 'operating';
}

export interface ScheduleInput {
  start_date: string | Date;
  months: number;
  payment: number;
  annual_rate_pct: number;
  initial_liability?: number;
  rou_asset: number;
  depreciation_life_months?: number;
  lease_type?: LeaseType;
}

export interface ScheduleRow {
  period: string;
  due_date: string;
  opening_liability: number;
  interest: number;
  principal: number;
  closing_liability: number;
  rou_opening: number;
  depreciation: number;
  rou_closing: number;
}

/**
 * Build an amortisation schedule where interest accrues on the opening
 * balance and the final period absorbs any rounding residual. Depreciation is
 * straight-line over the finance useful life (or the lease term for operating
 * and exempt leases).
 */
export function buildSchedule(input: ScheduleInput): ScheduleRow[] {
  const months = Math.max(0, Math.trunc(Number(input.months) || 0));
  if (months === 0) return [];
  const payment = Math.max(0, Number(input.payment) || 0);
  const rate = monthlyRate(Number(input.annual_rate_pct) || 0);
  const life =
    Math.max(1, Math.trunc(Number(input.depreciation_life_months) || 0)) ||
    months;
  let liability = Math.max(0, Number(input.initial_liability) || 0);
  if (!(liability > 0)) {
    liability = presentValue(payment, rate, months);
  }
  let rou = Math.max(0, Number(input.rou_asset) || 0);
  const rows: ScheduleRow[] = [];
  for (let index = 0; index < months; index += 1) {
    const opening = round2(liability);
    const interest = round2(opening * rate);
    const isFinal = index === months - 1;
    let principal = round2(Math.min(payment - interest, opening));
    if (isFinal) principal = opening;
    principal = round2(Math.max(0, principal));
    const closing = round2(Math.max(0, opening - principal));
    const rouOpening = round2(rou);
    const remaining = Math.max(1, life - index);
    let depreciation = round2(rouOpening / remaining);
    if (isFinal && life <= months) depreciation = rouOpening;
    depreciation = round2(Math.min(rouOpening, Math.max(0, depreciation)));
    const rouClosing = round2(Math.max(0, rouOpening - depreciation));
    const dueDate = addMonthsIso(input.start_date, index);
    rows.push({
      period: periodOf(dueDate),
      due_date: dueDate,
      opening_liability: opening,
      interest,
      principal,
      closing_liability: closing,
      rou_opening: rouOpening,
      depreciation,
      rou_closing: rouClosing,
    });
    liability = closing;
    rou = rouClosing;
  }
  return rows;
}

/** Gain or loss on termination: carrying asset versus outstanding liability. */
export function terminationGainLoss(rouCarrying: number, liability: number): number {
  return round2(Math.max(0, Number(liability) || 0) - Math.max(0, Number(rouCarrying) || 0));
}

export function leaseSummary(rows: ScheduleRow[]) {
  const schedule = rows || [];
  const last = schedule[schedule.length - 1];
  return {
    periods: schedule.length,
    total_interest: round2(schedule.reduce((sum, row) => sum + row.interest, 0)),
    total_principal: round2(schedule.reduce((sum, row) => sum + row.principal, 0)),
    total_depreciation: round2(schedule.reduce((sum, row) => sum + row.depreciation, 0)),
    outstanding_liability: last ? last.closing_liability : 0,
    rou_net: last ? last.rou_closing : 0,
  };
}
