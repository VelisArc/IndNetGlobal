/**
 * Pure arithmetic for vendor-managed inventory. No Nest or TypeORM imports so
 * the replenishment and settlement rules can be tested exhaustively.
 */

export function round2(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

export function round4(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.round((value + Number.EPSILON) * 10000) / 10000;
}

export interface DatedQuantity {
  quantity: number;
  consumed_on: string | Date;
}

/** Recent consumption velocity per calendar day, capped at a sample window. */
export function consumptionVelocity(
  events: DatedQuantity[],
  windowDays = 30,
  asOf: Date = new Date(),
): { per_day: number; sample_count: number; window_days: number } {
  if (windowDays <= 0) {
    throw new Error('windowDays must be positive');
  }
  const cutoff = asOf.getTime() - windowDays * 86400000;
  const samples = events.filter((event) => {
    const time = new Date(event.consumed_on).getTime();
    return (
      Number.isFinite(time) &&
      time >= cutoff &&
      time <= asOf.getTime() + 86400000 &&
      Number(event.quantity) > 0
    );
  });
  const total = samples.reduce((sum, event) => sum + Number(event.quantity), 0);
  return {
    per_day: round4(total / windowDays),
    sample_count: samples.length,
    window_days: windowDays,
  };
}

export interface ReplenishmentInput {
  on_hand_qty: number;
  reserved_qty: number;
  min_qty: number;
  max_qty: number;
  lead_time_days: number;
  velocity_per_day: number;
  safety_days?: number;
}

export type ReplenishmentReason = 'below_min' | 'projected_shortage' | 'none';

export interface ReplenishmentResult {
  available_qty: number;
  target_qty: number;
  suggested_qty: number;
  days_of_cover: number | null;
  lead_time_demand: number;
  safety_stock: number;
  reason: ReplenishmentReason;
}

/**
 * Min/max replenishment with a lead-time demand guard.
 *
 * A pool below its minimum is restored to the contractual maximum. A pool
 * above the minimum but unable to cover lead time plus safety days receives a
 * smaller top-up. Zero velocity never manufactures a signal from nothing.
 */
export function replenishmentSuggestion(
  input: ReplenishmentInput,
): ReplenishmentResult {
  const onHand = Math.max(0, Number(input.on_hand_qty) || 0);
  const reserved = Math.max(0, Number(input.reserved_qty) || 0);
  const available = round4(Math.max(0, onHand - reserved));
  const minQty = Math.max(0, Number(input.min_qty) || 0);
  const maxQty = Math.max(minQty, Number(input.max_qty) || 0);
  const leadTime = Math.max(0, Number(input.lead_time_days) || 0);
  const velocity = Math.max(0, Number(input.velocity_per_day) || 0);
  const safetyDays = Math.max(0, Number(input.safety_days) || 0);
  const leadTimeDemand = round4(velocity * leadTime);
  const safetyStock = round4(velocity * safetyDays);
  const daysOfCover = velocity > 0 ? round2(available / velocity) : null;

  let suggested = 0;
  let reason: ReplenishmentReason = 'none';
  if (reserved > onHand || available < minQty) {
    suggested = round4(maxQty - available);
    reason = 'below_min';
  } else if (velocity > 0 && available < leadTimeDemand + safetyStock) {
    suggested = round4(maxQty + safetyStock - available);
    reason = 'projected_shortage';
  }
  return {
    available_qty: available,
    target_qty: round4(maxQty),
    suggested_qty: Math.max(0, suggested),
    days_of_cover: daysOfCover,
    lead_time_demand: leadTimeDemand,
    safety_stock: safetyStock,
    reason,
  };
}

export type StockHealthBand = 'critical' | 'low' | 'healthy' | 'overstock';

/** Human-readable position band derived from the same min/max contract. */
export function stockHealthBand(
  availableQty: number,
  minQty: number,
  maxQty: number,
  daysOfCover: number | null,
): StockHealthBand {
  const available = Math.max(0, Number(availableQty) || 0);
  const min = Math.max(0, Number(minQty) || 0);
  const max = Math.max(min, Number(maxQty) || 0);
  if (available < min || (daysOfCover !== null && daysOfCover < 3)) return 'critical';
  if (daysOfCover !== null && daysOfCover < 7) return 'low';
  if (available > max) return 'overstock';
  return 'healthy';
}

export interface SettlementLineInput extends DatedQuantity {
  unit_cost: number;
  id?: string;
}

export interface SettlementTotals {
  consumed_qty: number;
  gross_amount: number;
  tax_amount: number;
  total_amount: number;
  line_count: number;
  excluded_count: number;
}

/**
 * Aggregate only consumption inside a closed [start, end] date window and
 * already-unsettled events. Money is rounded per line before summation.
 */
export function settlementTotals(
  events: SettlementLineInput[],
  periodStart: string,
  periodEnd: string,
  taxRatePct: number,
): SettlementTotals {
  const start = new Date(`${periodStart}T00:00:00Z`).getTime();
  const end = new Date(`${periodEnd}T23:59:59.999Z`).getTime();
  if (!Number.isFinite(start) || !Number.isFinite(end) || end < start) {
    throw new Error('periodEnd must not precede periodStart');
  }
  const rate = Math.max(0, Number(taxRatePct) || 0);
  let consumedQty = 0;
  let gross = 0;
  let excluded = 0;
  let count = 0;
  for (const event of events) {
    const time = new Date(event.consumed_on).getTime();
    const qty = Number(event.quantity) || 0;
    if (!Number.isFinite(time) || time < start || time > end || qty <= 0) {
      excluded += 1;
      continue;
    }
    const cost = Math.max(0, Number(event.unit_cost) || 0);
    consumedQty = round4(consumedQty + qty);
    gross = round2(gross + round2(qty * cost));
    count += 1;
  }
  const tax = round2((gross * rate) / 100);
  return {
    consumed_qty: consumedQty,
    gross_amount: gross,
    tax_amount: tax,
    total_amount: round2(gross + tax),
    line_count: count,
    excluded_count: excluded,
  };
}

export type AgingBucket = '0_30' | '31_60' | '61_90' | '90_plus';

export function agingBucket(consumedOn: string | Date, asOf: Date = new Date()): AgingBucket {
  const time = new Date(consumedOn).getTime();
  const days = Math.floor((asOf.getTime() - time) / 86400000);
  if (!Number.isFinite(days) || days <= 30) return '0_30';
  if (days <= 60) return '31_60';
  if (days <= 90) return '61_90';
  return '90_plus';
}

export function agingSummary(
  events: SettlementLineInput[],
  asOf: Date = new Date(),
): Record<AgingBucket, { quantity: number; value: number; count: number }> {
  const result: Record<AgingBucket, { quantity: number; value: number; count: number }> = {
    '0_30': { quantity: 0, value: 0, count: 0 },
    '31_60': { quantity: 0, value: 0, count: 0 },
    '61_90': { quantity: 0, value: 0, count: 0 },
    '90_plus': { quantity: 0, value: 0, count: 0 },
  };
  for (const event of events) {
    const bucket = result[agingBucket(event.consumed_on, asOf)];
    bucket.quantity = round4(bucket.quantity + (Number(event.quantity) || 0));
    bucket.value = round2(bucket.value + round2((Number(event.quantity) || 0) * (Number(event.unit_cost) || 0)));
    bucket.count += 1;
  }
  return result;
}
