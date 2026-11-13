import { ProcurementService } from './procurement.service';

/**
 * Regression guards for the procurement state machine: approval bypass via
 * delivery recording, PO close regression, double quote awards and blanket
 * release amount validation.
 */
function buildService(overrides: Record<string, any> = {}) {
  const noopRepo = {
    findOne: jest.fn(),
    find: jest.fn(),
    save: jest.fn(async (x: any) => x),
    create: jest.fn((x: any) => x),
    count: jest.fn(async () => 0),
  };
  const audit = { log: jest.fn() };
  const notification = { broadcast: jest.fn() };
  const service = new ProcurementService(
    overrides.dataSource || {
      options: { type: 'better-sqlite3' },
      transaction: async (work: any) =>
        work({
          getRepository: (entity: any) =>
            ({
              PurchaseOrder: overrides.poRepo,
              Shipment: overrides.shipmentRepo,
              Delivery: overrides.deliveryRepo,
            })[entity.name] || noopRepo,
        }),
    },
    {} as any,
    {} as any,
    {} as any,
    overrides.quoteReqRepo || noopRepo,
    overrides.quoteRepo || noopRepo,
    {} as any,
    {} as any,
    {} as any,
    {} as any,
    overrides.poRepo || noopRepo,
    overrides.orderItemRepo || noopRepo,
    overrides.shipmentRepo || noopRepo,
    {} as any,
    overrides.deliveryRepo || noopRepo,
    {} as any,
    {} as any,
    overrides.supplierProfileRepo || noopRepo,
    {} as any,
    overrides.inquiryRepo || noopRepo,
    {} as any,
    audit as any,
    notification as any,
  );
  return { service, audit, notification };
}

describe('ProcurementService delivery approval guard', () => {
  it('refuses to record a delivery that would skip PO approval', async () => {
    const shipmentRepo = {
      findOne: jest
        .fn()
        .mockResolvedValue({ id: 'sh_1', purchase_order_id: 'po_1' }),
    };
    const poRepo = {
      findOne: jest
        .fn()
        .mockResolvedValue({ id: 'po_1', status: 'pending_approval' }),
      save: jest.fn(),
    };
    const { service } = buildService({ shipmentRepo, poRepo });

    await expect(
      service.recordDelivery('org_1', {
        shipment_id: 'sh_1',
        purchase_order_id: 'po_1',
        items_received: [],
      }),
    ).rejects.toThrow('Cannot record a delivery');
    expect(poRepo.save).not.toHaveBeenCalled();
  });

  it('records a delivery and marks an in-transit PO received', async () => {
    const shipmentRepo = {
      findOne: jest
        .fn()
        .mockResolvedValue({ id: 'sh_1', purchase_order_id: 'po_1' }),
    };
    const poRepo = {
      findOne: jest
        .fn()
        .mockResolvedValue({ id: 'po_1', status: 'in_transit' }),
      save: jest.fn(async (x: any) => x),
    };
    const deliveryRepo = {
      create: jest.fn((x: any) => x),
      save: jest.fn(async (x: any) => ({ id: 'd_1', ...x })),
    };
    const { service } = buildService({ shipmentRepo, poRepo, deliveryRepo });

    await service.recordDelivery('org_1', {
      shipment_id: 'sh_1',
      purchase_order_id: 'po_1',
      items_received: [],
    });

    expect(poRepo.save).toHaveBeenCalledWith(
      expect.objectContaining({
        status: 'received',
        actual_delivery_date: expect.any(Date),
      }),
    );
  });
});

describe('ProcurementService closePo guard', () => {
  it('refuses to close a draft purchase order', async () => {
    const poRepo = {
      findOne: jest.fn().mockResolvedValue({
        id: 'po_1',
        status: 'draft',
        organization_id: 'org_1',
      }),
      save: jest.fn(),
    };
    const { service } = buildService({ poRepo });

    await expect(service.closePo('org_1', 'po_1')).rejects.toThrow(
      'Cannot close a purchase order',
    );
    expect(poRepo.save).not.toHaveBeenCalled();
  });
});

describe('ProcurementService double-award guard', () => {
  it('refuses a second accepted quote for the same RFQ', async () => {
    const quote = {
      id: 'q2',
      status: 'under_review',
      organization_id: 'org_1',
      quote_request_id: 'rfq_1',
      quote_request: { organization_id: 'org_1' },
      inquiry_id: null,
      total_amount: 100,
    };
    const qb = {
      leftJoinAndSelect: jest.fn().mockReturnThis(),
      where: jest.fn().mockReturnThis(),
      getOne: jest.fn().mockResolvedValue(quote),
    };
    const quoteRepo = {
      createQueryBuilder: jest.fn(() => qb),
      findOne: jest.fn().mockResolvedValue({ id: 'q1', status: 'accepted' }),
      save: jest.fn(),
    };
    const { service } = buildService({ quoteRepo });

    await expect(service.acceptQuote('org_1', 'q2')).rejects.toThrow(
      'Another quote was already accepted',
    );
    expect(quoteRepo.save).not.toHaveBeenCalled();
  });
});

describe('ProcurementService blanket release validation', () => {
  it.each([[-5], [0], [NaN], ['abc'] as any])(
    'rejects invalid release amount %p before touching the database',
    async (amount) => {
      const { service } = buildService();
      await expect(
        service.releaseFromBlanket('org_1', 'po_b', {
          release_amount: amount as number,
          line_items: [],
        }),
      ).rejects.toThrow('release_amount must be a positive number');
    },
  );
});
