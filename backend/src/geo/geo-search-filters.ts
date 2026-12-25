import { BadRequestException } from '@nestjs/common';
import type { GeoSearchOptions } from './geo.service';

/** Only persist supported public search fields. Legacy saved filters are normalized on read. */
export function normalizeGeoFilters(input: unknown): GeoSearchOptions {
  if (!input || typeof input !== 'object' || Array.isArray(input))
    throw new BadRequestException('filters must be an object');
  const raw = input as Record<string, unknown>;
  const result: GeoSearchOptions = {};
  const fields = ['type', 'parentId', 'search', 'listingType', 'purpose', 'zoningType'] as const;
  for (const field of fields) {
    const value = raw[field] ?? (field === 'search' ? raw.q : undefined);
    if (value === undefined || value === null || value === '') continue;
    if (typeof value !== 'string' || value.length > 200)
      throw new BadRequestException('Invalid filter: ' + field);
    result[field] = value.trim();
  }
  for (const field of ['minPrice', 'maxPrice'] as const) {
    const value = raw[field];
    if (value === undefined || value === null || value === '') continue;
    if ((typeof value !== 'number' && typeof value !== 'string') ||
        !Number.isFinite(Number(value)) || Number(value) < 0)
      throw new BadRequestException('Invalid filter: ' + field);
    result[field] = Number(value);
  }
  if (result.minPrice !== undefined && result.maxPrice !== undefined && result.minPrice > result.maxPrice)
    throw new BadRequestException('Minimum price cannot exceed maximum price');
  return result;
}
