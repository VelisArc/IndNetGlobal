import { BadRequestException } from '@nestjs/common';
import { createHash } from 'node:crypto';

export interface CatalogPriceTier {
  min_quantity: number;
  max_quantity: number;
  unit_price: number;
  is_active: boolean;
  sort_order: number;
}

export function normalizePriceTiers(input: unknown): CatalogPriceTier[] {
  if (!Array.isArray(input) || input.length > 100)
    throw new BadRequestException('Provide at most 100 price tiers');
  const tiers = input.map((row, index) => {
    if (!row || typeof row !== 'object' || Array.isArray(row)) throw new BadRequestException('Invalid price tier');
    const min = Number(row.min_quantity), max = Number(row.max_quantity || 0);
    const price = Number(row.unit_price);
    if (!Number.isSafeInteger(min) || min < 1 || min > 100000 ||
      !Number.isSafeInteger(max) || max < 0 || max > 100000 || (max !== 0 && max < min) ||
      !Number.isFinite(price) || price <= 0 || price > 9999999999.99 ||
      Math.abs(price * 100 - Math.round(price * 100)) > 0.0001 ||
      (row.is_active !== undefined && typeof row.is_active !== 'boolean'))
      throw new BadRequestException('Invalid price tier bounds or price');
    return { min_quantity: min, max_quantity: max, unit_price: Math.round(price * 100) / 100,
      is_active: row.is_active !== false, sort_order: index };
  }).sort((a, b) => a.min_quantity - b.min_quantity);
  for (let i = 1; i < tiers.length; i++)
    if (!tiers[i - 1].max_quantity || tiers[i - 1].max_quantity >= tiers[i].min_quantity)
      throw new BadRequestException('Price tier ranges cannot overlap');
  return tiers.map((tier, sort_order) => ({ ...tier, sort_order }));
}

export function priceTierRevision(tiers: Array<Partial<CatalogPriceTier>>): string {
  const normalized = tiers.map(t => [Number(t.min_quantity), Number(t.max_quantity || 0),
    Number(t.unit_price), t.is_active !== false]).sort((a, b) => Number(a[0]) - Number(b[0]));
  return createHash('sha256').update(JSON.stringify(normalized)).digest('hex');
}

export function resolveCatalogPrice(product: { base_price?: number; price_tiers?: Array<Partial<CatalogPriceTier>> }, quantity: number) {
  const tier = (product.price_tiers || []).filter(t => t.is_active !== false && Number(t.unit_price) > 0 &&
    quantity >= Number(t.min_quantity) && (!Number(t.max_quantity) || quantity <= Number(t.max_quantity)))
    .sort((a, b) => Number(b.min_quantity) - Number(a.min_quantity))[0];
  return Number(tier?.unit_price ?? product.base_price ?? 0);
}
