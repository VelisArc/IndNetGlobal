/**
 * Pure arithmetic for laboratory information management. No Nest, TypeORM or
 * database imports live here.
 */

export type LimitCheck = 'below' | 'within' | 'above';
export type AgingBand = 'fresh' | 'normal' | 'aging' | 'overdue';

export function round2(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

export function daysBetween(asOf: string | Date, target: string | Date): number {
  const start = new Date(asOf).getTime();
  const end = new Date(target).getTime();
  if (!Number.isFinite(start) || !Number.isFinite(end)) return 0;
  return Math.ceil((end - start) / 86400000);
}

/** Compares a measured value against acceptance limits. */
export function limitCheck(
  measured: number | null | undefined,
  lower: number | null | undefined,
  upper: number | null | undefined,
): LimitCheck {
  const value = measured == null ? null : Number(measured);
  if (value == null || !Number.isFinite(value)) return 'within';
  const floor = lower == null ? null : Number(lower);
  const ceiling = upper == null ? null : Number(upper);
  if (floor != null && Number.isFinite(floor) && value < floor) return 'below';
  if (ceiling != null && Number.isFinite(ceiling) && value > ceiling) return 'above';
  return 'within';
}

/** Maps a limit check plus optional QC to a test status. */
export function testStatusFromCheck(check: LimitCheck, qc?: string): TestStatus {
  if (qc === 'fail') return 'failed';
  if (check === 'below' || check === 'above') return 'flagged';
  return 'passed';
}

type TestStatus = 'pending' | 'in_progress' | 'passed' | 'failed' | 'flagged' | 'cancelled';

export interface SampleHealthInput {
  status: string;
  received_at: string | Date;
  due_date?: string | Date | null;
  tests: Array<{ status: string }>;
}

export interface SampleHealth {
  days_received: number;
  days_to_due: number | null;
  aging_band: AgingBand;
  test_pct: number;
  passed: number;
  failed: number;
  overdue: boolean;
}

export function sampleHealth(
  sample: SampleHealthInput,
  asOf: string | Date = new Date(),
): SampleHealth {
  const daysReceived = Math.max(0, daysBetween(sample.received_at, asOf));
  const daysToDue = sample.due_date ? daysBetween(asOf, sample.due_date) : null;
  const band: AgingBand =
    daysReceived > 14 ? 'overdue' : daysReceived > 7 ? 'aging' : daysReceived > 2 ? 'normal' : 'fresh';
  const tests = sample.tests || [];
  const passed = tests.filter((t) => t.status === 'passed').length;
  const failed = tests.filter((t) => ['failed', 'rejected'].includes(t.status)).length;
  const overdue =
    ['received', 'in_progress'].includes(sample.status) && daysToDue !== null && daysToDue < 0;
  return {
    days_received: daysReceived,
    days_to_due: daysToDue,
    aging_band: band,
    test_pct: tests.length > 0 ? round2((tests.length / tests.length) * 100) : 0,
    passed,
    failed,
    overdue,
  };
}

const TEST_ORDER = ['pending', 'in_progress', 'passed', 'failed', 'flagged', 'cancelled'];
export function testRank(status: string): number {
  return TEST_ORDER.indexOf(status) ?? -1;
}

export function instrumentCalibrationDue(
  lastCalibrated: string | Date | null | undefined,
  intervalDays: number,
  asOf: string | Date = new Date(),
): { days_since: number | null; days_until_due: number | null; overdue: boolean } {
  if (!lastCalibrated) return { days_since: null, days_until_due: null, overdue: false };
  const daysSince = Math.max(0, daysBetween(lastCalibrated, asOf));
  const interval = Math.max(0, Number(intervalDays) || 0);
  const daysUntilDue = interval > 0 ? interval - daysSince : null;
  return {
    days_since: daysSince,
    days_until_due: daysUntilDue,
    overdue: daysUntilDue !== null && daysUntilDue < 0,
  };
}

export interface QCInput {
  measured: number;
  target: number;
  lower?: number | null;
  upper?: number | null;
}

export type QCResult = 'pass' | 'warning' | 'fail';

/** Westgard-style simple QC: within +/-2s of target passes; beyond flags. */
export function evaluateQC(input: QCInput): { check: LimitCheck; result: QCResult; z_score: number } {
  const measured = Number(input.measured);
  const target = Number(input.target);
  const lower = input.lower == null ? null : Number(input.lower);
  const upper = input.upper == null ? null : Number(input.upper);
  const spread = (upper != null && lower != null && Number.isFinite(upper) && Number.isFinite(lower))
    ? (upper - lower) / 4
    : Math.max(1, Math.abs(target) * 0.1);
  const zScore = spread > 0 ? round2((measured - target) / spread) : 0;
  const check = limitCheck(measured, lower, upper);
  const result =
    Math.abs(zScore) <= 2 ? 'pass' : Math.abs(zScore) <= 3 ? 'warning' : 'fail';
  return { check, result, z_score: zScore };
}

export function limsStats(samples: Array<{ status: string }>) {
  const rows = samples || [];
  return {
    total: rows.length,
    received: rows.filter((r) => r.status === 'received').length,
    in_progress: rows.filter((r) => r.status === 'in_progress').length,
    completed: rows.filter((r) => r.status === 'completed').length,
    rejected: rows.filter((r) => r.status === 'rejected').length,
    cancelled: rows.filter((r) => r.status === 'cancelled').length,
    completion_pct: rows.length > 0 ? round2((rows.filter((r) => r.status === 'completed').length / rows.length) * 100) : 0,
  };
}

export function limsNumber(prefix: string, sequence: number, date: Date | string): string {
  const stamp = new Date(date).toISOString().slice(0, 10).replace(/-/g, '');
  return `${String(prefix || 'LMS').toUpperCase()}-${stamp}-${String(Math.max(0, Math.trunc(sequence))).padStart(5, '0')}`;
}
