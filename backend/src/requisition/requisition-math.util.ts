/**
 * Pure helpers for the purchase-requisition workflow. Everything here is
 * side-effect free so the lifecycle rules, numbering and totals can be unit
 * tested without a database.
 */
import type {
  RequisitionPriority,
  RequisitionStatus,
} from './entities/requisition.entity';

/** Allowed status transitions for a requisition. */
export const REQUISITION_TRANSITIONS: Record<RequisitionStatus, RequisitionStatus[]> = {
  draft: ['submitted', 'cancelled'],
  submitted: ['under_review', 'rejected', 'cancelled'],
  under_review: ['approved', 'rejected', 'submitted'],
  approved: ['converted', 'cancelled'],
  rejected: [],
  converted: [],
  cancelled: [],
};

export function canTransition(from: string, to: string): boolean {
  const allowed = REQUISITION_TRANSITIONS[from as RequisitionStatus];
  return Array.isArray(allowed) && allowed.includes(to as RequisitionStatus);
}

/** Approval SLA in hours per priority. */
export const APPROVAL_SLA_HOURS: Record<RequisitionPriority, number> = {
  urgent: 8,
  high: 24,
  normal: 48,
  low: 72,
};

export function isApprovalOverdue(
  status: string,
  priority: string,
  submittedAt: Date | string | null | undefined,
  now: Date = new Date(),
): boolean {
  if (!['submitted', 'under_review'].includes(status)) return false;
  if (!submittedAt) return false;
  const sla = APPROVAL_SLA_HOURS[priority as RequisitionPriority] ?? 48;
  const submitted = new Date(submittedAt).getTime();
  if (Number.isNaN(submitted)) return false;
  return now.getTime() - submitted > sla * 3_600_000;
}

/** Round to 2 decimals without floating point drift. */
export function round2(value: number): number {
  return Number((Math.round((Number(value) + Number.EPSILON) * 100) / 100).toFixed(2));
}

export function computeItemTotal(quantity: number, unitPrice: number): number {
  return round2((Number(quantity) || 0) * (Number(unitPrice) || 0));
}

export function computeEstimatedTotal(
  items: Array<{ quantity: number; estimated_unit_price: number }>,
): number {
  return round2(
    items.reduce((sum, item) => sum + computeItemTotal(item.quantity, item.estimated_unit_price), 0),
  );
}

/**
 * Build a human-meaningful requisition number: PR-<yyyymmdd>-<5-digit seq>.
 * The sequence is zero-padded so lexicographic ordering matches creation order.
 */
export function buildPrNumber(date: Date, sequence: number): string {
  const ymd = date.toISOString().slice(0, 10).replace(/-/g, '');
  return `PR-${ymd}-${String(sequence).padStart(5, '0')}`;
}

/** Extract the numeric sequence from a PR number, or null if malformed. */
export function parsePrSequence(prNumber: string): number | null {
  const match = /^PR-\d{8}-(\d{5})$/.exec(prNumber || '');
  return match ? Number(match[1]) : null;
}

/** Aggregate helpers for list/summary responses. */
export function summarizeRequisitions(
  rows: Array<{ status: string; priority: string; estimated_total: number | string }>,
) {
  const byStatus: Record<string, number> = {};
  const byPriority: Record<string, number> = {};
  let totalEstimatedValue = 0;
  for (const row of rows) {
    byStatus[row.status] = (byStatus[row.status] || 0) + 1;
    byPriority[row.priority] = (byPriority[row.priority] || 0) + 1;
    totalEstimatedValue += Number(row.estimated_total) || 0;
  }
  return {
    count: rows.length,
    by_status: byStatus,
    by_priority: byPriority,
    total_estimated_value: round2(totalEstimatedValue),
  };
}

/** Average approval turnaround in hours between submit and review. */
export function averageApprovalHours(
  rows: Array<{ submitted_at: Date | string | null; reviewed_at: Date | string | null }>,
): number | null {
  const samples = rows
    .filter((r) => r.submitted_at && r.reviewed_at)
    .map(
      (r) =>
        (new Date(r.reviewed_at as string).getTime() -
          new Date(r.submitted_at as string).getTime()) /
        3_600_000,
    )
    .filter((hours) => Number.isFinite(hours) && hours >= 0);
  if (!samples.length) return null;
  return round2(samples.reduce((a, b) => a + b, 0) / samples.length);
}
