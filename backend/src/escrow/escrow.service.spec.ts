import { BadRequestException, ConflictException, NotFoundException } from '@nestjs/common';
import { EscrowService } from './escrow.service';

const ORG = 'org-1';
const PO_ID = '3f0a4c1e-9a2b-4c3d-8e5f-1a2b3c4d5e6f';
const MILESTONE_ID = '9b8a7c6d-5e4f-4a3b-9c8d-7e6f5a4b3c2d';
const OTHER_ORG_PO = '1c2d3e4f-5a6b-4c7d-8e9f-0a1b2c3d4e5f';

const actor = { id: 'user-1', organization_id: ORG };

const makeRepo = () => ({
  find: jest.fn().mockResolvedValue([]),
  findOne: jest.fn().mockResolvedValue(null),
  findAndCount: jest.fn().mockResolvedValue([[], 0]),
  count: jest.fn().mockResolvedValue(0),
  create: jest.fn((value: any) => ({ id: 'created-1', ...value })),
  save: jest.fn(async (value: any) => (Array.isArray(value) ? value : { id: value.id || 'created-1', ...value })),
  delete: jest.fn().mockResolvedValue({ affected: 0 }),
  createQueryBuilder: jest.fn(() => ({
    where: jest.fn().mockReturnThis(),
    andWhere: jest.fn().mockReturnThis(),
    orderBy: jest.fn().mockReturnThis(),
    getMany: jest.fn().mockResolvedValue([]),
  })),
});

const makeMilestone = (overrides: Record<string, any> = {}) => ({
  id: MILESTONE_ID,
  organization_id: ORG,
  purchase_order_id: PO_ID,
  po_number: 'PO-2026-0001',
  supplier_name: 'Acme Steel',
  sequence: 1,
  name: 'Advance payment',
  description: '',
  release_rule: 'manual',
  amount: 40000,
  currency: 'INR',
  due_date: null,
  status: 'pending',
  evidence_reference: null,
  funded_at: null,
  released_at: null,
  released_by: null,
  release_note: null,
  created_by: null,
  version: 1,
  created_at: new Date(),
  updated_at: new Date(),
  ...overrides,
});

const makePo = (overrides: Record<string, any> = {}) => ({
  id: PO_ID,
  organization_id: ORG,
  po_number: 'PO-2026-0001',
  supplier_name: 'Acme Steel',
  status: 'acknowledged',
  total_amount: 100000,
  currency: 'INR',
  ...overrides,
});

function buildService(options: {
  po?: any;
  milestone?: any;
  milestones?: any[];
  transactionImpl?: (fn: any) => Promise<any>;
} = {}) {
  const milestoneRepo = makeRepo();
  const movementRepo = makeRepo();
  const poRepo = makeRepo();
  const paymentRepo = makeRepo();

  poRepo.findOne.mockImplementation(async () => options.po ?? null);
  milestoneRepo.findOne.mockImplementation(async () => options.milestone ?? null);
  milestoneRepo.find.mockImplementation(async () => options.milestones ?? []);

  const dataSource = {
    transaction:
      options.transactionImpl ??
      (async (fn: any) =>
        fn({
          getRepository: (entity: any) => {
            if (entity.name === 'EscrowMilestone') return milestoneRepo;
            if (entity.name === 'EscrowMovement') return movementRepo;
            if (entity.name === 'PaymentTransaction') return paymentRepo;
            throw new Error(`Unexpected repository ${entity.name}`);
          },
        })),
  };

  const webhooks = { dispatchEvent: jest.fn().mockResolvedValue(undefined) };
  const audit = { log: jest.fn().mockResolvedValue(undefined) };

  const service = new EscrowService(
    milestoneRepo as any,
    movementRepo as any,
    poRepo as any,
    paymentRepo as any,
    dataSource as any,
    audit as any,
    webhooks as any,
  );

  return { service, milestoneRepo, movementRepo, poRepo, paymentRepo, webhooks, audit };
}

