/**
 * Pure math helpers for the procurement policy engine. No I/O, no DB.
 */

export function roundMoney(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.round(value * 100) / 100;
}

export function normalizeCurrency(value: unknown): string {
  const v = String(value ?? '').trim().toUpperCase();
  return /^[A-Z]{3}$/.test(v) ? v : 'USD';
}

export function toNumber(value: unknown): number {
  if (value === null || value === undefined || value === '') return 0;
  const n = typeof value === 'number' ? value : Number(String(value).replace(/,/g, ''));
  return Number.isFinite(n) ? n : 0;
}

export function severityRank(severity: string): number {
  switch (severity) {
    case 'info':
      return 1;
    case 'warning':
      return 2;
    case 'critical':
      return 3;
    default:
      return 0;
  }
}

/** Returns true when amount exceeds threshold according to operator. */
export function thresholdBreached(
  amount: number,
  threshold: number | null | undefined,
  operator: 'gt' | 'gte' | 'lt' | 'lte' | 'eq' = 'gt',
): boolean {
  const t = threshold ?? 0;
  switch (operator) {
    case 'gt':
      return amount > t;
    case 'gte':
      return amount >= t;
    case 'lt':
      return amount < t;
    case 'lte':
      return amount <= t;
    case 'eq':
      return amount === t;
    default:
      return false;
  }
}

export interface ApprovalBand {
  id?: string;
  min_amount: number;
  max_amount: number | null;
  approver_role?: string | null;
  approver_user_id?: string | null;
  sequence_order: number;
  approval_type: 'sequential' | 'parallel' | 'any_one';
  escalation_hours: number;
}

/** Find the band whose [min,max] range contains the amount. */
export function bandForAmount(bands: ApprovalBand[], amount: number): ApprovalBand | null {
  const sorted = [...bands].sort((a, b) => a.min_amount - b.min_amount);
  for (const b of sorted) {
    const min = b.min_amount ?? 0;
    const max = b.max_amount === null || b.max_amount === undefined ? Infinity : b.max_amount;
    if (amount >= min && amount <= max) return b;
  }
  // Fall back to the highest band if amount exceeds all ranges.
  if (sorted.length && amount > (sorted[sorted.length - 1].max_amount ?? 0)) {
    return sorted[sorted.length - 1];
  }
  return null;
}

/** Resolve the full approval chain for an amount from ordered bands. */
export function resolveApprovalChain(bands: ApprovalBand[], amount: number): ApprovalBand[] {
  const applicable = bands
    .filter((b) => amount >= (b.min_amount ?? 0) && (b.max_amount === null || b.max_amount === undefined || amount <= b.max_amount))
    .sort((a, b) => a.sequence_order - b.sequence_order);
  if (applicable.length) return applicable;
  // Highest band fallback.
  const sorted = [...bands].sort((a, b) => a.min_amount - b.min_amount);
  if (sorted.length && amount > (sorted[sorted.length - 1].max_amount ?? 0)) {
    return [sorted[sorted.length - 1]];
  }
  return [];
}

export function isDelegationValid(
  delegation: { max_amount: number; currency: string; start_date: string; end_date: string; status: string },
  amount: number,
  currency: string,
  now: Date = new Date(),
): boolean {
  if (delegation.status !== 'active') return false;
  if (normalizeCurrency(delegation.currency) !== normalizeCurrency(currency)) return false;
  if (amount > (delegation.max_amount ?? 0)) return false;
  const start = new Date(delegation.start_date);
  const end = new Date(delegation.end_date);
  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) return false;
  if (now < start || now > end) return false;
  return true;
}

export function escalationDueAt(evaluatedAt: Date, hours: number): Date {
  const ms = Math.max(1, hours || 1) * 60 * 60 * 1000;
  return new Date(evaluatedAt.getTime() + ms);
}

export function delegationCoversScope(
  delegation: { scope: string; scope_ref?: string | null },
  scope: string,
  scopeRef?: string | null,
): boolean {
  if (delegation.scope === 'global') return true;
  if (delegation.scope !== scope) return false;
  if (!delegation.scope_ref) return true;
  return delegation.scope_ref === (scopeRef ?? null);
}

export function policyApplies(
  policy: { scope: string; scope_ref?: string | null; status: string },
  scope: string,
  scopeRef?: string | null,
): boolean {
  if (policy.status !== 'active') return false;
  if (policy.scope === 'global') return true;
  if (policy.scope !== scope) return false;
  if (!policy.scope_ref) return true;
  return policy.scope_ref === (scopeRef ?? null);
}

export function aggregateSeverity(violations: { severity: string }[]): string {
  if (!violations.length) return 'info';
  let max = 0;
  let result = 'info';
  for (const v of violations) {
    const r = severityRank(v.severity);
    if (r > max) {
      max = r;
      result = v.severity;
    }
  }
  return result;
}
