import { BadRequestException, ConflictException } from '@nestjs/common';
import { inspectGstin } from './entities/gst.entity';
import {
  computeGst,
  ewayValidUpto,
  ewayValidityDays,
  GstService,
} from './gst.service';

describe('GST tax engine', () => {
  it('splits intra-state supply into equal CGST and SGST halves', () => {
    const breakdown = computeGst(
      [
        {
          description: 'Steel plates',
          hsn_code: '7208',
          quantity: 10,
          unit_price: 1000,
          gst_rate: 18,
        },
      ],
      { seller_state_code: '27', buyer_state_code: '27' },
    );
    expect(breakdown.inter_state).toBe(false);
    expect(breakdown.taxable_value).toBe(10000);
    expect(breakdown.cgst_total).toBe(900);
    expect(breakdown.sgst_total).toBe(900);
    expect(breakdown.igst_total).toBe(0);
    expect(breakdown.invoice_total).toBe(11800);
  });

  it('applies a single IGST head for inter-state supply', () => {
    const breakdown = computeGst(
      [{ description: 'Goods', quantity: 2, unit_price: 500, gst_rate: 18 }],
      { seller_state_code: '27', buyer_state_code: '29' },
    );
    expect(breakdown.inter_state).toBe(true);
    expect(breakdown.igst_total).toBe(180);
    expect(breakdown.cgst_total).toBe(0);
    expect(breakdown.sgst_total).toBe(0);
  });

  it('rejects non-positive quantity lines', () => {
    expect(() =>
      computeGst(
        [{ quantity: 0, unit_price: 100, gst_rate: 18 }],
        { seller_state_code: '27', buyer_state_code: '27' },
      ),
    ).toThrow(BadRequestException);
  });

  it('computes cess on the line taxable value', () => {
    const breakdown = computeGst(
      [{ quantity: 10, unit_price: 100, gst_rate: 28, cess_rate: 12 }],
      { seller_state_code: '27', buyer_state_code: '27' },
    );
    expect(breakdown.cess_total).toBe(120);
    expect(breakdown.invoice_total).toBe(1400);
  });
});

describe('GSTIN validation', () => {
  it('validates the modulus-36 checksum digit', () => {
    // GSTN documentation sample with a mathematically valid checksum.
    const result = inspectGstin('27AAPFU0939F1ZV');
    expect(result.checksum_valid).toBe(true);
    expect(result.valid).toBe(true);
    expect(result.state_code).toBe('27');
    expect(result.state_name).toBe('Maharashtra');
  });

  it('rejects a corrupted checksum digit', () => {
    const result = inspectGstin('27AAPFU0939F1Z5');
    expect(result.checksum_valid).toBe(false);
    expect(result.valid).toBe(false);
  });

  it('rejects malformed identifiers', () => {
    expect(inspectGstin('12345').valid).toBe(false);
    expect(inspectGstin('').valid).toBe(false);
  });
});

describe('e-Way Bill validity', () => {
  it('gives one day for sub-100km movements', () => {
    expect(ewayValidityDays(50)).toBe(1);
    expect(ewayValidUpto(new Date('2026-11-29T10:00:00Z'), 50)).toBe('2026-11-29');
  });

  it('adds a day for every additional 100km', () => {
    expect(ewayValidityDays(250)).toBe(3);
    const validUpto = ewayValidUpto(new Date('2026-11-29T10:00:00Z'), 250);
    expect(validUpto).toBe('2026-12-01');
  });
});

describe('GstService', () => {
  const actor = { id: 'user-1', organization_id: 'org-1', role: 'owner' };

  const makeRepo = () => ({
    find: jest.fn().mockResolvedValue([]),
    findOne: jest.fn().mockResolvedValue(null),
    save: jest.fn(async (v) => ({ id: v.id || 'aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee', ...v })),
    count: jest.fn().mockResolvedValue(1),
  });

  const buildService = (overrides: Record<string, any> = {}) =>
    new GstService(
      (overrides.profileRepo ?? makeRepo()) as any,
      (overrides.eInvoiceRepo ?? makeRepo()) as any,
      (overrides.ewayRepo ?? makeRepo()) as any,
      (overrides.tdsTcsRepo ?? makeRepo()) as any,
      (overrides.hsnRepo ?? makeRepo()) as any,
      (overrides.invoiceRepo ?? makeRepo()) as any,
      (overrides.dataSource ?? { transaction: jest.fn() }) as any,
      { log: jest.fn().mockResolvedValue({}) } as any,
      { dispatchEvent: jest.fn().mockResolvedValue(undefined) } as any,
    );

  it('requires a configured profile before generating an IRN', async () => {
    const service = buildService();
    (service as any).invoiceRepo = {
      findOne: jest.fn().mockResolvedValue({
        id: '8b1f4b2e-1111-4a2f-9a11-0a1b2c3d4e5f',
        line_items: [],
      }),
    };
    jest.spyOn(service, 'getProfile').mockResolvedValue(null);
    await expect(
      service.generateEinvoice(actor, {
        invoice_id: '8b1f4b2e-1111-4a2f-9a11-0a1b2c3d4e5f',
        buyer_gstin: '27AAPFU0939F1ZV',
      }),
    ).rejects.toThrow(BadRequestException);
  });

  it('refuses a second IRN for an already-registered invoice', async () => {
    const service = buildService();
    const invId = '11111111-1111-4111-8111-111111111111';
    const einvId = '22222222-2222-4222-8222-222222222222';
    (service as any).invoiceRepo = {
      findOne: jest.fn().mockResolvedValue({ id: invId, line_items: [] }),
    };
    (service as any).profileRepo = {
      findOne: jest.fn().mockResolvedValue({
        id: 'p1',
        organization_id: 'org-1',
        gstin: '27AAPFU0939F1ZV',
        state_code: '27',
        e_invoice_enabled: true,
      }),
    };
    (service as any).eInvoiceRepo = {
      findOne: jest.fn().mockResolvedValue({ id: einvId, status: 'generated' }),
    };
    await expect(
      service.generateEinvoice(actor, {
        invoice_id: invId,
        buyer_gstin: '27AAPFU0939F1ZV',
      }),
    ).rejects.toThrow(ConflictException);
  });

  it('rejects IRN cancellation outside the 24 hour acknowledgement window', async () => {
    const service = buildService();
    const einvId = '22222222-2222-4222-8222-222222222222';
    (service as any).eInvoiceRepo = {
      findOne: jest.fn().mockResolvedValue({
        id: einvId,
        status: 'generated',
        ack_date: new Date(Date.now() - 3 * 86_400_000),
      }),
    };
    await expect(
      service.cancelEinvoice(actor, einvId, { reason: 'wrong buyer' }),
    ).rejects.toThrow(BadRequestException);
  });

  it('rejects e-way bill extensions beyond the statutory three days', async () => {
    const service = buildService();
    const ewayId = '33333333-3333-4333-8333-333333333333';
    (service as any).ewayRepo = {
      findOne: jest.fn().mockResolvedValue({ id: ewayId, status: 'active', valid_upto: '2026-12-01' }),
    };
    await expect(
      service.extendEwayBill(actor, ewayId, { additional_days: 5 }),
    ).rejects.toThrow(BadRequestException);
  });
});