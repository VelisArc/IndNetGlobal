/**
 * Consignment Inventory mathematical core.
 *
 * Pure, dependency-free functions for consignment stock valuation,
 * consumption-based settlement, reorder-trigger computation and ageing.
 * Deterministic and side-effect free.
 */

export type ConsignmentAgreementStatus =
  | 'draft'
  | 'active'
  | 'suspended'
  | 'expired'
  | 'terminated';
export type ConsignmentStockStatus =
  | 'on_hand'
  | 'consumed'
  | 'returned'
  | 'damaged';
export type ConsignmentSettlementStatus =
  | 'draft'
  | 'submitted'
  | 'approved'
  | 'paid'
  | 'voided';

export interface ConsignmentValuation {
  totalQuantity: number;
  totalValue: number;
  averageUnitCost: number | null;
  byLocation: Array<{ location: string; quantity: number; value: number }>;
}

export interface ConsignmentSettlementCalculation {
  periodStart: string;
  periodEnd: string;
  consumedQuantity: number;
  unitPrice: number;
  grossAmount: number;
  taxAmount: number;
  netAmount: number;
  lineCount: number;
}

export interface ConsignmentReorderSignal {
  sku: string;
  location: string;
  currentQuantity: number;
  minQuantity: number;
  reorderQuantity: number;
  urgency: 'low' | 'medium' | 'high' | 'critical';
}

/**
 * Round currency to 2 decimal places.
 */
export function roundCurrency(value: number): number {
  return Math.round(value * 100) / 100;
}

/**
 * Round quantity to 3 decimal places.
 */
export function roundQty(value: number): number {
  return Math.round(value * 1000) / 1000;
}

/**
 * Compute consignment stock valuation across stock rows.
 */
export function computeValuation(
  rows: Array<{
    location: string;
    quantity: number;
    unit_cost: number;
    status: ConsignmentStockStatus;
  }>,
): ConsignmentValuation {
  const onHand = rows.filter((r) => r.status === 'on_hand');
  const totalQuantity = onHand.reduce((sum, r) => sum + r.quantity, 0);
  const totalValue = roundCurrency(
    onHand.reduce((sum, r) => sum + r.quantity * r.unit_cost, 0),
  );
  const averageUnitCost = totalQuantity > 0 ? roundCurrency(totalValue / totalQuantity) : null;

  const byLocationMap = new Map<string, { quantity: number; value: number }>();
  for (const r of onHand) {
    const cur = byLocationMap.get(r.location) || { quantity: 0, value: 0 };
    cur.quantity += r.quantity;
    cur.value += r.quantity * r.unit_cost;
    byLocationMap.set(r.location, cur);
  }
  const byLocation = Array.from(byLocationMap.entries()).map(([location, v]) => ({
    location,
    quantity: v.quantity,
    value: roundCurrency(v.value),
  }));

  return { totalQuantity, totalValue, averageUnitCost, byLocation };
}

/**
 * Calculate a settlement for consumed consignment stock over a billing period.
 */
export function computeSettlement(
  periodStart: string,
  periodEnd: string,
  consumption: Array<{
    sku: string;
    quantity: number;
    unit_price: number;
    tax_rate?: number;
  }>,
  taxRateDefault: number,
): ConsignmentSettlementCalculation {
  const start = new Date(periodStart).getTime();
  const end = new Date(periodEnd).getTime();
  if (!Number.isFinite(start) || !Number.isFinite(end) || end < start) {
    throw new Error('Invalid settlement period: end must be on or after start');
  }

  let consumedQuantity = 0;
  let grossAmount = 0;
  let taxAmount = 0;
  let lineCount = 0;

  for (const line of consumption) {
    const qty = line.quantity;
    const price = line.unit_price;
    const taxRate = line.tax_rate ?? taxRateDefault;
    const lineGross = qty * price;
    const lineTax = roundCurrency(lineGross * (taxRate / 100));
    consumedQuantity += qty;
    grossAmount += lineGross;
    taxAmount += lineTax;
    lineCount += 1;
  }

  return {
    periodStart,
    periodEnd,
    consumedQuantity,
    unitPrice: consumption.length ? roundCurrency(grossAmount / consumedQuantity) : 0,
    grossAmount: roundCurrency(grossAmount),
    taxAmount: roundCurrency(taxAmount),
    netAmount: roundCurrency(grossAmount + taxAmount),
    lineCount,
  };
}

/**
 * Compute reorder signals for consignment stock below minimum levels.
 */
export function computeReorderSignals(
  stock: Array<{
    sku: string;
    location: string;
    quantity: number;
    min_quantity: number;
    reorder_quantity: number;
  }>,
): ConsignmentReorderSignal[] {
  const signals: ConsignmentReorderSignal[] = [];

  for (const s of stock) {
    const urgency = s.quantity <= 0 ? 'critical' : s.quantity <= s.min_quantity * 0.5 ? 'high' : s.quantity <= s.min_quantity ? 'medium' : 'low';
    if (urgency !== 'low') {
      signals.push({
        sku: s.sku,
        location: s.location,
        currentQuantity: s.quantity,
        minQuantity: s.min_quantity,
        reorderQuantity: s.reorder_quantity,
        urgency,
      });
    }
  }

  signals.sort((a, b) => {
    const order: Record<string, number> = { critical: 0, high: 1, medium: 2, low: 3 };
    return (order[a.urgency] ?? 99) - (order[b.urgency] ?? 99);
  });

  return signals;
}

/**
 * Compute ageing buckets for consignment stock (days since receipt).
 */
export function computeAgeing(
  stock: Array<{
    sku: string;
    location: string;
    quantity: number;
    received_at: string | Date;
  }>,
  asOf?: string | Date,
): Array<{
  sku: string;
  location: string;
  quantity: number;
  daysSinceReceipt: number;
  bucket: '0-30' | '31-60' | '61-90' | '91+';
}> {
  const reference = asOf ? new Date(asOf).getTime() : Date.now();
  const result: Array<{
    sku: string;
    location: string;
    quantity: number;
    daysSinceReceipt: number;
    bucket: '0-30' | '31-60' | '61-90' | '91+';
  }> = [];

  for (const s of stock) {
    const received = new Date(s.received_at).getTime();
    if (!Number.isFinite(received)) continue;
    const days = Math.max(0, Math.floor((reference - received) / (1000 * 60 * 60 * 24)));
    let bucket: '0-30' | '31-60' | '61-90' | '91+';
    if (days <= 30) bucket = '0-30';
    else if (days <= 60) bucket = '31-60';
    else if (days <= 90) bucket = '61-90';
    else bucket = '91+';
    result.push({ sku: s.sku, location: s.location, quantity: s.quantity, daysSinceReceipt: days, bucket });
  }

  result.sort((a, b) => b.daysSinceReceipt - a.daysSinceReceipt);
  return result;
}
