/**
 * Pure marketplace settlement arithmetic. Deterministic and free of Nest or
 * database concerns so commission, adjustment and payout reconciliation can be
 * tested exhaustively. Every derived amount is rounded half-up to two decimals.
 */

export type SettlementStatus = 'draft' | 'approved' | 'paid' | 'voided';
export type AdjustmentType = 'refund' | 'chargeback' | 'bonus' | 'penalty' | 'correction';
export type PayoutStatus = 'scheduled' | 'processing' | 'paid' | 'failed';

export function round2(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

export function num(value: unknown, fallback = 0): number {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
}

/** Commission for a line: gross multiplied by the rate, rounded once. */
export function computeCommission(gross: number, ratePct: number): number {
  const base = Math.max(0, num(gross));
  const rate = Math.max(0, Math.min(100, num(ratePct)));
  return round2(base * (rate / 100));
}

export interface SettlementLineInput {
  order_ref: string;
  gross_amount: number;
  commission_rate_pct: number;
}

export interface SettlementLineResult {
  order_ref: string;
  gross_amount: number;
  commission_rate_pct: number;
  commission_amount: number;
  net_amount: number;
}

/** Compute per-line commission and net, keeping line totals reconcilable. */
export function computeLine(input: SettlementLineInput): SettlementLineResult {
  const gross = round2(Math.max(0, num(input.gross_amount)));
  const commission = computeCommission(gross, input.commission_rate_pct);
  return {
    order_ref: String(input.order_ref || ''),
    gross_amount: gross,
    commission_rate_pct: Math.max(0, Math.min(100, num(input.commission_rate_pct))),
    commission_amount: commission,
    net_amount: round2(gross - commission),
  };
}

export interface AdjustmentInput {
  type: AdjustmentType;
  amount: number;
}

/**
 * Signed adjustment total. Refunds and chargebacks reduce the seller payable;
 * bonuses increase it; penalties reduce it; corrections carry their own sign.
 */
export function adjustmentTotal(adjustments: AdjustmentInput[]): number {
  return round2(
    (adjustments || []).reduce((sum, item) => {
      const amount = num(item.amount);
      switch (item.type) {
        case 'bonus':
          return sum + Math.abs(amount);
        case 'refund':
        case 'chargeback':
        case 'penalty':
          return sum - Math.abs(amount);
        case 'correction':
          return sum + amount;
        default:
          return sum;
      }
    }, 0),
  );
}

export interface SettlementSummary {
  lines: number;
  gross: number;
  commission: number;
  adjustments: number;
  net: number;
}

/** Aggregate lines and adjustments into the seller payable. */
export function summarize(
  lines: SettlementLineResult[],
  adjustments: AdjustmentInput[] = [],
): SettlementSummary {
  const rows = lines || [];
  const gross = round2(rows.reduce((sum, line) => sum + line.gross_amount, 0));
  const commission = round2(rows.reduce((sum, line) => sum + line.commission_amount, 0));
  const adj = adjustmentTotal(adjustments);
  return {
    lines: rows.length,
    gross,
    commission,
    adjustments: adj,
    net: round2(gross - commission + adj),
  };
}

export interface ReconciliationInput {
  expected_gross: number;
  line_gross: number;
  expected_commission: number;
  line_commission: number;
}

export interface ReconciliationResult {
  balanced: boolean;
  gross_delta: number;
  commission_delta: number;
}

/**
 * Confirm that document-level control totals equal the sum of their lines
 * within a one-cent tolerance. Used before a settlement can be approved.
 */
export function reconcile(input: ReconciliationInput, toleranceCents = 1): ReconciliationResult {
  const tolerance = Math.max(0, num(toleranceCents)) / 100;
  const grossDelta = round2(num(input.expected_gross) - num(input.line_gross));
  const commissionDelta = round2(num(input.expected_commission) - num(input.line_commission));
  return {
    balanced: Math.abs(grossDelta) <= tolerance && Math.abs(commissionDelta) <= tolerance,
    gross_delta: grossDelta,
    commission_delta: commissionDelta,
  };
}

export interface PayoutBatchTotal {
  count: number;
  amount: number;
}

/** Total a payout batch and count its instructions. */
export function payoutBatchTotal(amounts: number[]): PayoutBatchTotal {
  const rows = amounts || [];
  return {
    count: rows.length,
    amount: round2(rows.reduce((sum, value) => sum + Math.max(0, num(value)), 0)),
  };
}

/**
 * Net payable floored at zero: a negative net (seller owes the marketplace)
 * is carried as zero payable and flagged by the caller rather than paid out.
 */
export function payable(net: number): number {
  return round2(Math.max(0, num(net)));
}