/**
 * Pure intercompany arithmetic. No Nest, TypeORM or clock imports so transfer
 * pricing, elimination, profitability and settlement rules are deterministic
 * and exhaustively testable.
 */

import type { IcPricingMethod } from './entities';

export function round2(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

export interface PriceInput {
  quantity: number;
  /** Standard cost per unit. */
  unit_cost: number;
  /** Market price per unit, used by market-based and resale-minus methods. */
  unit_market?: number;
  method: IcPricingMethod;
  markup_pct?: number;
  /** Percentage taken off the resale price for the resale-minus method. */
  resale_margin_pct?: number;
  tax_pct?: number;
  floor_price?: number;
}

export interface PriceResult {
  unit_price: number;
  line_cost: number;
  line_price: number;
  tax_amount: number;
  line_total: number;
  margin_amount: number;
  margin_pct: number;
  /** True when the computed price sits below the configured floor. */
  below_floor: boolean;
}

/**
 * Compute one intercompany transfer price. Floor enforcement is reported, not
 * silently ignored: a quote below the floor is refused by the caller.
 */
export function computeTransferPrice(input: PriceInput): PriceResult {
  const quantity = Math.max(0, Number(input.quantity) || 0);
  const unitCost = Math.max(0, Number(input.unit_cost) || 0);
  const unitMarket = Math.max(0, Number(input.unit_market) || 0);
  const markup = Math.max(0, Number(input.markup_pct) || 0);
  const resaleMargin = Math.max(0, Number(input.resale_margin_pct) || 0);
  const taxPct = Math.max(0, Number(input.tax_pct) || 0);

  let unitPrice = 0;
  switch (input.method) {
    case 'cost_plus':
      unitPrice = unitCost * (1 + markup / 100);
      break;
    case 'market_based':
      unitPrice = unitMarket;
      break;
    case 'negotiated':
      unitPrice = unitCost + unitMarket;
      break;
    case 'resale_minus':
      unitPrice = unitMarket * (1 - resaleMargin / 100);
      break;
    default:
      unitPrice = unitCost;
  }
  unitPrice = round2(unitPrice);

  const lineCost = round2(unitCost * quantity);
  const linePrice = round2(unitPrice * quantity);
  const taxAmount = round2(linePrice * taxPct / 100);
  const lineTotal = round2(linePrice + taxAmount);
  const marginAmount = round2(linePrice - lineCost);

  const floor = Math.max(0, Number(input.floor_price) || 0);
  return {
    unit_price: unitPrice,
    line_cost: lineCost,
    line_price: linePrice,
    tax_amount: taxAmount,
    line_total: lineTotal,
    margin_amount: marginAmount,
    margin_pct:
      linePrice > 0
        ? Math.round((marginAmount / linePrice) * 10000) / 100
        : 0,
    below_floor: floor > 0 && unitPrice < floor,
  };
}

export interface EliminationInput {
  /** Intercompany margin embedded in the sold goods. */
  margin_amount: number;
  /** Share of the goods still held in inventory at period end, 0-100. */
  unrealised_pct: number;
}

/**
 * Profit still unrealised in inventory must be reversed on consolidation.
 * Only the unsold share of the margin is eliminated.
 */
export function profitElimination(input: EliminationInput): number {
  const margin = Math.max(0, Number(input.margin_amount) || 0);
  const pct = Math.min(100, Math.max(0, Number(input.unrealised_pct) || 0));
  return round2((margin * pct) / 100);
}

/**
 * Generic elimination amount: the elimination type decides whether a base
 * balance or an embedded margin is reversed, but the share always applies to
 * the supplied base.
 */
export function eliminationAmount(base: number, unrealisedPct: number): number {
  const amount = Math.max(0, Number(base) || 0);
  const pct = Math.min(100, Math.max(0, Number(unrealisedPct) || 0));
  return round2((amount * pct) / 100);
}

export interface SettlementTotals {
  transaction_count: number;
  transfer_total: number;
  cost_total: number;
  margin_total: number;
  tax_total: number;
  total_amount: number;
}

export interface SettlementLine {
  transfer_price: number;
  cost_amount: number;
  tax_amount: number;
  total_amount: number;
  status: string;
}

/** Aggregate confirmed transactions into settlement totals. */
export function settlementTotals(lines: SettlementLine[]): SettlementTotals {
  const totals: SettlementTotals = {
    transaction_count: 0,
    transfer_total: 0,
    cost_total: 0,
    margin_total: 0,
    tax_total: 0,
    total_amount: 0,
  };
  for (const line of lines) {
    totals.transaction_count += 1;
    totals.transfer_total += Number(line.transfer_price) || 0;
    totals.cost_total += Number(line.cost_amount) || 0;
    totals.margin_total += (Number(line.transfer_price) || 0) - (Number(line.cost_amount) || 0);
    totals.tax_total += Number(line.tax_amount) || 0;
    totals.total_amount += Number(line.total_amount) || 0;
  }
  return {
    transaction_count: totals.transaction_count,
    transfer_total: round2(totals.transfer_total),
    cost_total: round2(totals.cost_total),
    margin_total: round2(totals.margin_total),
    tax_total: round2(totals.tax_total),
    total_amount: round2(totals.total_amount),
  };
}

export interface MatchInput {
  seller_transaction_number: string;
  buyer_reference: string;
  transfer_total: number;
  buyer_total: number;
  tolerance: number;
}

export interface MatchResult {
  matched: boolean;
  reason:
    | 'matched'
    | 'reference_mismatch'
    | 'amount_mismatch'
    | 'unmatched_reference';
  variance: number;
}

/**
 * Match a seller's mirrored transaction to the buyer's bookkeeping reference.
 * A missing buyer reference is reported as unmatched rather than assumed.
 */
export function matchIntercompany(input: MatchInput): MatchResult {
  const seller = String(input.seller_transaction_number || '').trim();
  const buyer = String(input.buyer_reference || '').trim();
  if (!buyer) {
    return { matched: false, reason: 'unmatched_reference', variance: 0 };
  }
  if (seller !== buyer) {
    return { matched: false, reason: 'reference_mismatch', variance: 0 };
  }
  const variance = round2(
    (Number(input.transfer_total) || 0) - (Number(input.buyer_total) || 0),
  );
  const tolerance = Math.max(0, Number(input.tolerance) || 0);
  if (Math.abs(variance) > tolerance) {
    return { matched: false, reason: 'amount_mismatch', variance };
  }
  return { matched: true, reason: 'matched', variance };
}

export interface IeSummary {
  agreements: number;
  active_agreements: number;
  transactions: number;
  confirmed_transactions: number;
  transfer_total: number;
  margin_total: number;
  margin_pct: number;
  unsettled_margin: number;
}

/** Roll-up used by the workspace overview and the CSV export. */
export function intercompanySummary(input: {
  agreements: Array<{ status: string }>;
  transactions: Array<{
    status: string;
    transfer_price: number;
    cost_amount: number;
    settlement_id: string | null;
  }>;
}): IeSummary {
  let transfer = 0;
  let margin = 0;
  let unsettledMargin = 0;
  let confirmed = 0;
  for (const txn of input.transactions) {
    transfer += Number(txn.transfer_price) || 0;
    margin += (Number(txn.transfer_price) || 0) - (Number(txn.cost_amount) || 0);
    const confirmedSide =
      txn.status === 'confirmed' || txn.status === 'settled';
    if (confirmedSide) confirmed += 1;
    // Only confirmed-but-unsettled margin is outstanding: drafts and
    // cancellations have not entered the settlement pipeline.
    if (confirmedSide && !txn.settlement_id) {
      unsettledMargin +=
        (Number(txn.transfer_price) || 0) - (Number(txn.cost_amount) || 0);
    }
  }
  return {
    agreements: input.agreements.length,
    active_agreements: input.agreements.filter((a) => a.status === 'active')
      .length,
    transactions: input.transactions.length,
    confirmed_transactions: confirmed,
    transfer_total: round2(transfer),
    margin_total: round2(margin),
    margin_pct: transfer > 0 ? Math.round((margin / transfer) * 10000) / 100 : 0,
    unsettled_margin: round2(unsettledMargin),
  };
}

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

export function isValidPeriod(period: string): boolean {
  return /^\d{4}-(0[1-9]|1[0-2])$/.test(String(period || '').trim());
}

export function periodWindow(period: string): {
  start: string;
  end: string;
} {
  const [year, month] = String(period || '')
    .trim()
    .split('-')
    .map((part) => Number(part));
  const start = new Date(Date.UTC(year, (month || 1) - 1, 1));
  const end = new Date(Date.UTC(year, month || 1, 1));
  return {
    start: start.toISOString().slice(0, 10),
    end: new Date(end.getTime() - 86_400_000).toISOString().slice(0, 10),
  };
}

export function isWithinAgreement(
  effectiveFrom: string | null,
  effectiveTo: string | null,
  asOf: string,
): boolean {
  if (!DATE_RE.test(asOf)) return false;
  if (effectiveFrom && effectiveFrom > asOf) return false;
  if (effectiveTo && effectiveTo < asOf) return false;
  return true;
}