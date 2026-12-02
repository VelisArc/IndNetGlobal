/**
 * Pure lending / loan servicing arithmetic. Deterministic, no Nest or database
 * dependencies, so amortisation, delinquency and payoff rules can be tested
 * exhaustively.
 */

export function round2(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

function nonNegative(value: unknown): number {
  const parsed = Number(value);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : 0;
}

/** Convert an annual nominal rate to an equivalent monthly periodic rate. */
export function monthlyRate(annualRatePct: number): number {
  return Math.max(0, Number(annualRatePct) || 0) / 100 / 12;
}

/**
 * Equated monthly instalment for a fully amortising loan. Uses the standard
 * annuity formula, with a zero-interest branch that simply divides the
 * principal across the tenure.
 */
export function equatedMonthlyInstalment(
  principal: number,
  annualRatePct: number,
  months: number,
): number {
  const p = nonNegative(principal);
  const n = Math.max(0, Math.trunc(nonNegative(months)));
  if (p === 0 || n === 0) return 0;
  const r = monthlyRate(annualRatePct);
  if (r === 0) return round2(p / n);
  const factor = Math.pow(1 + r, n);
  return round2((p * r * factor) / (factor - 1));
}

/** Upfront processing fee for a principal and percentage. */
export function processingFee(principal: number, feePct: number): number {
  return round2(nonNegative(principal) * (Math.max(0, Number(feePct) || 0) / 100));
}

export interface AmortisationInput {
  principal: number;
  annual_rate_pct: number;
  months: number;
  start_date: string | Date;
}

export interface AmortisationRow {
  period: number;
  due_date: string;
  opening_balance: number;
  emi: number;
  interest: number;
  principal: number;
  closing_balance: number;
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

/**
 * Build a full amortisation schedule. Interest accrues on the opening balance,
 * the EMI is constant, and the final instalment absorbs any rounding residual
 * so the closing balance lands exactly on zero.
 */
export function buildAmortisation(input: AmortisationInput): AmortisationRow[] {
  const months = Math.max(0, Math.trunc(nonNegative(input.months)));
  if (months === 0) return [];
  const emi = equatedMonthlyInstalment(
    input.principal,
    input.annual_rate_pct,
    months,
  );
  const r = monthlyRate(input.annual_rate_pct);
  let balance = nonNegative(input.principal);
  const rows: AmortisationRow[] = [];
  for (let index = 1; index <= months; index += 1) {
    const opening = round2(balance);
    const interest = round2(opening * r);
    const isFinal = index === months;
    let principal = round2(emi - interest);
    let instalment = emi;
    if (isFinal) {
      principal = opening;
      instalment = round2(principal + interest);
    }
    principal = round2(Math.min(opening, Math.max(0, principal)));
    const closing = round2(Math.max(0, opening - principal));
    const dueDate = addMonthsIso(input.start_date, index - 1);
    rows.push({
      period: index,
      due_date: dueDate,
      opening_balance: opening,
      emi: instalment,
      interest,
      principal,
      closing_balance: closing,
    });
    balance = closing;
  }
  return rows;
}

/** Outstanding principal after a number of paid instalments. */
export function outstandingAfter(
  principal: number,
  annualRatePct: number,
  months: number,
  paidCount: number,
): number {
  const schedule = buildAmortisation({
    principal,
    annual_rate_pct: annualRatePct,
    months,
    start_date: '2000-01-01',
  });
  const paid = Math.max(0, Math.min(schedule.length, Math.trunc(paidCount)));
  if (paid === 0) return round2(nonNegative(principal));
  return schedule[paid - 1].closing_balance;
}

export interface PayoffResult {
  outstanding_principal: number;
  accrued_interest: number;
  payoff_amount: number;
}

/** Payoff quote: outstanding principal plus interest accrued to today. */
export function payoffQuote(
  principal: number,
  annualRatePct: number,
  months: number,
  paidCount: number,
): PayoffResult {
  const outstanding = outstandingAfter(principal, annualRatePct, months, paidCount);
  const monthlyInterest = round2(outstanding * monthlyRate(annualRatePct));
  return {
    outstanding_principal: outstanding,
    accrued_interest: monthlyInterest,
    payoff_amount: round2(outstanding + monthlyInterest),
  };
}

export type DelinquencyBucket = 'current' | '1-30' | '31-60' | '61-90' | '90+';

/** Classify a delinquency bucket from the number of days past due. */
export function delinquencyBucket(daysPastDue: number): DelinquencyBucket {
  const days = Math.max(0, Math.trunc(nonNegative(daysPastDue)));
  if (days === 0) return 'current';
  if (days <= 30) return '1-30';
  if (days <= 60) return '31-60';
  if (days <= 90) return '61-90';
  return '90+';
}

/** Days between a due date and an as-of date; negative when not yet due. */
export function daysPastDue(dueDate: string | Date, asOf: string | Date): number {
  const due = new Date(dueDate);
  const now = new Date(asOf);
  if (!Number.isFinite(due.getTime()) || !Number.isFinite(now.getTime())) return 0;
  return Math.floor((now.getTime() - due.getTime()) / 86400000);
}

/** Total interest payable over the full life of the loan. */
export function totalInterest(principal: number, annualRatePct: number, months: number): number {
  const schedule = buildAmortisation({
    principal,
    annual_rate_pct: annualRatePct,
    months,
    start_date: '2000-01-01',
  });
  return round2(schedule.reduce((sum, row) => sum + row.interest, 0));
}

/** Debt-service coverage ratio: net operating income over debt service. */
export function debtServiceCoverage(netOperatingIncome: number, debtService: number): number {
  const service = nonNegative(debtService);
  if (service === 0) return 0;
  return Math.round((nonNegative(netOperatingIncome) / service) * 100) / 100;
}

export function loanSummary(rows: AmortisationRow[]) {
  const list = rows || [];
  const last = list[list.length - 1];
  return {
    instalments: list.length,
    total_interest: round2(list.reduce((sum, row) => sum + row.interest, 0)),
    total_principal: round2(list.reduce((sum, row) => sum + row.principal, 0)),
    outstanding: last ? last.closing_balance : 0,
  };
}