/**
 * Pure arithmetic for accounts-receivable collections. No Nest or TypeORM
 * imports, so aging, priority, cadence and escalation rules are exhaustively
 * testable without a database.
 */

import type { AgingBucket } from './entities';

export const AGING_BUCKET_ORDER: AgingBucket[] = [
  'current',
  '1_30',
  '31_60',
  '61_90',
  'over_90',
];

const DAY_MS = 86_400_000;

export function round2(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

/** Canonical bucket for a non-negative days-past-due count. */
export function agingBucket(daysPastDue: number): AgingBucket {
  const days = Math.max(0, Math.trunc(Number(daysPastDue) || 0));
  if (days === 0) return 'current';
  if (days <= 30) return '1_30';
  if (days <= 60) return '31_60';
  if (days <= 90) return '61_90';
  return 'over_90';
}

export interface InvoiceLike {
  amount: number;
  due_date: string | Date;
  paid_amount?: number;
  disputed?: boolean;
}

export interface AgingBucketTotal {
  bucket: AgingBucket;
  count: number;
  amount: number;
}

export interface AgingSummary {
  buckets: AgingBucketTotal[];
  total_outstanding: number;
  total_overdue: number;
  invoice_count: number;
  disputed_count: number;
  disputed_amount: number;
  weighted_days_past_due: number;
}

/**
 * Roll up outstanding invoice exposure into the five standard aging buckets.
 * Fully paid invoices are excluded; every bucket is always present so a UI can
 * render a stable chart even on an empty ledger.
 */
export function agingSummary(
  invoices: InvoiceLike[],
  asOf: Date = new Date(),
): AgingSummary {
  const now = asOf.getTime();
  const totals = new Map<AgingBucket, AgingBucketTotal>(
    AGING_BUCKET_ORDER.map((bucket) => [bucket, { bucket, count: 0, amount: 0 }]),
  );
  let totalOutstanding = 0;
  let totalOverdue = 0;
  let invoiceCount = 0;
  let disputedCount = 0;
  let disputedAmount = 0;
  let weightedDays = 0;

  for (const invoice of invoices) {
    const outstanding = round2(
      Math.max(0, Number(invoice.amount) || 0) -
        Math.max(0, Number(invoice.paid_amount) || 0),
    );
    if (outstanding <= 0) continue;
    const due = new Date(invoice.due_date).getTime();
    const days = Number.isFinite(due)
      ? Math.max(0, Math.floor((now - due) / DAY_MS))
      : 0;
    const bucket = agingBucket(days);
    const row = totals.get(bucket)!;
    row.count += 1;
    row.amount = round2(row.amount + outstanding);
    totalOutstanding = round2(totalOutstanding + outstanding);
    weightedDays += outstanding * days;
    if (bucket !== 'current') totalOverdue = round2(totalOverdue + outstanding);
    if (invoice.disputed) {
      disputedCount += 1;
      disputedAmount = round2(disputedAmount + outstanding);
    }
    invoiceCount += 1;
  }

  return {
    buckets: AGING_BUCKET_ORDER.map((bucket) => totals.get(bucket)!),
    total_outstanding: totalOutstanding,
    total_overdue: round2(totalOverdue),
    invoice_count: invoiceCount,
    disputed_count: disputedCount,
    disputed_amount: disputedAmount,
    weighted_days_past_due:
      totalOutstanding > 0 ? round2(weightedDays / totalOutstanding) : 0,
  };
}

export type CollectionPriority = 'low' | 'medium' | 'high' | 'critical';
export type CustomerTier = 'standard' | 'premium' | 'strategic';

export interface PriorityInput {
  days_past_due: number;
  outstanding_amount: number;
  disputed?: boolean;
  active_ptp?: boolean;
  customer_tier?: CustomerTier;
}

export interface PriorityResult {
  score: number;
  priority: CollectionPriority;
}

/**
 * Risk score in 0..100. Aging is the dominant signal; exposure size uses a
 * log scale so one very large invoice cannot dominate the whole queue, and an
 * active promise-to-pay reduces immediate collection urgency.
 */
export function collectionPriority(input: PriorityInput): PriorityResult {
  const days = Math.max(0, Number(input.days_past_due) || 0);
  const amount = Math.max(0, Number(input.outstanding_amount) || 0);
  const daysScore = Math.min(40, (days / 90) * 40);
  const amountScore = Math.min(25, (Math.log10(1 + amount) / 6) * 25);
  const disputeScore = input.disputed ? 12 : 0;
  const ptpScore = input.active_ptp ? 0 : 10;
  const tier =
    input.customer_tier === 'strategic'
      ? 13
      : input.customer_tier === 'premium'
        ? 8
        : 0;
  const score = round2(
    Math.max(0, Math.min(100, daysScore + amountScore + disputeScore + ptpScore + tier)),
  );
  const priority: CollectionPriority =
    score >= 75 ? 'critical' : score >= 50 ? 'high' : score >= 25 ? 'medium' : 'low';
  return { score, priority };
}

export interface CadencePolicy {
  notice_interval_days: number;
  max_notices: number;
  channel: string;
}

export interface CadenceResult {
  notice_level: number;
  interval_days: number;
  due_date: string;
  channel: string;
}

/**
 * Escalating dunning cadence: each successive notice waits 50% longer than the
 * previous one. The level is capped by policy so a runaway loop cannot emit
 * unlimited reminders.
 */
export function dunningCadence(
  policy: CadencePolicy,
  noticeLevel: number,
  asOf: Date = new Date(),
): CadenceResult {
  const base = Math.max(1, Math.trunc(Number(policy.notice_interval_days) || 1));
  const max = Math.max(1, Math.trunc(Number(policy.max_notices) || 1));
  const level = Math.max(1, Math.min(max, Math.trunc(Number(noticeLevel) || 1)));
  const interval = Math.ceil(base * (1 + (level - 1) * 0.5));
  const due = new Date(asOf.getTime() + interval * DAY_MS);
  return {
    notice_level: level,
    interval_days: interval,
    due_date: due.toISOString().slice(0, 10),
    channel: policy.channel,
  };
}

export interface EscalationInput {
  days_past_due: number;
  notice_count: number;
  outstanding_amount: number;
  auto_escalate: boolean;
  escalate_after_days: number;
  max_notices: number;
  escalation_amount: number;
}

/** Escalation needs exhausted reminders or a severe aged/high-value exposure. */
export function shouldEscalate(input: EscalationInput): boolean {
  if (!input.auto_escalate) return false;
  const days = Math.max(0, Number(input.days_past_due) || 0);
  const notices = Math.max(0, Number(input.notice_count) || 0);
  const amount = Math.max(0, Number(input.outstanding_amount) || 0);
  const exhausted =
    days >= Number(input.escalate_after_days) &&
    notices >= Math.max(1, Number(input.max_notices));
  const severe =
    days >= 90 && amount >= Math.max(0, Number(input.escalation_amount) || 0);
  return exhausted || severe;
}

export type PtpHealth = 'on_track' | 'at_risk' | 'breached';

/** Promise-to-pay health relative to today. */
export function ptpHealth(promisedDate: string | Date, asOf: Date = new Date()): {
  status: PtpHealth;
  days_until: number;
} {
  const promised = new Date(promisedDate).getTime();
  const now = asOf.getTime();
  if (!Number.isFinite(promised)) {
    return { status: 'breached', days_until: -1 };
  }
  const daysUntil = Math.ceil((promised - now) / DAY_MS);
  const status: PtpHealth =
    daysUntil < 0 ? 'breached' : daysUntil <= 3 ? 'at_risk' : 'on_track';
  return { status, days_until: daysUntil };
}

/** Share of overdue value that is not tied up in a dispute. */
export function collectableRatio(summary: AgingSummary): number {
  if (summary.total_outstanding <= 0) return 100;
  return round2(
    ((summary.total_outstanding - summary.disputed_amount) /
      summary.total_outstanding) *
      100,
  );
}
