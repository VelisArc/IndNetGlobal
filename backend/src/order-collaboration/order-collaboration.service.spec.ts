import {
  CollaborationActor,
  OrderCollaborationService,
} from './order-collaboration.service';

const actor: CollaborationActor = {
  id: '11111111-1111-4111-8111-111111111111',
  organization_id: 'org-1',
};
const ackId = '22222222-2222-4222-8222-222222222222';
const asnId = '33333333-3333-4333-8333-333333333333';

function queryBuilder(result: any = []) {
  const qb: any = {
    where: jest.fn(() => qb),
    andWhere: jest.fn(() => qb),
    orderBy: jest.fn(() => qb),
    take: jest.fn(() => qb),
    getMany: jest.fn(async () => result),
    getOne: jest.fn(async () => (Array.isArray(result) ? result[0] : result)),
    getCount: jest.fn(async () => 0),
  };
  return qb;
}

function repo(overrides: Record<string, any> = {}) {
  return {
    create: jest.fn((value: any) => ({ ...value })),
    save: jest.fn(async (value: any) => ({ id: 'saved-id', ...value })),
    find: jest.fn(async () => []),
    findOne: jest.fn(async () => null),
    count: jest.fn(async () => 0),
    createQueryBuilder: jest.fn(() => queryBuilder()),
    ...overrides,
  };
}

describe('OrderCollaborationService', () => {
  let acknowledgements: ReturnType<typeof repo>;
  let ackLines: ReturnType<typeof repo>;
  let asns: ReturnType<typeof repo>;
  let packages: ReturnType<typeof repo>;
  let appointments: ReturnType<typeof repo>;
  let events: ReturnType<typeof repo>;
  let audit: { log: jest.Mock };
  let service: OrderCollaborationService;

  beforeEach(() => {
    acknowledgements = repo();
    ackLines = repo();
    asns = repo();
    packages = repo();
    appointments = repo();
    events = repo();
    audit = { log: jest.fn(async () => ({})) };
    const manager = {
      getRepository: jest.fn((entity: any) => {
        if (entity.name === 'OrderAcknowledgement') return acknowledgements;
        if (entity.name === 'AcknowledgementLine') return ackLines;
        if (entity.name === 'AdvanceShippingNotice') return asns;
        if (entity.name === 'AsnPackage') return packages;
        if (entity.name === 'DeliveryAppointment') return appointments;
        return events;
      }),
    };
    const dataSource = { transaction: jest.fn(async (cb: any) => cb(manager)) } as any;
    service = new OrderCollaborationService(
      acknowledgements as any,
      ackLines as any,
      asns as any,
      packages as any,
      appointments as any,
      events as any,
      audit as any,
      dataSource,
      undefined,
    );
  });

  it('creates a pending acknowledgement with org-scoped lines', async () => {
    acknowledgements.findOne.mockResolvedValue(null);
    const result = await service.createAcknowledgement(actor, {
      purchase_order_id: '44444444-4444-4444-8444-444444444444',
      supplier_id: '55555555-5555-4555-8555-555555555555',
      lines: [{ product_sku: 'A', ordered_qty: 10 }],
    });
    expect(result.organization_id).toBe(actor.organization_id);
    expect(result.status).toBe('pending');
    expect(result.acknowledgement_number).toMatch(/^ACK-\d{8}-0001$/);
    expect(ackLines.save).toHaveBeenCalledTimes(1);
  });

  it('rejects confirmation of a terminal acknowledgement', async () => {
    acknowledgements.findOne.mockResolvedValue({
      id: ackId,
      organization_id: actor.organization_id,
      status: 'rejected',
    });
    await expect(
      service.confirmAcknowledgement(actor, ackId, { lines: [], confirmed_date: '2026-12-01' }),
    ).rejects.toThrow('Only pending acknowledgements can be confirmed');
  });

  it('blocks dispatch of an ASN with validation issues', async () => {
    asns.findOne.mockResolvedValue({
      id: asnId,
      organization_id: actor.organization_id,
      status: 'draft',
      carrier_name: '',
      validation_issues: [{ message: 'duplicate package' }],
    });
    await expect(service.setAsnStatus(actor, asnId, 'sent' as any)).rejects.toThrow(
      'carrier_name is required to dispatch an ASN',
    );
  });

  it('rejects a delivery appointment from an undelivered ASN', async () => {
    asns.findOne.mockResolvedValue({
      id: asnId,
      organization_id: actor.organization_id,
      status: 'draft',
    });
    await expect(
      service.scheduleDelivery(actor, asnId, {
        site_code: 'MAIN',
        dock_code: 'D1',
        slot_start: '2026-12-10T09:00:00Z',
        slot_end: '2026-12-10T11:00:00Z',
      }),
    ).rejects.toThrow('Only sent ASNs can book a delivery slot');
  });

  it('persists a confirmed acknowledgement with reconciliation', async () => {
    acknowledgements.findOne.mockResolvedValue({
      id: ackId,
      organization_id: actor.organization_id,
      status: 'pending',
      confirmed_date: null,
    });
    ackLines.find.mockResolvedValue([
      {
        id: '66666666-6666-4666-8666-666666666666',
        product_sku: 'A',
        ordered_qty: 10,
        confirmed_qty: 0,
        status: 'pending',
      },
    ] as any);
    const result = await service.confirmAcknowledgement(actor, ackId, {
      confirmed_date: '2026-12-05',
      lines: [
        {
          line_id: '66666666-6666-4666-8666-666666666666',
          confirmed_qty: 8,
          status: 'confirmed',
        },
      ],
    });
    expect(result.status).toBe('confirmed');
    expect((result.reconciliation as any).shortfall_qty).toBe(2);
    expect((result.reconciliation as any).risk).toBe('medium');
  });
});
