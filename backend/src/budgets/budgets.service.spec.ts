import { BadRequestException, ConflictException, NotFoundException } from '@nestjs/common';
import { BudgetsService, defaultPeriodWindow } from './budgets.service';
import { SpendBudget } from './entities/spend-budget.entity';

describe('BudgetsService', () => {
  const actor = {
    id: 'user-1',
    organization_id: 'org-1',
    first_name: 'Asha',
    email: 'asha@example.com',
  };

  const audit = { log: jest.fn().mockResolvedValue(undefined) };
  const operations = { create: jest.fn().mockResolvedValue(undefined) };
  const webhooks = { dispatchEvent: jest.fn().mockResolvedValue(undefined) };

  const makeRepo = () => {
    const rows = new Map<string, any>();
    const repo = {
      create: jest.fn((value: any) => ({ id: undefined, version: 1, ...value })),
      save: jest.fn(async (value: any) => {
        const row = Array.isArray(value)
          ? value.map((v) => ({ ...v, id: v.id || `id-${rows.size + 1}` }))
          : { ...value, id: value.id || `id-${rows.size + 1}` };
        if (Array.isArray(row)) row.forEach((r) => rows.set(r.id, r));
        else rows.set(row.id, row);
        return row;
      }),
      findOne: jest.fn(async (opts: any) => {
        const where = typeof opts === 'string' ? { id: opts } : opts?.where || {};
        const id = where.id;
        if (id) {
          const row = rows.get(id);
          if (row && where.organization_id && row.organization_id !== where.organization_id) {
            return null;
          }
          return row || null;
        }
        for (const row of rows.values()) {
          if (
            Object.entries(where).every(([key, value]) => (row as any)[key] === value)
          ) {
            return row;
          }
        }
        return null;
      }),
      find: jest.fn(async (opts?: any) => {
        const where = opts?.where || {};
        return Array.from(rows.values()).filter((row) =>
          Object.entries(where).every(([key, value]) => (row as any)[key] === value),
        );
      }),
      delete: jest.fn(async (criteria: any) => {
        for (const [id, row] of rows.entries()) {
          const matches = Object.entries(criteria).every(
            ([key, value]) => (row as any)[key] === value,
          );
          if (matches) rows.delete(id);
        }
      }),
      createQueryBuilder: jest.fn(() => {
        const filters: any[] = [];
        const qb = {
          where: jest.fn((_alias: string, params: any) => {
            filters.push(['where', params]);
            return qb;
          }),
          andWhere: jest.fn((_clause: string, params: any) => {
            filters.push(['andWhere', params]);
            return qb;
          }),
          orderBy: jest.fn().mockReturnThis(),
          addOrderBy: jest.fn().mockReturnThis(),
          skip: jest.fn().mockReturnThis(),
          take: jest.fn().mockReturnThis(),
          getCount: jest.fn(async () => rows.size),
          getMany: jest.fn(async () => Array.from(rows.values())),
          getManyAndCount: jest.fn(async () => [Array.from(rows.values()), rows.size]),
          __filters: filters,
        };
        return qb;
      }),
    };
    (repo as any).__rows = rows;
    return repo;
  };

  const build = (
    budgetRepo = makeRepo(),
    snapshotRepo = makeRepo(),
    poRepo = makeRepo(),
    invoiceRepo = makeRepo(),
  ) =>
    new BudgetsService(
      budgetRepo as unknown as any,
      snapshotRepo as unknown as any,
      poRepo as unknown as any,
      invoiceRepo as unknown as any,
      audit as any,
      operations as any,
      webhooks as any,
    );

  const seedPo = (repo: any, values: Record<string, any>) => {
    const row = { id: `po-${repo.__rows.size + 1}`, ...values };
    repo.__rows.set(row.id, row);
    return row;
  };

  const seedInvoice = (repo: any, values: Record<string, any>) => {
    const row = { id: `inv-${repo.__rows.size + 1}`, ...values };
    repo.__rows.set(row.id, row);
    return row;
  };

  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('computes utilization from commitments and invoices', async () => {
    const budgetRepo = makeRepo();
    const poRepo = makeRepo();
    const invoiceRepo = makeRepo();
    const service = build(budgetRepo, makeRepo(), poRepo, invoiceRepo);

    const start = new Date(Date.UTC(2026, 0, 1)).toISOString().slice(0, 10);
    const end = new Date(Date.UTC(2026, 11, 31)).toISOString().slice(0, 10);
    const budget = await service.createBudget(actor, {
      name: 'Raw materials 2026',
      scope_type: 'category',
      scope_value: 'raw_material',
      period_type: 'custom',
      period_start: start,
      period_end: end,
      limit_amount: 100000,
    });

    seedPo(poRepo, {
      organization_id: 'org-1',
      po_number: 'PO-1',
      status: 'acknowledged',
      total_amount: 30000,
      category: 'raw_material',
      supplier_name: 'Acme Steel',
      supplier_id: null,
      department: 'production',
      created_at: new Date(Date.UTC(2026, 1, 10)),
    });
    seedPo(poRepo, {
      organization_id: 'org-1',
      po_number: 'PO-2',
      status: 'acknowledged',
      total_amount: 50000,
      category: 'packaging',
      supplier_name: 'PackCo',
      created_at: new Date(Date.UTC(2026, 1, 11)),
    });
    seedInvoice(invoiceRepo, {
      organization_id: 'org-1',
      invoice_number: 'INV-1',
      type: 'standard',
      status: 'issued',
      total_amount: 20000,
      amount_paid: 0,
      supplier_name: 'Acme Steel',
      invoice_date: '2026-02-14',
      po_id: 'po-1',
    });

    const detail = await service.getBudget('org-1', budget.id);
    expect(detail.utilization.committed_amount).toBe(30000);
    expect(detail.utilization.invoiced_amount).toBe(20000);
    expect(detail.utilization.consumed_amount).toBe(50000);
    expect(detail.utilization.utilization_pct).toBe(50);
    expect(detail.utilization.remaining_amount).toBe(50000);
    // The packaging order must not leak into a category-scoped budget.
    expect(detail.contributing_orders).toHaveLength(1);
    expect(detail.contributing_orders[0].po_number).toBe('PO-1');
  });

  it('raises a breach alert once and creates an Operations task', async () => {
    const budgetRepo = makeRepo();
    const poRepo = makeRepo();
    const service = build(budgetRepo, makeRepo(), poRepo, makeRepo());
    const start = new Date(Date.UTC(2026, 0, 1)).toISOString().slice(0, 10);
    const end = new Date(Date.UTC(2026, 11, 31)).toISOString().slice(0, 10);
    const budget = await service.createBudget(actor, {
      name: 'Logistics',
      scope_type: 'total',
      period_type: 'custom',
      period_start: start,
      period_end: end,
      limit_amount: 1000,
      alert_threshold_pct: 10,
    });
    seedPo(poRepo, {
      organization_id: 'org-1',
      po_number: 'PO-L1',
      status: 'acknowledged',
      total_amount: 500,
      category: 'logistics',
      supplier_name: 'FastFreight',
      created_at: new Date(),
    });

    const first = await service.evaluateBreaches('org-1', actor);
    expect(first).toBe(1);
    const second = await service.evaluateBreaches('org-1', actor);
    expect(second).toBe(0);
    expect(webhooks.dispatchEvent).toHaveBeenCalledWith(
      'org-1',
      'budget.threshold_reached',
      expect.objectContaining({ budget_number: budget.budget_number }),
    );
    expect(operations.create).toHaveBeenCalled();
  });

  it('rejects overlapping total budgets and invalid periods', async () => {
    const service = build();
    const start = new Date(Date.UTC(2026, 0, 1)).toISOString().slice(0, 10);
    const end = new Date(Date.UTC(2026, 11, 31)).toISOString().slice(0, 10);
    await service.createBudget(actor, {
      name: 'Total ceiling',
      scope_type: 'total',
      period_type: 'custom',
      period_start: start,
      period_end: end,
      limit_amount: 500000,
    });
    await expect(
      service.createBudget(actor, {
        name: 'Second total',
        scope_type: 'total',
        period_type: 'custom',
        period_start: start,
        period_end: end,
        limit_amount: 600000,
      }),
    ).rejects.toThrow(ConflictException);

    await expect(
      service.createBudget(actor, {
        name: 'Backwards period',
        scope_type: 'category',
        scope_value: 'raw_material',
        period_type: 'custom',
        period_start: '2026-05-01',
        period_end: '2026-04-01',
        limit_amount: 1000,
      }),
    ).rejects.toThrow(BadRequestException);
  });

  it('closes budgets and blocks edits afterwards', async () => {
    const service = build();
    const start = new Date(Date.UTC(2026, 0, 1)).toISOString().slice(0, 10);
    const end = new Date(Date.UTC(2026, 11, 31)).toISOString().slice(0, 10);
    const budget = await service.createBudget(actor, {
      name: 'Marketing',
      scope_type: 'department',
      scope_value: 'marketing',
      period_type: 'custom',
      period_start: start,
      period_end: end,
      limit_amount: 250000,
    });
    const closed = await service.closeBudget(actor, budget.id);
    expect(closed.status).toBe('closed');
    await expect(
      service.updateBudget(actor, budget.id, { limit_amount: 300000 }),
    ).rejects.toThrow(ConflictException);
  });

  it('keeps scoped reads inside the caller organization', async () => {
    const budgetRepo = makeRepo();
    budgetRepo.__rows.set('other', {
      id: 'other',
      organization_id: 'org-2',
      budget_number: 'BUD-00001',
    });
    const service = build(budgetRepo);
    await expect(service.getBudget('org-1', 'other')).rejects.toThrow(
      NotFoundException,
    );
  });

  it('snapshots utilization without duplicating a period', async () => {
    const budgetRepo = makeRepo();
    const snapshotRepo = makeRepo();
    const service = build(budgetRepo, snapshotRepo, makeRepo(), makeRepo());
    const start = new Date(Date.UTC(2026, 0, 1)).toISOString().slice(0, 10);
    const end = new Date(Date.UTC(2026, 11, 31)).toISOString().slice(0, 10);
    const budget = await service.createBudget(actor, {
      name: 'Capex tooling',
      scope_type: 'project',
      scope_value: 'line-3-upgrade',
      period_type: 'custom',
      period_start: start,
      period_end: end,
      limit_amount: 800000,
    });
    const firstRun = await service.snapshotBudgets(actor);
    const secondRun = await service.snapshotBudgets(actor);
    expect(firstRun.snapshotted).toBe(1);
    expect(secondRun.snapshotted).toBe(1);
    const snapshots = await service.listSnapshots('org-1', budget.id);
    expect(snapshots).toHaveLength(1);
    expect(snapshots[0].period_key).toBe(`${start}_${end}`);
  });

  it('builds spend breakdown buckets for budget planning', async () => {
    const poRepo = makeRepo();
    const service = build(makeRepo(), makeRepo(), poRepo, makeRepo());
    seedPo(poRepo, {
      organization_id: 'org-1',
      po_number: 'PO-9',
      status: 'closed',
      total_amount: 40000,
      category: 'raw_material',
      created_at: new Date(),
    });
    const breakdown = await service.getBreakdown('org-1', {
      dimension: 'category',
    });
    expect(breakdown.items[0].key).toBe('raw_material');
    expect(breakdown.items[0].order_value).toBe(40000);
    expect(breakdown.items[0].share_pct).toBe(100);
  });

  it('derives default monthly windows', () => {
    const window = defaultPeriodWindow('monthly', new Date(Date.UTC(2026, 10, 15)));
    expect(window.period_start).toBe('2026-11-01');
    expect(window.period_end).toBe('2026-11-30');
  });
});