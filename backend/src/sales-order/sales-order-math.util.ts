/**
 * Pure order-to-cash maths: line/order totals, status transitions, numbering,
 * payment terms and AR aging. Side-effect free for unit testing.
 */
import type { SalesOrderStatus } from './entities/sales-order.entity';

export const SO_TRANSITIONS: Record<SalesOrderStatus, SalesOrderStatus[]> = {
  draft: ['confirmed', 'cancelled'],
  confirmed: ['on_hold', 'partially_shipped', 'shipped', 'cancelled'],
  on_hold: ['confirmed', 'cancelled'],
  partially_shipped: ['shipped', 'on_hold', 'cancelled'],
  shipped: ['delivered', 'invoiced', 'cancelled'],
  delivered: ['invoiced', 'closed'],
  invoiced: ['closed', 'delivered'],
  closed: [],
  cancelled: [],
};

export function canSoTransition(from: string, to: string): boolean {
  const allowed = SO_TRANSITIONS[from as SalesOrderStatus];
  return Array.isArray(allowed) && allowed.includes(to as SalesOrderStatus);
}

export function round2(value: number): number {
  return Number((Math.round((Number(value) + Number.EPSILON) * 100) / 100).toFixed(2));
}

export interface LineTotalsInput {
  quantity: number;
  unit_price: number;
  discount_percent?: number;
  tax_percent?: number;
}

/** Gross amount before discount/tax. */
export function lineGross(input: LineTotalsInput): number {
  return round2((Number(input.quantity) || 0) * (Number(input.unit_price) || 0));
}

/** Discount amount for a line. */
export function lineDiscount(input: LineTotalsInput): number {
  return round2(lineGross(input) * ((Number(input.discount_percent) || 0) / 100));
}

/** Tax amount applied on the discounted base. */
export function lineTax(input: LineTotalsInput): number {
  const base = lineGross(input) - lineDiscount(input);
  return round2(base * ((Number(input.tax_percent) || 0) / 100));
}

/** Final line total: gross - discount + tax. */
export function computeLineTotal(input: LineTotalsInput): number {
  return round2(lineGross(input) - lineDiscount(input) + lineTax(input));
}

export interface OrderTotals {
  subtotal: number;
  discount_amount: number;
  tax_amount: number;
  shipping_amount: number;
  total_amount: number;
}

export function computeOrderTotals(
  lines: LineTotalsInput[],
  shippingAmount = 0,
): OrderTotals {
  const subtotal = round2(lines.reduce((s, l) => s + lineGross(l), 0));
  const discount = round2(lines.reduce((s, l) => s + lineDiscount(l), 0));
  const tax = round2(lines.reduce((s, l) => s + lineTax(l), 0));
  const shipping = round2(Number(shippingAmount) || 0);
  return {
    subtotal,
    discount_amount: discount,
    tax_amount: tax,
    shipping_amount: shipping,
    total_amount: round2(subtotal - discount + tax + shipping),
  };
}

/** SO-YYYYMMDD-00007 style number. */
export function buildSoNumber(date: Date, sequence: number): string {
  const ymd = date.toISOString().slice(0, 10).replace(/-/g, '');
  return `SO-${ymd}-${String(sequence).padStart(5, '0')}`;
}

export function buildRmaNumber(date: Date, sequence: number): string {
  const ymd = date.toISOString().slice(0, 10).replace(/-/g, '');
  return `RMA-${ymd}-${String(sequence).padStart(5, '0')}`;
}

export function parseSequence(number: string, prefix: string): number | null {
  const re = new RegExp(`^${prefix}-\\d{8}-(\\d{5})$`);
  const match = re.exec(number || '');
  return match ? Number(match[1]) : null;
}

/** Parse payment terms like "net_45", "NET 30", "cod" into days. */
export function paymentTermsDays(terms: string | null | undefined): number {
  if (!terms) return 30;
  const t = String(terms).toLowerCase().replace(/[\s-]+/g, '_');
  if (t === 'cod' || t === 'prepaid' || t === 'advance' || t === 'immediate') return 0;
  const match = /net[_ ]?(\d+)/.exec(t);
  if (match) {
    const days = Number(match[1]);
    return Number.isFinite(days) ? Math.min(Math.max(days, 0), 365) : 30;
  }
  const numeric = Number(t);
  if (Number.isFinite(numeric) && numeric >= 0) return Math.min(numeric, 365);
  return 30;
}

/** Due date from a base date plus payment terms. */
export function computeDueDate(base: Date, terms: string | null | undefined): Date {
  const days = paymentTermsDays(terms);
  return new Date(base.getTime() + days * 86_400_000);
}

export type ArBucket = 'current' | '1_30' | '31_60' | '61_90' | '90_plus';

export const AR_BUCKETS: ArBucket[] = ['current', '1_30', '31_60', '61_90', '90_plus'];

/** Bucket an open receivable by days overdue relative to now. */
export function arBucket(dueDate: Date | string | null | undefined, now: Date = new Date()): ArBucket {
  if (!dueDate) return 'current';
  const due = new Date(dueDate).getTime();
  if (Number.isNaN(due)) return 'current';
  const daysOverdue = Math.floor((now.getTime() - due) / 86_400_000);
  if (daysOverdue <= 0) return 'current';
  if (daysOverdue <= 30) return '1_30';
  if (daysOverdue <= 60) return '31_60';
  if (daysOverdue <= 90) return '61_90';
  return '90_plus';
}

/** Fill rate: shipped quantity / ordered quantity (percent). */
export function fillRate(
  lines: Array<{ quantity: number; quantity_shipped: number }>,
): number {
  const ordered = lines.reduce((s, l) => s + (Number(l.quantity) || 0), 0);
  if (ordered <= 0) return 0;
  const shipped = lines.reduce((s, l) => s + (Number(l.quantity_shipped) || 0), 0);
  return round2(Math.min(100, (shipped / ordered) * 100));
}

/** Returnable quantity for a line: shipped - already returned. */
export function returnableQuantity(line: {
  quantity_shipped: number;
  quantity_returned: number;
}): number {
  return Math.max(0, (Number(line.quantity_shipped) || 0) - (Number(line.quantity_returned) || 0));
}
