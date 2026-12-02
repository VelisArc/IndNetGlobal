import { VmiService, VmiActor } from './vmi.service';

const actor: VmiActor = { id: '11111111-1111-4111-8111-111111111111', organization_id: 'org-1' };
const agreementId = '22222222-2222-4222-8222-222222222222';
const poolId = '33333333-3333-4333-8333-333333333333';

function queryBuilder(result: any = []) {
  const qb: any = {
    where: jest.fn(() => qb),
    andWhere: jest.fn(() => qb),
    orderBy: jest.fn(() => qb),
    take: jest.fn(() => qb),
    select: jest.fn(() => qb),
    addSelect: jest.fn(() => qb),
    getMany: jest.fn(async () => result),
    getOne: jest.fn(async () => (Array.isArray(result) ? result[0] : result)),
    getRawOne: jest.fn(async () => ({ total: '0' })),
    getCount: jest.fn(async () => 0),
  };
  return qb;
}

function repo(overrides: Record<string, any> = {}) {
  return {
    create: jest.fn((value: any) => ({ ...value })),
    save: jest.fn(async (value: any) => ({ id: 'saved-id', ...value })),
    insert: jest.fn(async () => ({})),
    find: jest.fn(async () => []),
    findOne: jest.fn(async () => null),
    count: jest.fn(async () => 0),
    createQueryBuilder: jest.fn(() => queryBuilder()),
    ...overrides,
  };
}

describe('VmiService', () => {
  let agreements: ReturnType<typeof repo>;
  let pools: ReturnType<typeof repo>;
  let consumption: ReturnType<typeof repo>;
  let signals: ReturnType<typeof repo>;
  let settlements: ReturnType<typeof repo>;
  let movements: ReturnType<typeof repo>;
  let audit: { log: jest.Mock };
  let service: VmiService;

  beforeEach(() => {
    agreements = repo();
    pools = repo();
    consumption = repo();
    signals = repo();
    settlements = repo();
    movements = repo();
    audit = { log: jest.fn(async () => ({})) };
    const manager = {
      getRepository: jest.fn((entity: any) => {
        if (entity.name === 'VmiAgreement') return agreements;
        if (entity.name === 'VmiStockPool') return pools;
        if (entity.name === 'VmiConsumptionEvent') return consumption;
        if (entity.name === 'VmiReplenishmentSignal') return signals;
        if (entity.name === 'VmiSettlement') return settlements;
        return movements;
      }),
    };
    const dataSource = { transaction: jest.fn(async (cb: any) => cb(manager)) } as any;
    service = new VmiService(
      agreements as any,
      pools as any,
      consumption as any,
      signals as any,
      settlements as any,
      movements as any,
      audit as any,
      dataSource,
      undefined,
    );
  });

  it('creates an org-scoped agreement with a server document number', async () => {
    const created = await service.createAgreement(actor, {
      title: 'Supplier consignment stock',
      supplier_id: agreementId,
      supplier_name: 'Acme',
      min_stock_qty: 10,
      max_stock_qty: 100,
      lead_time_days: 7,
      tax_rate_pct: 18,
    });
    expect(created.organization_id).toBe(actor.organization_id);
    expect(created.agreement_code).toMatch(/^VMI-\d{8}-0001$/);
    expect(created.status).toBe('draft');
    expect(audit.log).toHaveBeenCalledWith(
      expect.objectContaining({ action: 'vmi.agreement.created', resource_id: 'saved-id' }),
    );
  });

  it('rejects an invalid agreement state transition', async () => {
    agreements.findOne.mockResolvedValue({
      id: agreementId,
      organization_id: actor.organization_id,
      status: 'terminated',
    });
    await expect(
      service.transitionAgreement(actor, agreementId, 'active' as any),
    ).rejects.toThrow('Cannot change VMI agreement from terminated to active');
  });

  it('rejects consumption beyond available stock', async () => {
    pools.findOne.mockResolvedValue({
      id: poolId,
      organization_id: actor.organization_id,
      agreement_id: agreementId,
      product_sku: 'SKU-1',
      status: 'active',
      on_hand_qty: 3,
      reserved_qty: 1,
      unit_cost: 10,
    });
    await expect(
      service.consumeStock(actor, poolId, { quantity: 5 }),
    ).rejects.toThrow('Insufficient VMI stock: 2 available, 5 requested');
    expect(consumption.save).not.toHaveBeenCalled();
  });

  it('rejects a settlement with no unsettled consumption in the window', async () => {
    agreements.findOne.mockResolvedValue({
      id: agreementId,
      organization_id: actor.organization_id,
      status: 'active',
      currency: 'INR',
      tax_rate_pct: 18,
    });
    consumption.createQueryBuilder.mockImplementation(() => queryBuilder([]));
    settlements.findOne.mockResolvedValue(null);
    await expect(
      service.createSettlement(actor, {
        agreement_id: agreementId,
        period_start: '2026-11-01',
        period_end: '2026-11-30',
      }),
    ).rejects.toThrow('No unsettled consumption exists in this period');
  });

  it('commits one consumption event, a ledger movement and a stock decrement', async () => {
    const agreement = {
      id: agreementId,
      organization_id: actor.organization_id,
      status: 'active',
      currency: 'INR',
      tax_rate_pct: 18,
      auto_replenishment: false,
      min_stock_qty: 10,
      max_stock_qty: 100,
      lead_time_days: 7,
    };
    agreements.findOne.mockResolvedValue(agreement);
    pools.findOne.mockResolvedValue({
      id: poolId,
      organization_id: actor.organization_id,
      agreement_id: agreementId,
      product_sku: 'SKU-1',
      status: 'active',
      on_hand_qty: 20,
      reserved_qty: 0,
      consumed_qty: 0,
      unit_cost: 10,
    });
    const result = await service.consumeStock(actor, poolId, {
      quantity: 4,
      source_type: 'production_issue',
      source_reference: 'WO-1',
    });
    expect(result.event.line_cost).toBe(40);
    expect(result.signal).toBeNull();
    expect(consumption.save).toHaveBeenCalledTimes(1);
    expect(movements.save).toHaveBeenCalledWith(
      expect.objectContaining({ movement_type: 'consumption', quantity: -4, balance_after: 16 }),
    );
  });
});
