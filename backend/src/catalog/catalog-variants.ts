import { BadRequestException } from '@nestjs/common';
import { createHash } from 'node:crypto';

export function normalizeVariants(input: unknown) {
  if (!Array.isArray(input) || input.length > 100)
    throw new BadRequestException('Provide at most 100 variants');
  const seen = new Set<string>();
  const ids = new Set<string>();
  return input.map(row => {
    if (!row || typeof row !== 'object' || Array.isArray(row))
      throw new BadRequestException('Invalid variant');
    const name = typeof row.name === 'string' ? row.name.trim() : '';
    const sku = typeof row.sku === 'string' ? row.sku.trim() : '';
    const id = row.id ? String(row.id) : undefined;
    const price = Number(row.price);
    const stock = Number(row.stock_quantity);
    if (!name || name.length > 150 || !sku || sku.length > 100 ||
      seen.has(sku) || (id && ids.has(id)) ||
      !Number.isFinite(price) || price <= 0 || price > 9999999999.99 ||
      Math.abs(price * 100 - Math.round(price * 100)) > 0.0001 ||
      !Number.isSafeInteger(stock) || stock < 0 || stock > 1000000000 ||
      typeof row.is_active !== 'boolean')
      throw new BadRequestException('Invalid variant name, SKU, price or stock');
    seen.add(sku);
    if (id) ids.add(id);
    return { id, name, sku, price: Math.round(price * 100) / 100, stock_quantity: stock, is_active: row.is_active };
  });
}

export function variantRevision(rows: Array<{ id?: string; name: string; sku: string; price: number; stock_quantity: number; is_active: boolean }>) {
  const values = rows.map(r => [r.id || '', r.name, r.sku, Number(r.price), Number(r.stock_quantity), r.is_active])
    .sort((a, b) => String(a[0]).localeCompare(String(b[0])));
  return createHash('sha256').update(JSON.stringify(values)).digest('hex');
}
