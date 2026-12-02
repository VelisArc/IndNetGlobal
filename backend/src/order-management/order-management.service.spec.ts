import { BadRequestException, ConflictException } from '@nestjs/common';
import { OrderManagementService } from './order-management.service';

describe('OrderManagementService', () => {
  const actor = {
    id: 'user-1',
    organization_id: 'org-1',
  };

  const makeRepo = () => ({
    find: jest.fn().mockResolvedValue([]),
    findOne: jest.fn().mockResolvedValue(null),
    create: jest.fn((value: any) => ({ id: '11111111-1111-4111-8111-111111111111', ...value })),
    save: jest.fn(async (value: any) => ({
      id: value.id || '11111111-1111-4111-8111-111111111111',
      ...value,
    })),
    createQueryBuilder: jest.fn(() => ({
      where: jest.fn().mockReturnThis(),
      andWhere: jest.fn().mockReturnThis(),
      orWhere: jest.fn().mockReturnThis(),
      orderBy: jest.fn().mockReturnThis(),
      addOrderBy: jest.fn().mockReturnThis(),
      skip: jest.fn().mockReturnThis(),
      take: jest.fn().mockReturnThis(),
      select: jest.fn().mockReturnThis(),
      addSelect: jest.fn().mockReturnThis(),
      groupBy: jest.fn().mockReturnThis(),
      getMany: jest.fn().mockResolvedValue([]),
      getManyAndCount: jest.fn().mockResolvedValue([[], 0]),
      getCount: jest.fn().mockResolvedValue(0),
      getRawMany: jest.fn().mockResolvedValue([]),
      getRawOne: jest.fn().mockResolvedValue({ total: '0', count: '0' }),
    })),
  });

  const makeDataSource = (repoByName: Record<string, any> = {}) => ({
    transaction: jest.fn(async (cb: (manager: any) => Promise<any>) =>
      cb({
        getRepository: jest.fn((entity: any) => repoByName[entity?.name] ?? makeRepo()),
      }),
    ),
  });

  const build = (overrides: Record<string, any> = {}) => {
    const orderRepo = makeRepo();
    const lineRepo = makeRepo();
    const allocationRepo = makeRepo();
    const eventRepo = makeRepo();
    const waveRepo = makeRepo();
    const waveOrderRepo = makeRepo();
    const returnRepo = makeRepo();
    const creditRepo = makeRepo();
    const inventoryItemRepo = makeRepo();
    const warehouseRepo = makeRepo();
    const audit = { log: jest.fn().mockResolvedValue({}) };
    const webhooks = { dispatchEvent: jest.fn().mockResolvedValue(undefined) };

    const service = new OrderManagementService(
      orderRepo as any,
      lineRepo as any,
      allocationRepo as any,
      eventRepo as any,
      waveRepo as any,
      waveOrderRepo as any,
      returnRepo as any,
      creditRepo as any,
      inventoryItemRepo as any,
      warehouseRepo as any,
      makeDataSource({
        CustomerOrder: orderRepo,
        CustomerOrderLine: lineRepo,
        OrderAllocation: allocationRepo,
        OrderEvent: eventRepo,
        FulfilmentWave: waveRepo,
        WaveOrder: waveOrderRepo,
        CustomerReturn: returnRepo,
        CustomerCreditProfile: creditRepo,
        InventoryItem: inventoryItemRepo,
        Warehouse: warehouseRepo,
      }) as any,
      audit as any,
      undefined,
      webhooks as any,
      undefined,
    );

    return {
      service,
      repos: {
        orderRepo,
        lineRepo,
        allocationRepo,
        eventRepo,
        waveRepo,
        returnRepo,
        creditRepo,
        inventoryItemRepo,
      },
      audit,
      webhooks,
      ...overrides,
    };
  };

  it('computes order totals on the server and ignores client supplied totals', async () => {
    const ctx = build();
    let savedOrder: any = null;
    ctx.repos.orderRepo.save.mockImplementation(async (v: any) => {
      savedOrder = {
        id: v.id || '11111111-1111-4111-8111-111111111111',
        ...v,
      };
      return savedOrder;
    });
    // The line repository answers the detail read after the write.
    ctx.repos.lineRepo.find.mockResolvedValue([
      {
        id: 'line-1',
        sku: 'PIPE-50',
        quantity: 2,
        unit_price: 100,
        tax_percent: 10,
        discount_percent: 0,
        line_total: 220,
        quantity_allocated: 0,
        quantity_shipped: 0,
        quantity_returned: 0,
        status: 'open',
      },
    ]);
    ctx.repos.orderRepo.findOne.mockImplementation(async (opts: any) =>
      opts?.where?.id ? savedOrder : null,
    );

    const created = await ctx.service.createOrder(actor, {
      customer_name: 'Acme Industries',
      channel: 'portal',
      grand_total: 999999, // must never be trusted
      lines: [
        {
          sku: 'PIPE-50',
          quantity: 2,
          unit_price: 100,
          tax_percent: 10,
        },
      ],
    });

    expect(created.order_number).toMatch(/^SO-\d{8}-\d{4}$/);
    expect(created.grand_total).toBe(220);
    expect(created.subtotal).toBe(200);
    expect(created.tax_total).toBe(20);
    expect(ctx.webhooks.dispatchEvent).toHaveBeenCalledWith(
      'org-1',
      'order.created',
      expect.objectContaining({ order_number: created.order_number }),
    );
  });

  it('rejects an order without lines', async () => {
    const ctx = build();
    await expect(
      ctx.service.createOrder(actor, { customer_name: 'Acme Industries', lines: [] }),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('rejects a line with a non-positive quantity', async () => {
    const ctx = build();
    await expect(
      ctx.service.createOrder(actor, {
        customer_name: 'Acme Industries',
        lines: [{ sku: 'PIPE-50', quantity: 0, unit_price: 100 }],
      }),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('refuses an illegal lifecycle transition', async () => {
    const ctx = build();
    ctx.repos.orderRepo.findOne.mockResolvedValue({
      id: '11111111-1111-4111-8111-111111111111',
      organization_id: 'org-1',
      order_number: 'SO-20261130-0001',
      status: 'draft',
    });

    await expect(
      ctx.service.markDelivered(actor, '11111111-1111-4111-8111-111111111111'),
    ).rejects.toBeInstanceOf(ConflictException);
  });

  it('refuses to ship more than the outstanding quantity of a line', async () => {
    const ctx = build();
    ctx.repos.orderRepo.findOne.mockResolvedValue({
      id: '11111111-1111-4111-8111-111111111111',
      organization_id: 'org-1',
      order_number: 'SO-20261130-0001',
      status: 'allocated',
    });
    ctx.repos.lineRepo.findOne.mockResolvedValue({
      id: 'line-1',
      order_id: '11111111-1111-4111-8111-111111111111',
      sku: 'PIPE-50',
      quantity: 5,
      quantity_shipped: 2,
      status: 'partially_shipped',
    });
    ctx.repos.allocationRepo.find.mockResolvedValue([
      {
        id: 'alloc-1',
        order_line_id: 'line-1',
        quantity: 5,
        quantity_shipped: 2,
        status: 'reserved',
        created_at: new Date(),
      },
    ]);

    await expect(
      ctx.service.recordShipment(actor, '11111111-1111-4111-8111-111111111111', {
        shipments: [{ order_line_id: 'line-1', quantity: 9 }],
      }),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('decides a credit check against the available headroom', async () => {
    const ctx = build();
    const customerId = '22222222-2222-4222-8222-222222222222';
    ctx.repos.creditRepo.findOne.mockResolvedValue({
      id: 'credit-1',
      organization_id: 'org-1',
      customer_id: customerId,
      customer_name: 'Acme Industries',
      credit_limit: 1000,
      current_exposure: 800,
      status: 'active',
    });

    const decision = await ctx.service.evaluateCredit('org-1', {
      customer_id: customerId,
      order_value: 500,
    });

    expect(decision.decision).toBe('review');
    expect(decision.available_credit).toBe(200);
    expect(decision.requires_manual_review).toBe(true);
  });

  it('rejects a blocked customer outright', async () => {
    const ctx = build();
    const customerId = '22222222-2222-4222-8222-222222222222';
    ctx.repos.creditRepo.findOne.mockResolvedValue({
      id: 'credit-1',
      organization_id: 'org-1',
      customer_id: customerId,
      customer_name: 'Acme Industries',
      credit_limit: 1000,
      current_exposure: 0,
      status: 'blocked',
    });

    const decision = await ctx.service.evaluateCredit('org-1', {
      customer_id: customerId,
      order_value: 10,
    });

    expect(decision.decision).toBe('rejected');
  });
});
