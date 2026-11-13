/** Fixed-point stock arithmetic. Inventory numeric(12,4) fits safely in integers. */
export const MAX_STOCK_QUANTITY = 99999999.9999;
export function stockUnits(value: number | string): number {
  return Math.round(Number(value) * 10000);
}
export function stockQuantity(units: number): number {
  return units / 10000;
}
