/**
 * Pure arithmetic for gift card and voucher programmes.
 * No Nest, TypeORM or database imports live here.
 */

export type CardStatus =
  | 'issued'
  | 'active'
  | 'redeemed'
  | 'expired'
  | 'void'
  | 'frozen';
export type ExpiryState = 'valid' | 'expiring' | 'expired';
export type RedeemOutcome = 'applied' | 'partial' | 'rejected';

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

/** Expiry is evaluated in UTC calendar days so time zones cannot shift it. */
export function expiryState(
  expiresAt: string | Date | null | undefined,
  asOf: string | Date = new Date(),
  warnDays = 30,
): ExpiryState {
  if (!expiresAt) return 'valid';
  const days = daysBetween(asOf, expiresAt);
  if (days < 0) return 'expired';
  if (days <= Math.max(0, Number(warnDays) || 0)) return 'expiring';
  return 'valid';
}

/** A stored-value card can be redeemed only when active and within validity. */
export function isRedeemable(
  status: string,
  expiresAt: string | Date | null | undefined,
  asOf: string | Date = new Date(),
): boolean {
  if (status !== 'active') return false;
  if (expiresAt && expiryState(expiresAt, asOf, 0) === 'expired') return false;
  return true;
}

export interface RedeemInput {
  balance: number;
  requested: number;
  allow_partial: boolean;
}

export interface RedeemResult {
  outcome: RedeemOutcome;
  applied: number;
  remaining: number;
  overage: number;
}

/**
 * Apply a redemption against a stored balance. Partial redemption is only
 * permitted when the programme allows it; otherwise the full amount must be
 * covered. The balance is never driven negative.
 */
export function redeemBalance(input: RedeemInput): RedeemResult {
  const balance = Math.max(0, round2(Number(input.balance) || 0));
  const requested = Math.max(0, round2(Number(input.requested) || 0));
  if (requested <= 0) {
    return { outcome: 'rejected', applied: 0, remaining: balance, overage: 0 };
  }
  if (requested <= balance) {
    const remaining = round2(balance - requested);
    return {
      outcome: remaining === 0 ? 'applied' : 'partial',
      applied: requested,
      remaining,
      overage: 0,
    };
  }
  if (input.allow_partial && balance > 0) {
    return {
      outcome: 'partial',
      applied: balance,
      remaining: 0,
      overage: round2(requested - balance),
    };
  }
  return {
    outcome: 'rejected',
    applied: 0,
    remaining: balance,
    overage: round2(requested - balance),
  };
}

export interface ProgramStatsInput {
  status: string;
  balance: number;
  denomination: number;
  currency: string;
}

export interface ProgramStats {
  total: number;
  issued: number;
  active: number;
  redeemed: number;
  expired: number;
  void: number;
  frozen: number;
  outstanding_balance: number;
  issued_value: number;
  redeemed_value: number;
  by_currency: Record<string, number>;
}

/** Portfolio statistics over a programme's cards; value is in minor units. */
export function programStats(cards: ProgramStatsInput[]): ProgramStats {
  const rows = cards || [];
  const stats: ProgramStats = {
    total: rows.length,
    issued: 0,
    active: 0,
    redeemed: 0,
    expired: 0,
    void: 0,
    frozen: 0,
    outstanding_balance: 0,
    issued_value: 0,
    redeemed_value: 0,
    by_currency: {},
  };
  for (const card of rows) {
    if (card.status in stats) {
      (stats as any)[card.status] += 1;
    }
    const currency = String(card.currency || 'USD').toUpperCase();
    const balance = Math.max(0, round2(Number(card.balance) || 0));
    const denomination = Math.max(0, round2(Number(card.denomination) || 0));
    if (['issued', 'active', 'frozen'].includes(card.status)) {
      stats.outstanding_balance = round2(stats.outstanding_balance + balance);
    }
    stats.issued_value = round2(stats.issued_value + denomination);
    stats.redeemed_value = round2(
      stats.redeemed_value + Math.max(0, denomination - balance),
    );
    stats.by_currency[currency] = round2(
      (stats.by_currency[currency] || 0) + balance,
    );
  }
  return stats;
}

/** Server-side card number: stable, sortable and unique per sequence. */
export function cardNumber(
  prefix: string,
  sequence: number,
  date: Date | string,
): string {
  const stamp = new Date(date).toISOString().slice(0, 10).replace(/-/g, '');
  return `${String(prefix || 'GC').toUpperCase()}-${stamp}-${String(
    Math.max(0, Math.trunc(sequence)),
  ).padStart(6, '0')}`;
}

/** Group a flat card list into a denomination → count/value breakdown. */
export function denominationBreakdown(cards: ProgramStatsInput[]) {
  const map = new Map<string, { denomination: number; count: number; value: number }>();
  for (const card of cards || []) {
    const key = `${String(card.currency || 'USD').toUpperCase()}:${round2(
      Number(card.denomination) || 0,
    )}`;
    const entry = map.get(key) || {
      denomination: round2(Number(card.denomination) || 0),
      count: 0,
      value: 0,
    };
    entry.count += 1;
    entry.value = round2(entry.value + Math.max(0, Number(card.denomination) || 0));
    map.set(key, entry);
  }
  return Array.from(map.values()).sort(
    (a, b) => b.denomination - a.denomination || b.count - a.count,
  );
}

/** Bulk issuance feasibility: how many cards of a denomination fit a budget. */
export function issuanceFeasibility(
  budget: number,
  denomination: number,
  requested: number,
) {
  const cap = Math.max(0, round2(Number(budget) || 0));
  const unit = Math.max(0, round2(Number(denomination) || 0));
  const count = Math.max(0, Math.trunc(Number(requested) || 0));
  const affordable = unit > 0 ? Math.floor(cap / unit) : 0;
  const accepted = Math.min(affordable, count);
  return {
    affordable,
    accepted,
    rejected: Math.max(0, count - accepted),
    required_budget: round2(unit * count),
    feasible: count > 0 && count <= affordable,
  };
}