describe('EscrowService', () => {
  describe('createSchedule', () => {
    it('converts a percent split into milestone amounts against the PO total', async () => {
      const { service, milestoneRepo } = buildService({ po: makePo() });

      const schedule = await service.createSchedule(actor, {
        purchase_order_id: PO_ID,
        items: [
          { name: 'Advance', percent: 30, release_rule: 'manual' },
          { name: 'On delivery', percent: 70, release_rule: 'on_receipt', due_date: '2026-06-30' },
        ],
      });

      expect(schedule).toHaveLength(2);
      const created = milestoneRepo.create.mock.calls.map((c: any[]) => c[0]);
      expect(created.map((m: any) => m.amount)).toEqual([30000, 70000]);
      expect(created.map((m: any) => m.sequence)).toEqual([1, 2]);
      expect(created.every((m: any) => m.po_number === 'PO-2026-0001')).toBe(true);
      expect(created[1].due_date).toBe('2026-06-30');
    });

    it('rejects a percent split that does not total 100%', async () => {
      const { service } = buildService({ po: makePo() });

      await expect(
        service.createSchedule(actor, {
          purchase_order_id: PO_ID,
          items: [
            { name: 'Advance', percent: 30, release_rule: 'manual' },
            { name: 'On delivery', percent: 60, release_rule: 'manual' },
          ],
        }),
      ).rejects.toThrow(BadRequestException);
    });

    it('rejects an amount split that exceeds the purchase order total', async () => {
      const { service } = buildService({ po: makePo({ total_amount: 100000 }) });

      await expect(
        service.createSchedule(actor, {
          purchase_order_id: PO_ID,
          items: [
            { name: 'Advance', amount: 80000, release_rule: 'manual' },
            { name: 'Balance', amount: 30000, release_rule: 'manual' },
          ],
        }),
      ).rejects.toThrow(/exceeds the purchase order total/);
    });

    it('accepts an amount split that stays within the purchase order total', async () => {
      const { service, milestoneRepo } = buildService({ po: makePo({ total_amount: 100000 }) });

      const schedule = await service.createSchedule(actor, {
        purchase_order_id: PO_ID,
        items: [
          { name: 'Advance', amount: 25000.555, release_rule: 'percent' },
          { name: 'Balance', amount: 60000, release_rule: 'manual' },
        ],
      });

      const created = milestoneRepo.create.mock.calls.map((c: any[]) => c[0]);
      expect(created.map((m: any) => m.amount)).toEqual([25000.56, 60000]);
      expect(schedule).toHaveLength(2);
    });

    it('rejects a duplicate schedule unless replace is requested', async () => {
      const { service, milestoneRepo } = buildService({
        po: makePo(),
        milestones: [makeMilestone({ status: 'pending' })],
      });

      await expect(
        service.createSchedule(actor, {
          purchase_order_id: PO_ID,
          items: [{ name: 'Advance', percent: 100, release_rule: 'manual' }],
        }),
      ).rejects.toThrow(ConflictException);

      // With replace=true the untouched rows are removed and re-inserted.
      await service.createSchedule(actor, {
        purchase_order_id: PO_ID,
        replace: true,
        items: [{ name: 'Advance', percent: 100, release_rule: 'manual' }],
      });
      expect(milestoneRepo.delete).toHaveBeenCalledWith({
        organization_id: ORG,
        purchase_order_id: PO_ID,
      });
    });

    it('refuses to replace a schedule that already holds money', async () => {
      const { service } = buildService({
        po: makePo(),
        milestones: [makeMilestone({ status: 'funded' })],
      });

      await expect(
        service.createSchedule(actor, {
          purchase_order_id: PO_ID,
          replace: true,
          items: [{ name: 'Advance', percent: 100, release_rule: 'manual' }],
        }),
      ).rejects.toThrow(/funded/);
    });

    it('rejects a purchase order belonging to another organization', async () => {
      const { service } = buildService({ po: null });

      await expect(
        service.createSchedule(actor, {
          purchase_order_id: OTHER_ORG_PO,
          items: [{ name: 'Advance', percent: 100, release_rule: 'manual' }],
        }),
      ).rejects.toThrow(NotFoundException);
    });

    it('rejects escrow scheduling on a terminal purchase order', async () => {
      const { service } = buildService({ po: makePo({ status: 'cancelled' }) });

      await expect(
        service.createSchedule(actor, {
          purchase_order_id: PO_ID,
          items: [{ name: 'Advance', percent: 100, release_rule: 'manual' }],
        }),
      ).rejects.toThrow(ConflictException);
    });
  });

  describe('milestone transitions', () => {
    it('funds a pending milestone, writing both a ledger movement and a payment transaction', async () => {
      const milestone = makeMilestone();
      const { service, milestoneRepo, movementRepo, paymentRepo, webhooks } = buildService({
        milestone,
      });

      const result = await service.fundMilestone(actor, MILESTONE_ID, {
        payment_method: 'neft',
        reference: 'BANK-REF-1',
        note: 'Advance released to escrow',
      });

      expect(milestoneRepo.save).toHaveBeenCalledWith(
        expect.objectContaining({ status: 'funded', version: 2 }),
      );
      const movement = movementRepo.create.mock.calls[0][0];
      expect(movement.movement_type).toBe('fund');
      expect(movement.amount).toBe(40000);
      expect(movement.payment_method).toBe('neft');
      expect(movement.payment_transaction_id).toBe('created-1');

      const payment = paymentRepo.create.mock.calls[0][0];
      expect(payment.transaction_type).toBe('payment');
      expect(payment.payment_method).toBe('escrow');
      expect(payment.status).toBe('completed');
      expect(payment.po_id).toBe(PO_ID);
      expect(payment.transaction_reference).toMatch(/^ESCROW-/);
      expect(payment.amount).toBe(40000);

      expect(webhooks.dispatchEvent).toHaveBeenCalledWith(
        ORG,
        'escrow.milestone_funded',
        expect.objectContaining({ milestone_id: MILESTONE_ID, status: 'funded' }),
      );
      expect(result.milestone.funded_at).toBeInstanceOf(Date);
    });

    it('refuses to fund a milestone that is not pending', async () => {
      const { service } = buildService({
        milestone: makeMilestone({ status: 'held', funded_at: new Date() }),
      });

      await expect(
        service.fundMilestone(actor, MILESTONE_ID, {}),
      ).rejects.toThrow(ConflictException);
    });

    it('requires evidence to release an on_receipt milestone', async () => {
      const { service, movementRepo, paymentRepo } = buildService({
        milestone: makeMilestone({ status: 'funded', funded_at: new Date(), release_rule: 'on_receipt' }),
      });

      await expect(
        service.releaseMilestone(actor, MILESTONE_ID, { note: 'goods received' }),
      ).rejects.toThrow(/evidence_reference/);

      const released = await service.releaseMilestone(actor, MILESTONE_ID, {
        evidence_reference: 'GRN-2026-0912',
      });
      expect(released.milestone.status).toBe('released');
      expect(released.milestone.evidence_reference).toBe('GRN-2026-0912');

      const movement = movementRepo.create.mock.calls[0][0];
      expect(movement.movement_type).toBe('release');
      expect(movement.reference).toBe('GRN-2026-0912');

      const payment = paymentRepo.create.mock.calls[0][0];
      expect(payment.transaction_type).toBe('payment');
      expect(payment.reference).toBe('GRN-2026-0912');
      expect(payment.transaction_reference).toMatch(/^ESCROW-REL-/);
    });

    it('rejects releasing a milestone that is not funded', async () => {
      const { service } = buildService({ milestone: makeMilestone({ status: 'pending' }) });

      await expect(
        service.releaseMilestone(actor, MILESTONE_ID, {}),
      ).rejects.toThrow(ConflictException);
    });

    it('rejects refunding a milestone that never entered escrow', async () => {
      const { service, paymentRepo } = buildService({
        milestone: makeMilestone({ status: 'pending' }),
      });

      await expect(
        service.refundMilestone(actor, MILESTONE_ID, { reason: 'order cancelled' }),
      ).rejects.toThrow(BadRequestException);
      expect(paymentRepo.save).not.toHaveBeenCalled();
    });

    it('refunds funded escrow and records a refund transaction', async () => {
      const moneyMoving = makeMilestone({ status: 'funded', funded_at: new Date() });
      const { service, milestoneRepo, movementRepo, paymentRepo, webhooks } = buildService({
        milestone: moneyMoving,
      });

      const result = await service.refundMilestone(actor, MILESTONE_ID, {
        reason: 'Supplier failed the quality inspection',
      });

      expect(milestoneRepo.save).toHaveBeenCalledWith(
        expect.objectContaining({ status: 'refunded' }),
      );
      const movement = movementRepo.create.mock.calls[0][0];
      expect(movement.movement_type).toBe('refund');
      expect(movement.amount).toBe(40000);
      const payment = paymentRepo.create.mock.calls[0][0];
      expect(payment.transaction_type).toBe('refund');
      expect(payment.status).toBe('completed');
      expect(webhooks.dispatchEvent).toHaveBeenCalledWith(
        ORG,
        'escrow.milestone_refunded',
        expect.objectContaining({ status: 'refunded' }),
      );
      expect(result.milestone.release_note).toBe('Supplier failed the quality inspection');
    });

    it('round-trips hold and unhold back to funded', async () => {
      const moneyMoving = makeMilestone({ status: 'funded', funded_at: new Date() });
      const { service, movementRepo } = buildService({ milestone: moneyMoving });

      const held = await service.holdMilestone(actor, MILESTONE_ID, {
        reason: 'Quality NCR opened on lot 4',
      });
      expect(held.milestone.status).toBe('held');
      const holdMovement = movementRepo.create.mock.calls[0][0];
      expect(holdMovement.movement_type).toBe('hold');
      expect(holdMovement.amount).toBe(0);
      expect(holdMovement.note).toBe('Quality NCR opened on lot 4');

      const unheld = await service.unholdMilestone(actor, MILESTONE_ID);
      expect(unheld.milestone.status).toBe('funded');
      const unholdMovement = movementRepo.create.mock.calls[1][0];
      expect(unholdMovement.movement_type).toBe('unhold');
      expect(unholdMovement.amount).toBe(0);
    });

    it('restores a pre-funding hold to pending instead of inventing funds', async () => {
      const { service } = buildService({ milestone: makeMilestone({ status: 'pending' }) });

      const held = await service.holdMilestone(actor, MILESTONE_ID, {
        reason: 'Awaiting supplier documents',
      });
      expect(held.milestone.status).toBe('held');

      const unheld = await service.unholdMilestone(actor, MILESTONE_ID);
      expect(unheld.milestone.status).toBe('pending');
    });

    it('rejects unholding a milestone that is not on hold', async () => {
      const { service } = buildService({
        milestone: makeMilestone({ status: 'funded', funded_at: new Date() }),
      });

      await expect(service.unholdMilestone(actor, MILESTONE_ID)).rejects.toThrow(
        ConflictException,
      );
    });

    it('returns 404 for a milestone outside the organization', async () => {
      const { service } = buildService({ milestone: null });

      await expect(service.fundMilestone(actor, MILESTONE_ID, {})).rejects.toThrow(
        NotFoundException,
      );
    });
  });

  describe('reads', () => {
    it('summarises escrow totals, exposure and overdue releases', async () => {
      const past = '2020-01-01';
      const { service } = buildService({
        milestones: [
          makeMilestone({ id: 'm1', status: 'funded', amount: 30000, due_date: past }),
          makeMilestone({ id: 'm2', status: 'held', amount: 20000 }),
          makeMilestone({ id: 'm3', status: 'released', amount: 50000, released_at: new Date() }),
          makeMilestone({ id: 'm4', status: 'refunded', amount: 10000 }),
          makeMilestone({ id: 'm5', status: 'pending', amount: 15000 }),
        ],
      });

      const summary = await service.getSummary(ORG);

      expect(summary.totals).toEqual({
        funded: 30000,
        held: 20000,
        released: 50000,
        refunded: 10000,
        pending_count: 1,
        awaiting_release_count: 1,
      });
      expect(summary.overdue_release).toEqual({ count: 1, amount: 30000 });
      expect(summary.milestones_released_30d).toEqual({ count: 1, amount: 50000 });
      expect(summary.exposure_by_po).toHaveLength(1);
      expect(summary.exposure_by_po[0].amount).toBe(50000);
      expect(summary.exposure_by_po[0].milestone_count).toBe(2);
    });

    it('flags milestones that are overdue or breached against their due date', async () => {
      const { service } = buildService({
        milestones: [
          makeMilestone({ id: 'm1', status: 'funded', due_date: '2020-01-01' }),
          makeMilestone({ id: 'm2', status: 'pending', due_date: '2020-01-01' }),
          makeMilestone({ id: 'm3', status: 'pending', due_date: '2999-01-01' }),
        ],
      });
      service.milestoneRepo.findAndCount = jest
        .fn()
        .mockResolvedValue([
          [
            makeMilestone({ id: 'm1', status: 'funded', due_date: '2020-01-01' }),
            makeMilestone({ id: 'm2', status: 'pending', due_date: '2020-01-01' }),
            makeMilestone({ id: 'm3', status: 'pending', due_date: '2999-01-01' }),
          ],
          3,
        ]) as any;

      const page = await service.listMilestones(ORG);

      expect(page.data[0].is_overdue).toBe(true);
      expect(page.data[1].is_breach).toBe(true);
      expect(page.data[1].is_overdue).toBe(false);
      expect(page.data[2].is_overdue).toBe(false);
      expect(page.data[2].is_breach).toBe(false);
      expect(page.meta.total).toBe(3);
    });

    it('returns the schedule, ledger and totals for a purchase order', async () => {
      const { service } = buildService({
        po: makePo(),
        milestones: [makeMilestone({ status: 'funded', funded_at: new Date() })],
      });
      service.movementRepo.find = jest
        .fn()
        .mockResolvedValue([
          {
            id: 'mov-1',
            organization_id: ORG,
            milestone_id: MILESTONE_ID,
            movement_type: 'fund',
            amount: 40000,
            currency: 'INR',
            payment_method: 'escrow',
            reference: null,
            note: 'funded',
            recorded_by: 'user-1',
            payment_transaction_id: null,
            created_at: new Date(),
          },
        ]) as any;

      const schedule = await service.getSchedule(ORG, PO_ID);

      expect(schedule.po.po_number).toBe('PO-2026-0001');
      expect(schedule.po.total_amount).toBe(100000);
      expect(schedule.milestones).toHaveLength(1);
      expect(schedule.movements).toHaveLength(1);
      expect(schedule.totals.funded).toBe(40000);
      expect(schedule.totals.scheduled).toBe(40000);
    });

    it('joins ledger movements to their milestone and linked payment transaction', async () => {
      const { service, paymentRepo } = buildService({ po: makePo() });
      paymentRepo.find = jest.fn().mockResolvedValue([
        {
          id: 'pay-1',
          organization_id: ORG,
          transaction_reference: 'ESCROW-9B8A7C6D',
          status: 'completed',
          payment_date: new Date(),
        },
      ]) as any;
      service.milestoneRepo.find = jest.fn().mockImplementation(async (opts: any) => {
        if (opts?.where?.purchase_order_id) return [makeMilestone()];
        return [makeMilestone()];
      }) as any;
      service.movementRepo.find = jest.fn().mockResolvedValue([
        {
          id: 'mov-1',
          organization_id: ORG,
          milestone_id: MILESTONE_ID,
          movement_type: 'fund',
          amount: 40000,
          currency: 'INR',
          payment_method: 'escrow',
          reference: null,
          note: 'funded',
          recorded_by: 'user-1',
          payment_transaction_id: 'pay-1',
          created_at: new Date(),
        },
      ]) as any;

      const rows = await service.listMovements(ORG, { po_id: PO_ID });

      expect(rows).toHaveLength(1);
      expect(rows[0].milestone_name).toBe('Advance payment');
      expect(rows[0].po_number).toBe('PO-2026-0001');
      expect(rows[0].payment?.transaction_reference).toBe('ESCROW-9B8A7C6D');
    });

    it('returns an empty ledger when the purchase order has no milestones', async () => {
      const { service } = buildService({ milestones: [] });

      await expect(service.listMovements(ORG, { po_id: PO_ID })).resolves.toEqual([]);
      expect(service.movementRepo.find).not.toHaveBeenCalled();
    });

    it('returns 404 when the schedule belongs to another organization', async () => {
      const { service } = buildService({ po: null });

      await expect(service.getSchedule(ORG, OTHER_ORG_PO)).rejects.toThrow(
        NotFoundException,
      );
    });
  });
});