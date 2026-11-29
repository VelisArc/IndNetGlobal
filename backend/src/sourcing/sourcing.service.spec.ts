import { ConflictException } from '@nestjs/common';
import { SourcingService } from './sourcing.service';

describe('SourcingService', () => {
  const actor = { id: 'user-1', organization_id: 'org-1' };

  const makeRepo = () => ({
    find: jest.fn().mockResolvedValue([]),
    findOne: jest.fn().mockResolvedValue(null),
    create: jest.fn((v) => ({ id: 'id-1', ...v })),
    save: jest.fn(async (v) => (Array.isArray(v) ? v : { id: v.id || 'id-1', ...v })),
    createQueryBuilder: jest.fn(() => ({
      where: jest.fn().mockReturnThis(),
      andWhere: jest.fn().mockReturnThis(),
      orderBy: jest.fn().mockReturnThis(),
      getMany: jest.fn().mockResolvedValue([]),
    })),
  });

  it('creates and publishes an RFx tender with normalized weights', async () => {
    const rfxRepo = makeRepo();
    const bidRepo = makeRepo();
    const webhooks = { dispatchEvent: jest.fn().mockResolvedValue(undefined) };

    const service = new SourcingService(
      rfxRepo as any,
      bidRepo as any,
      {} as any,
      { log: jest.fn().mockResolvedValue({}) } as any,
      webhooks as any,
    );

    const rfx = await service.createRfx(actor, {
      title: 'Q1 Aluminum Extrusions Tender',
      type: 'rfq',
      publish: true,
      evaluation_weights: { price: 60, lead_time: 20, quality: 10, terms: 10 },
      items: [
        {
          sku: 'AL-6061-BAR',
          component_name: 'Aluminum 6061 Bar',
          specification: '25mm dia, 3m length',
          quantity: 100,
          unit: 'bars',
          target_unit_price: 500,
        },
      ],
    });

    expect(rfx.status).toBe('published');
    expect(rfx.rfx_number.startsWith('RFQ-')).toBe(true);
    expect(webhooks.dispatchEvent).toHaveBeenCalledWith(
      'org-1',
      'sourcing.rfx_published',
      expect.objectContaining({ title: 'Q1 Aluminum Extrusions Tender' }),
    );
  });

  it('scores supplier bids using weighted TCO criteria and converts winning bid to a PO', async () => {
    const rfx: any = {
      id: 'rfx-1',
      organization_id: 'org-1',
      rfx_number: 'RFQ-20261129-1000',
      title: 'CNC Fasteners',
      status: 'published',
      currency: 'INR',
      payment_terms: 'Net 30',
      incoterms: 'DAP',
      evaluation_weights: { price: 50, lead_time: 25, quality: 15, terms: 10 },
      items: [
        {
          sku: 'BOLT-M12',
          component_name: 'Hex Bolt M12',
          specification: 'SS316',
          quantity: 1000,
          unit: 'pcs',
          target_unit_price: 25,
        },
      ],
      version: 1,
    };
    const storedBids: any[] = [];

    const rfxRepo = makeRepo();
    rfxRepo.findOne.mockImplementation(async () => rfx);
    rfxRepo.save.mockImplementation(async (v) => Object.assign(rfx, v));

    const bidRepo = makeRepo();
    bidRepo.create.mockImplementation((v) => ({
      id: `bid-${storedBids.length + 1}`,
      ...v,
    }));
    bidRepo.save.mockImplementation(async (v) => {
      if (Array.isArray(v)) return v;
      storedBids.push(v);
      return v;
    });
    bidRepo.find.mockImplementation(async () => storedBids);

    const poRepo = {
      create: jest.fn((v) => ({ id: 'po-99', ...v })),
      save: jest.fn(async (v) => v),
    };
    const orderItemRepo = {
      create: jest.fn((v) => ({ id: 'oi-1', ...v })),
      save: jest.fn(async (v) => v),
    };
    const dataSource = {
      transaction: async (fn: any) =>
        fn({
          getRepository: (entity: any) => {
            if (entity.name === 'SourcingRfx') return rfxRepo;
            if (entity.name === 'SourcingBid') return bidRepo;
            if (entity.name === 'PurchaseOrder') return poRepo;
            return orderItemRepo;
          },
        }),
    };
    const webhooks = { dispatchEvent: jest.fn().mockResolvedValue(undefined) };

    const service = new SourcingService(
      rfxRepo as any,
      bidRepo as any,
      dataSource as any,
      { log: jest.fn().mockResolvedValue({}) } as any,
      webhooks as any,
    );

    const bid1 = await service.submitBid(actor, 'rfx-1', {
      supplier_name: 'FastenerCo',
      lead_time_days: 7,
      quality_score: 92,
      line_items: [{ sku: 'BOLT-M12', quantity: 1000, unit_price: 20 }],
    });

    expect(bid1.total_amount).toBe(20000);
    expect(bid1.price_score).toBe(100);
    expect(bid1.weighted_score).toBeGreaterThan(80);
    expect(rfx.status).toBe('evaluating');

    const awarded = await service.awardBid(actor, 'rfx-1', bid1.id);
    expect(awarded.rfx.status).toBe('awarded');
    expect(awarded.rfx.awarded_po_id).toBe('po-99');
    expect(awarded.purchase_order.total_amount).toBe(20000);
    expect(webhooks.dispatchEvent).toHaveBeenCalledWith(
      'org-1',
      'sourcing.rfx_awarded',
      expect.objectContaining({ po_id: 'po-99' }),
    );

    await expect(service.awardBid(actor, 'rfx-1', bid1.id)).rejects.toThrow(
      ConflictException,
    );
  });
});
