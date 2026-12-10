/** Nonnegative decimal currency amount in the precision of numeric(15,2). */
export function invoiceCents(value: unknown): bigint | undefined {
  if (typeof value === 'number') {
    if (!Number.isFinite(value) || value < 0 || value >= 10 ** 13) return;
    const cents = Math.round(value * 100);
    const tolerance = Number.EPSILON * Math.max(1, value);
    if (Math.abs(cents / 100 - value) > tolerance) return;
    return BigInt(cents);
  }
  if (typeof value !== 'string') return;
  const match = /^(\d{1,13})(?:\.(\d{1,2}))?$/.exec(value);
  if (match) return BigInt(match[1]) * 100n + BigInt((match[2] ?? '').padEnd(2, '0'));
}

export interface PurchaseInvoiceLine {
  order_item_id: string;
  quantity: number;
  unit_price: number;
}

export function purchaseInvoiceLine(value: unknown): PurchaseInvoiceLine | undefined {
  if (typeof value !== 'object' || value === null) return;
  const line = value as Record<string, unknown>;
  if (typeof line.order_item_id !== 'string') return;
  if (typeof line.quantity !== 'number' && typeof line.quantity !== 'string') return;
  if (!/^[1-9]\d{0,9}$/.test(String(line.quantity))) return;
  const quantity = Number(line.quantity);
  const unitPrice = invoiceCents(line.unit_price);
  if (quantity > 2_147_483_647 || unitPrice === undefined) return;
  return { order_item_id: line.order_item_id, quantity, unit_price: Number(unitPrice) / 100 };
}
