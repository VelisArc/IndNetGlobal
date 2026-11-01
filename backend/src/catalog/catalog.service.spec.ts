import { BadRequestException } from '@nestjs/common';
import { CatalogService } from './catalog.service';

describe('CatalogService listing type', () => {
  const service = new CatalogService(
    {} as any,
    {} as any,
    {} as any,
    {} as any,
    {} as any,
    {} as any,
  );

  it('accepts product and service listings', () => {
    const product = { listing_type: 'PRODUCT' };
    const serviceListing = { listing_type: 'service' };
    (service as any).normalizeListingType(product);
    (service as any).normalizeListingType(serviceListing);
    expect(product.listing_type).toBe('product');
    expect(serviceListing.listing_type).toBe('service');
  });

  it('rejects an unknown listing type', () => {
    expect(() =>
      (service as any).normalizeListingType({ listing_type: 'bundle' }),
    ).toThrow(BadRequestException);
  });

  it('leaves missing listing type untouched so the column default applies', () => {
    const input = {};
    (service as any).normalizeListingType(input);
    expect(input).toEqual({});
  });
});
