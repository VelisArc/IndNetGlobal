/**
 * Pure arithmetic for workforce management: attendance, overtime, leave
 * accrual, salary proration, progressive income tax and payslip components.
 *
 * No Nest, TypeORM or database imports live here so every rule can be tested
 * exhaustively and reused by payroll, dashboards and projections alike.
 */

export function round2(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

export interface WorkMinutesInput {
  clock_in: string | Date;
  clock_out: string | Date;
  break_minutes?: number;
}

export interface WorkMinutesResult {
  work_minutes: number;
  break_minutes: number;
  span_minutes: number;
  valid: boolean;
}

/** Elapsed minutes between two clock events less an authorised break. */
export function computeWorkMinutes(input: WorkMinutesInput): WorkMinutesResult {
  const start = new Date(input.clock_in).getTime();
  const end = new Date(input.clock_out).getTime();
  if (!Number.isFinite(start) || !Number.isFinite(end) || end <= start) {
    return { work_minutes: 0, break_minutes: 0, span_minutes: 0, valid: false };
  }
  const span = Math.floor((end - start) / 60000);
  const breakMinutes = Math.max(
    0,
    Math.min(Math.round(Number(input.break_minutes) || 0), span),
  );
  return {
    work_minutes: Math.max(0, span - breakMinutes),
    break_minutes: breakMinutes,
    span_minutes: span,
    valid: true,
  };
}

export interface OvertimeInput {
  work_minutes: number;
  standard_minutes?: number;
  threshold_minutes?: number;
  bucket_minutes?: number;
}

export interface OvertimeResult {
  overtime_minutes: number;
  threshold_minutes: number;
  billable_buckets: number;
}

/**
 * Overtime is only the time worked beyond the configured threshold. By
 * default it is rounded down to whole 30 minute buckets so partial periods
 * cannot be billed as full ones.
 */
export function overtimeMinutes(input: OvertimeInput): OvertimeResult {
  const work = Math.max(0, Number(input.work_minutes) || 0);
  const standard = Math.max(0, Number(input.standard_minutes ?? 480) || 0);
  const threshold = Math.max(
    0,
    Number(input.threshold_minutes ?? standard) || 0,
  );
  const raw = Math.max(0, work - threshold);
  const bucket = Math.max(0, Number(input.bucket_minutes ?? 30) || 0);
  const billable = bucket > 0 ? Math.floor(raw / bucket) * bucket : raw;
  return {
    overtime_minutes: billable,
    threshold_minutes: threshold,
    billable_buckets: bucket > 0 ? Math.floor(raw / bucket) : 0,
  };
}

export interface LeaveAccrualInput {
  joining_date: string | Date;
  as_of?: string | Date;
  accrual_per_month?: number;
  max_carry_forward_days?: number;
  used_days?: number;
}

export interface LeaveAccrualResult {
  elapsed_months: number;
  accrued_days: number;
  carry_forward_days: number;
  used_days: number;
  available_days: number;
}

/** Accrue paid leave per elapsed month, cap carry-forward, then net off usage. */
export function leaveAccrual(input: LeaveAccrualInput): LeaveAccrualResult {
  const joined = new Date(input.joining_date).getTime();
  const asOf = input.as_of
    ? new Date(input.as_of).getTime()
    : Date.now();
  if (!Number.isFinite(joined) || !Number.isFinite(asOf) || asOf < joined) {
    return {
      elapsed_months: 0,
      accrued_days: 0,
      carry_forward_days: 0,
      used_days: 0,
      available_days: 0,
    };
  }
  const months = Math.max(0, Math.floor((asOf - joined) / (30 * 86400000)));
  const rate = Math.max(0, Number(input.accrual_per_month ?? 1.25) || 0);
  const accrued = round2(months * rate);
  const maxCarry = Math.max(0, Number(input.max_carry_forward_days ?? 15) || 0);
  const carry = round2(Math.min(accrued, maxCarry));
  const used = round2(Math.max(0, Number(input.used_days) || 0));
  return {
    elapsed_months: months,
    accrued_days: accrued,
    carry_forward_days: carry,
    used_days: used,
    available_days: round2(Math.max(0, carry - used)),
  };
}

export interface TaxSlab {
  upto: number;
  rate_pct: number;
}

/** Default annual slabs; callers may substitute their own jurisdiction. */
export const DEFAULT_TAX_SLABS: TaxSlab[] = [
  { upto: 250000, rate_pct: 0 },
  { upto: 500000, rate_pct: 5 },
  { upto: 1000000, rate_pct: 10 },
  { upto: 2000000, rate_pct: 20 },
  { upto: Number.POSITIVE_INFINITY, rate_pct: 30 },
];

/** Progressive tax: each slab is charged only on the income inside it. */
export function progressiveTax(
  annualTaxable: number,
  slabs: TaxSlab[] = DEFAULT_TAX_SLABS,
): number {
  const value = Math.max(0, Number(annualTaxable) || 0);
  let lower = 0;
  let tax = 0;
  for (const slab of slabs) {
    const upper = Math.max(lower, Number(slab.upto));
    if (value <= lower) break;
    const slice = Math.min(value, upper) - lower;
    if (slice > 0) tax += slice * (Math.max(0, slab.rate_pct) || 0) / 100;
    lower = upper;
    if (!Number.isFinite(upper)) break;
  }
  return round2(tax);
}

export interface PayrollInput {
  gross_monthly: number;
  pf_rate_pct?: number;
  tax_rate_pct?: number;
  professional_tax?: number;
  lwf?: number;
  other_deductions?: number;
  annual_taxable?: number;
  use_progressive_tax?: boolean;
  slabs?: TaxSlab[];
}

export interface PayrollComponent {
  code: string;
  label: string;
  kind: 'earning' | 'deduction';
  amount: number;
}

export interface PayrollResult {
  gross: number;
  earnings: PayrollComponent[];
  deductions: PayrollComponent[];
  total_deductions: number;
  tax: number;
  net: number;
}

/** Build a full payslip breakdown and guarantee net = gross - deductions. */
export function computePayroll(input: PayrollInput): PayrollResult {
  const gross = round2(Math.max(0, Number(input.gross_monthly) || 0));
  const pfRate = Math.max(0, Number(input.pf_rate_pct ?? 12) || 0);
  const pf = round2(gross * pfRate / 100);
  const professionalTax = round2(Math.max(0, Number(input.professional_tax) || 0));
  const lwf = round2(Math.max(0, Number(input.lwf) || 0));
  const other = round2(Math.max(0, Number(input.other_deductions) || 0));
  const annual =
    input.annual_taxable != null
      ? Math.max(0, Number(input.annual_taxable) || 0)
      : gross * 12;
  const tax =
    input.use_progressive_tax === false
      ? round2(annual * Math.max(0, Number(input.tax_rate_pct) || 0) / 100 / 12)
      : round2(progressiveTax(annual, input.slabs) / 12);

  const earnings: PayrollComponent[] = [
    { code: 'BASIC', label: 'Basic & allowances', kind: 'earning' as const, amount: gross },
  ];
  const deductions: PayrollComponent[] = [
    { code: 'PF', label: 'Provident fund', kind: 'deduction' as const, amount: pf },
    { code: 'TAX', label: 'Income tax (TDS)', kind: 'deduction' as const, amount: tax },
    { code: 'PT', label: 'Professional tax', kind: 'deduction' as const, amount: professionalTax },
    { code: 'LWF', label: 'Labour welfare fund', kind: 'deduction' as const, amount: lwf },
    { code: 'OTHER', label: 'Other deductions', kind: 'deduction' as const, amount: other },
  ].filter((component) => component.amount > 0);
  const totalDeductions = round2(
    deductions.reduce((sum, component) => sum + component.amount, 0),
  );
  return {
    gross,
    earnings,
    deductions,
    total_deductions: totalDeductions,
    tax,
    net: round2(gross - totalDeductions),
  };
}

export interface ProrationInput {
  base_salary: number;
  working_days: number;
  present_days: number;
  paid_leave_days?: number;
}

export interface ProrationResult {
  gross: number;
  per_day: number;
  paid_days: number;
  unpaid_days: number;
}

/** Pro-rate a monthly salary over paid days; unpaid days are never paid. */
export function prorateSalary(input: ProrationInput): ProrationResult {
  const working = Math.max(0, Math.round(Number(input.working_days) || 0));
  const base = Math.max(0, Number(input.base_salary) || 0);
  const present = Math.max(0, Number(input.present_days) || 0);
  const paidLeave = Math.max(0, Number(input.paid_leave_days) || 0);
  const paidDays = Math.min(working, round2(present + paidLeave));
  const perDay = working > 0 ? round2(base / working) : 0;
  return {
    gross: round2(perDay * paidDays),
    per_day: perDay,
    paid_days: paidDays,
    unpaid_days: round2(Math.max(0, working - paidDays)),
  };
}

export type AttendanceBand = 'excellent' | 'good' | 'average' | 'poor';

export interface AttendanceInput {
  present_days: number;
  working_days: number;
  paid_leave_days?: number;
  overtime_minutes?: number;
}

export interface AttendanceResult {
  score: number;
  band: AttendanceBand;
  attendance_pct: number;
  overtime_hours: number;
}

export function attendanceScore(input: AttendanceInput): AttendanceResult {
  const working = Math.max(0, Number(input.working_days) || 0);
  const present = Math.max(0, Number(input.present_days) || 0);
  const paidLeave = Math.max(0, Number(input.paid_leave_days) || 0);
  const attendancePct =
    working > 0 ? round2(((present + paidLeave) / working) * 100) : 0;
  const overtimeHours = round2(Math.max(0, Number(input.overtime_minutes) || 0) / 60);
  const bonus = Math.min(5, overtimeHours / 4);
  const score = round2(
    Math.min(100, Math.max(0, Math.min(100, attendancePct) * 0.95 + bonus)),
  );
  const band: AttendanceBand =
    score >= 90 ? 'excellent' : score >= 75 ? 'good' : score >= 60 ? 'average' : 'poor';
  return { score, band, attendance_pct: attendancePct, overtime_hours: overtimeHours };
}

export interface LeaveDaysInput {
  start_date: string | Date;
  end_date: string | Date;
  half_days?: number;
  holidays?: string[];
  weekly_off_days?: number[];
}

export interface LeaveDaysResult {
  calendar_days: number;
  chargeable_days: number;
  excluded_days: number;
}

/** Chargeable leave days exclude weekly offs and configured holidays. */
export function computeLeaveDays(input: LeaveDaysInput): LeaveDaysResult {
  const start = new Date(input.start_date).getTime();
  const end = new Date(input.end_date).getTime();
  if (!Number.isFinite(start) || !Number.isFinite(end) || end < start) {
    return { calendar_days: 0, chargeable_days: 0, excluded_days: 0 };
  }
  const holidays = new Set(
    (input.holidays || []).map((day) => new Date(day).toISOString().slice(0, 10)),
  );
  const weekly = new Set((input.weekly_off_days ?? [0, 6]).map((day) => Number(day)));
  let calendarDays = 0;
  let chargeableDays = 0;
  let excludedDays = 0;
  const cursor = new Date(start);
  while (cursor.getTime() <= end) {
    calendarDays += 1;
    const key = cursor.toISOString().slice(0, 10);
    if (weekly.has(cursor.getUTCDay()) || holidays.has(key)) excludedDays += 1;
    else chargeableDays += 1;
    cursor.setUTCDate(cursor.getUTCDate() + 1);
  }
  chargeableDays = round2(
    Math.max(0, chargeableDays - Math.max(0, Number(input.half_days) || 0)),
  );
  return { calendar_days: calendarDays, chargeable_days: chargeableDays, excluded_days: excludedDays };
}
