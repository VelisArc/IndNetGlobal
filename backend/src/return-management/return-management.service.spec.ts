import {
  BadRequestException,
  ConflictException,
  NotFoundException,
} from '@nestjs/common';
import { ReturnManagementService } from './return-management.service';
import {
  RmaReturn,
  RmaReturnLine,
  RmaPickup,
  RmaInspection,
  RmaRefund,
} from './entities/index';

describe('ReturnManagementService', () => {
  const actor = {
    id: 'user-1',
    user_id: 'user-1',
    organization_id: 'org-1',
  };

  const makeRepo = () => ({
    find: jest.fn().mockResolvedValue([]),
    findOne: jest.fn().mockResolvedValue(null),
    create: jest.fn((v: any) => ({ id: '11111111-1111-4111-8111-111111111111', ...v })),
    save: jest.fn(async (v: any) => ({ id: v.id || '11111111-1111-4111-8111-111111111111', ...v })),
    createQueryBuilder: jest.fn(() => ({
      where: jest.fn().mockReturnThis(),
      andWhere: jest.fn().mockReturnThis(),
      orderBy: jest.fn().mockReturnThis(),
      getMany: jest.fn().mockResolvedValue([]),
      getOne: jest.fn().mockResolvedValue(null),
      getRawMany: jest.fn().mockResolvedValue([]),
    })),
    count: jest.fn().mockResolvedValue(0),
  });

  const audit = { log: jest.fn().mockResolvedValue({}) };
  const webhooks = { dispatchEvent: jest.fn().mockResolvedValue(undefined) };
  const dataSource = {
    transaction: jest.fn(async (cb: any) => cb({
      getRepository: () => makeRepo(),
    })),
  } as any;

  const returnsRepo = makeRepo();
  const linesRepo = makeRepo();
  const pickupsRepo = makeRepo();
  const inspectionsRepo = makeRepo();
  const refundsRepo = makeRepo();

  const service = new ReturnManagementService(
    returnsRepo as any,
    linesRepo as any,
    pickupsRepo as any,
    inspectionsRepo as any,
    refundsRepo as any,
    dataSource,
    audit as any,
    webhooks as any,
  );

  it('creates a return request with line items and defaults status to requested', async () => {
    returnsRepo.count = jest.fn().mockResolvedValue(0);
    returnsRepo.create = jest.fn((v: any) => ({ id: 'ret-1', ...v }));
    returnsRepo.save = jest.fn(async (v: any) => v);
    dataSource.transaction = jest.fn(async (cb: any) => cb({
      getRepository: () => makeRepo(),
    }));

    const res = await service.createReturn(actor, {
      order_ref: 'PO-1001',
      customer_name: 'Ramesh Kumar',
      customer_email: 'ramesh@example.com',
      reason: 'damaged',
      description: 'Item arrived damaged',
      total_amount: 5000,
      refund_amount: 5000,
      restocking_fee: 0,
      refund_method: 'original_payment',
      line_items: [
        {
          sku: 'SKU-001',
          product_name: 'Widget',
          quantity: 2,
          unit_price: 2500,
          reason: 'damaged',
          condition: 'pending',
          photos: [],
        },
      ],
    });

    expect(res.status).toBe('requested');
    expect(res.return_number).toMatch(/^RMA-/);
    expect(res.line_items.length).toBe(1);
    expect(res.customer_name).toBe('Ramesh Kumar');
    expect(audit.log).toHaveBeenCalled();
    expect(webhooks.dispatchEvent).toHaveBeenCalled();
  });

  it('approves a requested return', async () => {
    const ret = { id: 'ret-1', status: 'requested', ...makeRepo().create({}) } as any;
    returnsRepo.findOne = jest.fn().mockResolvedValue(ret);
    returnsRepo.save = jest.fn(async (v: any) => v);

    const res = await service.approveReturn(actor, 'ret-1', {});
    expect(res.status).toBe('approved');
    expect(res.approved_at).toBeTruthy();
    expect(res.approved_by).toBe('user-1');
  });

  it('rejects a return with reason', async () => {
    const ret = { id: 'ret-1', status: 'requested', ...makeRepo().create({}) } as any;
    returnsRepo.findOne = jest.fn().mockResolvedValue(ret);
    returnsRepo.save = jest.fn(async (v: any) => v);

    const res = await service.rejectReturn(actor, 'ret-1', { rejection_reason: 'Outside return window' });
    expect(res.status).toBe('rejected');
    expect(res.rejection_reason).toBe('Outside return window');
  });

  it('schedules a pickup for an approved return', async () => {
    const ret = { id: 'ret-1', status: 'approved', ...makeRepo().create({}) } as any;
    returnsRepo.findOne = jest.fn().mockResolvedValue(ret);
    pickupsRepo.findOne = jest.fn().mockResolvedValue(null);
    pickupsRepo.count = jest.fn().mockResolvedValue(0);
    pickupsRepo.create = jest.fn((v: any) => ({ ...v }));
    pickupsRepo.save = jest.fn(async (v: any) => v);
    returnsRepo.save = jest.fn(async (v: any) => v);
    dataSource.transaction = jest.fn(async (cb: any) => cb(makeRepo()));

    const future = new Date(Date.now() + 86_400_000).toISOString();
    dataSource.transaction = jest.fn(async (cb: any) =>
      cb({
        getRepository: (entity: any) => (entity === RmaPickup ? pickupsRepo : returnsRepo),
      }),
    );
    const res = await service.schedulePickup(actor, 'ret-1', { scheduled_at: future });
    expect(res.pickup.status).toBe('scheduled');
    expect(res.return.status).toBe('pickup_scheduled');
  });

  it('rejects pickup scheduling for non-approved returns', async () => {
    const ret = { id: 'ret-1', status: 'requested', ...makeRepo().create({}) } as any;
    returnsRepo.findOne = jest.fn().mockResolvedValue(ret);

    await expect(service.schedulePickup(actor, 'ret-1', { scheduled_at: new Date(Date.now() + 86_400_000).toISOString() }))
      .rejects.toThrow(ConflictException);
  });

  it('transitions a pickup to picked_up and updates return to in_transit', async () => {
    const pickup = { id: 'p-1', status: 'scheduled', return_id: 'ret-1', ...makeRepo().create({}) } as any;
    pickupsRepo.findOne = jest.fn().mockResolvedValue(pickup);
    pickupsRepo.save = jest.fn(async (v: any) => v);

    const ret = { id: 'ret-1', status: 'pickup_scheduled', ...makeRepo().create({}) } as any;
    returnsRepo.findOne = jest.fn().mockResolvedValue(ret);
    returnsRepo.save = jest.fn(async (v: any) => v);
    dataSource.transaction = jest.fn(async (cb: any) =>
      cb({
        getRepository: (entity: any) => (entity === RmaPickup ? pickupsRepo : returnsRepo),
      }),
    );

    const res = await service.transitionPickup(actor, 'p-1', 'picked_up');
    expect(res.status).toBe('picked_up');
    expect(res.picked_up_at).toBeTruthy();
  });

  it('receives a return in transit', async () => {
    const ret = { id: 'ret-1', status: 'in_transit', ...makeRepo().create({}) } as any;
    returnsRepo.findOne = jest.fn().mockResolvedValue(ret);
    returnsRepo.save = jest.fn(async (v: any) => v);

    const res = await service.receiveReturn(actor, 'ret-1', {});
    expect(res.status).toBe('received');
    expect(res.received_at).toBeTruthy();
  });

  it('inspects a received return', async () => {
    const ret = { id: 'ret-1', status: 'received', ...makeRepo().create({}) } as any;
    returnsRepo.findOne = jest.fn().mockResolvedValue(ret);
    returnsRepo.save = jest.fn(async (v: any) => v);
    inspectionsRepo.create = jest.fn((v: any) => ({ ...v }));
    inspectionsRepo.save = jest.fn(async (v: any) => v);
    dataSource.transaction = jest.fn(async (cb: any) =>
      cb({
        getRepository: (entity: any) => (entity === RmaReturn ? returnsRepo : inspectionsRepo),
      }),
    );

    const res = await service.inspectReturn(actor, 'ret-1', {
      result: 'fail',
      findings: 'Screen cracked',
      recommended_action: 'Refund customer',
      estimated_repair_cost: 0,
      requires_repair: false,
      can_restock: false,
    });
    expect(res.inspection.result).toBe('fail');
    expect(res.return.status).toBe('inspected');
  });

  it('processes a refund for an inspected return', async () => {
    const ret = { id: 'ret-1', status: 'inspected', total_amount: 5000, refund_amount: 0, ...makeRepo().create({}) } as any;
    returnsRepo.findOne = jest.fn().mockResolvedValue(ret);
    returnsRepo.save = jest.fn(async (v: any) => v);
    refundsRepo.findOne = jest.fn().mockResolvedValue(null);
    refundsRepo.count = jest.fn().mockResolvedValue(0);
    refundsRepo.create = jest.fn((v: any) => ({ ...v }));
    refundsRepo.save = jest.fn(async (v: any) => v);
    dataSource.transaction = jest.fn(async (cb: any) =>
      cb({
        getRepository: (entity: any) => (entity === RmaReturn ? returnsRepo : refundsRepo),
      }),
    );

    const res = await service.processRefund(actor, 'ret-1', { amount: 5000 });
    expect(res.refund.status).toBe('completed');
    expect(res.return.status).toBe('refunded');
  });

  it('restocks an inspected return', async () => {
    const ret = { id: 'ret-1', status: 'inspected', ...makeRepo().create({}) } as any;
    returnsRepo.findOne = jest.fn().mockResolvedValue(ret);
    returnsRepo.save = jest.fn(async (v: any) => v);
    linesRepo.find = jest.fn().mockResolvedValue([
      { id: 'line-1', restocked: false, ...makeRepo().create({}) },
    ]);
    linesRepo.save = jest.fn(async (v: any) => v);
    dataSource.transaction = jest.fn(async (cb: any) =>
      cb({
        getRepository: (entity: any) => (entity === RmaReturnLine ? linesRepo : returnsRepo),
      }),
    );

    const res = await service.restockReturn(actor, 'ret-1', {});
    expect(res.status).toBe('restocked');
  });

  it('closes a refunded return', async () => {
    const ret = { id: 'ret-1', status: 'refunded', ...makeRepo().create({}) } as any;
    returnsRepo.findOne = jest.fn().mockResolvedValue(ret);
    returnsRepo.save = jest.fn(async (v: any) => v);

    const res = await service.closeReturn(actor, 'ret-1');
    expect(res.status).toBe('closed');
    expect(res.closed_at).toBeTruthy();
  });

  it('returns a summary with counts by status', async () => {
    returnsRepo.find = jest.fn().mockResolvedValue([
      { status: 'requested', total_amount: 1000, refund_amount: 0, received_at: null, refunded_at: null },
      { status: 'approved', total_amount: 2000, refund_amount: 0, received_at: null, refunded_at: null },
    ] as any);

    const summary = await service.getSummary('org-1');
    expect(summary.total_returns).toBe(2);
    expect(summary.by_status.requested).toBe(1);
    expect(summary.by_status.approved).toBe(1);
    expect(summary.pending_approvals).toBe(1);
  });

  it('throws NotFound for missing return', async () => {
    returnsRepo.findOne = jest.fn().mockResolvedValue(null);
    await expect(service.getReturn('org-1', 'missing')).rejects.toThrow(NotFoundException);
  });
});
