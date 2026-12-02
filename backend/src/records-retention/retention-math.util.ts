/**
 * Pure retention arithmetic. No Nest or TypeORM imports, so date math,
 * hold precedence and disposal decisions are exhaustively testable.
 */

import type { RecordStatus } from './entities';

const DAY_MS = 86_400_000;
export const RETENTION_ACTIONS = ['archive', 'delete', 'anonymize'] as const;
export type RetentionAction = (typeof RETENTION_ACTIONS)[number];

export function dateOnly(value: string | Date): string {
  const date = value instanceof Date ? value : new Date(value);
  if (!Number.isFinite(date.getTime())) return '';
  return date.toISOString().slice(0, 10);
}

/** Inclusive retention window: created + retention days. */
export function retentionDueDate(
  createdOn: string,
  retentionDays: number,
): string {
  const start = new Date(`${createdOn}T00:00:00Z`).getTime();
  const days = Math.max(1, Math.trunc(Number(retentionDays) || 0));
  if (!Number.isFinite(start)) return '';
  return new Date(start + days * DAY_MS).toISOString().slice(0, 10);
}

export function daysUntilDue(
  dueDate: string,
  asOf: Date = new Date(),
): number {
  const due = new Date(`${dueDate}T00:00:00Z`).getTime();
  const now = new Date(dateOnly(asOf) + 'T00:00:00Z').getTime();
  if (!Number.isFinite(due)) return 0;
  return Math.ceil((due - now) / DAY_MS);
}

export interface RecordLifecycleInput {
  retention_due: string;
  hold_count: number;
  status: RecordStatus;
  asOf?: Date;
}

export type RecordLifecycle =
  | 'under_hold'
  | 'eligible'
  | 'due'
  | 'archived'
  | 'disposed'
  | 'active';

/** Legal holds override the retention clock; terminal states stay terminal. */
export function recordLifecycle(input: RecordLifecycleInput): RecordLifecycle {
  if (input.status === 'disposed') return 'disposed';
  if (input.status === 'archived') return 'archived';
  if (Number(input.hold_count) > 0) return 'under_hold';
  const remaining = daysUntilDue(input.retention_due, input.asOf);
  if (remaining <= 0) return 'eligible';
  if (remaining <= 30) return 'due';
  return 'active';
}

export interface DisposalDecision {
  eligible: boolean;
  reason: 'eligible' | 'under_hold' | 'not_due' | 'terminal';
}

/** Strict gate: only unheld, non-terminal records past their due date qualify. */
export function disposalDecision(
  input: RecordLifecycleInput,
): DisposalDecision {
  const lifecycle = recordLifecycle(input);
  if (lifecycle === 'eligible') return { eligible: true, reason: 'eligible' };
  if (lifecycle === 'under_hold') return { eligible: false, reason: 'under_hold' };
  if (lifecycle === 'archived' || lifecycle === 'disposed') {
    return { eligible: false, reason: 'terminal' };
  }
  return { eligible: false, reason: 'not_due' };
}

export interface DisposalStats {
  total: number;
  eligible: number;
  under_hold: number;
  not_due: number;
  terminal: number;
  compliance_pct: number;
}

/** Portfolio-level retention compliance for a set of governed records. */
export function disposalStats(
  records: RecordLifecycleInput[],
  asOf: Date = new Date(),
): DisposalStats {
  const stats: DisposalStats = {
    total: records.length,
    eligible: 0,
    under_hold: 0,
    not_due: 0,
    terminal: 0,
    compliance_pct: 100,
  };
  for (const record of records) {
    const decision = disposalDecision({ ...record, asOf });
    if (decision.eligible) stats.eligible += 1;
    else if (decision.reason === 'under_hold') stats.under_hold += 1;
    else if (decision.reason === 'terminal') stats.terminal += 1;
    else stats.not_due += 1;
  }
  const overdueUnheld = records.filter(
    (record) =>
      record.hold_count === 0 &&
      record.status === 'active' &&
      daysUntilDue(record.retention_due, asOf) < 0,
  ).length;
  stats.compliance_pct =
    stats.total > 0
      ? Math.round(((stats.total - overdueUnheld) / stats.total) * 10000) / 100
      : 100;
  return stats;
}
