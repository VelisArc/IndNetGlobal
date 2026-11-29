import { BadRequestException, ConflictException, NotFoundException } from '@nestjs/common';
import { ExpensesService } from './expenses.service';
import { ExpenseClaim, ExpenseItem, ExpensePolicy } from './entities/expense.entity';

describe('ExpensesService', () => {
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
      count: jest.fn(async (opts: any) => {
        const where = opts?.where || {};
        return Array.from(rows.values()).filter((row) =>
          Object.entries(where).every(([key, value]) => (row as any)[key] === value),
        ).length;
      }),
      delete: jest.fn(async (criteria: any) => {
        for (const [id, row] of rows.entries()) {
          const matches = Object.entries(criteria).every(
            ([key, value]) => (row as any)[key] === value,
          );
          if (matches) rows.delete(id);
        }
      }),
      createQueryBuilder: jest.fn(() => ({
        where: jest.fn().mockReturnThis(),
        andWhere: jest.fn().mockReturnThis(),
        orderBy: jest.fn().mockReturnThis(),
        addOrderBy: jest.fn().mockReturnThis(),
        skip: jest.fn().mockReturnThis(),
        take: jest.fn().mockReturnThis(),
        getCount: jest.fn(async () => rows.size),
        getMany: jest.fn(async () => Array.from(rows.values())),
        getManyAndCount: jest.fn(async () => [Array.from(rows.values()), rows.size]),
      })),
    };
    (repo as any).__rows = rows;
    return repo;
  };

  const build = (
    policyRepo = makeRepo(),
    claimRepo = makeRepo(),
    itemRepo = makeRepo(),
    userRepo = makeRepo(),
  ) =>
    new ExpensesService(
      policyRepo as unknown as any,
      claimRepo as unknown as any,
      itemRepo as unknown as any,
      userRepo as unknown as any,
      audit as any,
      operations as any,
      webhooks as any,
    );

  const seedUser = (repo: any, values: Record<string, any>) => {
    const row = { id: `user-${repo.__rows.size + 1}`, ...values };
    repo.__rows.set(row.id, row);
    return row;
  };

  const seedItem = (repo: any, values: Record<string, any>) => {
    const row = { id: `item-${repo.__rows.size + 1}`, ...values };
    repo.__rows.set(row.id, row);
    return row;
  };

  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('creates a policy per category and blocks duplicates', async () => {
    const service = build();
    const pol = await service.createPolicy(actor, {
      category: 'travel',
      limit_amount: 5000,
      limit_period: 'per_claim',
    });
    expect(pol.category).toBe('travel');
    expect(pol.policy_number).toMatch(/^EXP-POL-\d{5}$/);

    await expect(
      service.createPolicy(actor, { category: 'travel', limit_amount: 6000 }),
    ).rejects.toThrow(ConflictException);
  });

  it('updates policy limits and tracks versions', async () => {
    const service = build();
    const pol = await service.createPolicy(actor, {
      category: 'meals',
      limit_amount: 1000,
    });
    const updated = await service.updatePolicy(actor, pol.id, {
      limit_amount: 1500,
      auto_approve_below: 500,
    });
    expect(updated.limit_amount).toBe(1500);
    expect(updated.auto_approve_below).toBe(500);
    expect(updated.version).toBe(2);
  });

  it('builds a draft claim, adds items and enforces policy limits', async () => {
    const policyRepo = makeRepo();
    const claimRepo = makeRepo();
    const itemRepo = makeRepo();
    const service = build(policyRepo, claimRepo, itemRepo, makeRepo());

    await service.createPolicy(actor, {
      category: 'travel',
      limit_amount: 5000,
      limit_period: 'per_claim',
      requires_receipt: true,
    });

    const claim = await service.createClaim(actor, {
      title: 'Client visit Bangalore',
      purpose: 'Meet Acme Corp team',
    });

    const item = await service.addItem(actor, claim.id, {
      category: 'travel',
      description: 'Flight DEL-BLR return',
      merchant: 'IndiGo',
      amount: 4500,
      spent_at: '2026-11-25',
    });
    expect(item.policy_flag).toBe('within_policy');
    expect(item.policy_limit_amount).toBe(5000);

    // Over-limit items are accepted in draft but flagged; submitClaim rejects them.
    const overItem = await service.addItem(actor, claim.id, {
      category: 'travel',
      description: 'Hotel 2 nights',
      merchant: 'Taj',
      amount: 6000,
      spent_at: '2026-11-25',
    });
    expect(overItem.policy_flag).toBe('over_limit');

    await service.addItem(actor, claim.id, {
      category: 'travel',
      description: 'Hotel 1 night',
      merchant: 'Taj',
      amount: 500,
      spent_at: '2026-11-25',
    });

    const detail = await service.getClaimDetail('org-1', claim.id);
    expect(detail.claim.total_amount).toBe(11000);
    expect(detail.claim.item_count).toBe(3);
    const overCount = detail.items.filter((i) => i.policy_flag === 'over_limit').length;
    expect(overCount).toBe(1);

    await expect(service.submitClaim(actor, claim.id)).rejects.toThrow(BadRequestException);
  });

  it('submits a claim and moves it through the review workflow', async () => {
    const policyRepo = makeRepo();
    const claimRepo = makeRepo();
    const itemRepo = makeRepo();
    const service = build(policyRepo, claimRepo, itemRepo, makeRepo());

    await service.createPolicy(actor, {
      category: 'meals',
      limit_amount: 2000,
    });

    const claim = await service.createClaim(actor, {
      title: 'Team lunch',
      purpose: 'Sprint retrospective',
    });
    await service.addItem(actor, claim.id, {
      category: 'meals',
      description: 'Lunch for 8',
      merchant: 'Cafeteria',
      amount: 1200,
    });

    const submitted = await service.submitClaim(actor, claim.id);
    expect(submitted.status).toBe('submitted');
    expect(submitted.submitted_at).toBeDefined();

    const reviewed = await service.reviewClaim(actor, claim.id, { action: 'approve' });
    expect(reviewed.status).toBe('approved');
    expect(reviewed.reviewed_by_name).toBe('Asha');
    expect(operations.create).toHaveBeenCalled();

    const reimbursed = await service.reimburseClaim(actor, claim.id, {
      reimbursement_reference: 'TXN-20261129-001',
      payment_method: 'bank_transfer',
    });
    expect(reimbursed.status).toBe('reimbursed');
    expect(reimbursed.reimbursement_reference).toBe('TXN-20261129-001');
  });

  it('rejects a claim and records the reason', async () => {
    const service = build();
    const claim = await service.createClaim(actor, { title: 'Office supplies', purpose: 'Staplers' });
    await service.addItem(actor, claim.id, {
      category: 'office_supplies',
      description: 'Staplers x10',
      amount: 500,
    });
    await service.submitClaim(actor, claim.id);

    const rejected = await service.reviewClaim(actor, claim.id, {
      action: 'reject',
      rejection_reason: 'Budget exhausted for the quarter',
    });
    expect(rejected.status).toBe('rejected');
    expect(rejected.rejection_reason).toBe('Budget exhausted for the quarter');
  });

  it('summarises expenses by category and status', async () => {
    const policyRepo = makeRepo();
    const claimRepo = makeRepo();
    const itemRepo = makeRepo();
    const service = build(policyRepo, claimRepo, itemRepo, makeRepo());

    await service.createPolicy(actor, { category: 'travel', limit_amount: 10000 });
    await service.createPolicy(actor, { category: 'meals', limit_amount: 2000 });

    const c1 = await service.createClaim(actor, { title: 'Trip', purpose: 'Client' });
    await service.addItem(actor, c1.id, { category: 'travel', description: 'Flight', amount: 8000 });
    await service.submitClaim(actor, c1.id);
    await service.reviewClaim(actor, c1.id, { action: 'approve' });
    await service.reimburseClaim(actor, c1.id, { reimbursement_reference: 'R1', payment_method: 'bank' });

    const c2 = await service.createClaim(actor, { title: 'Lunch', purpose: 'Team' });
    await service.addItem(actor, c2.id, { category: 'meals', description: 'Pizza', amount: 1200 });

    const summary = await service.getSummary('org-1');
    expect(summary.claims.total).toBe(2);
    expect(summary.claims.reimbursed).toBe(1);
    // c1 is now reimbursed, c2 is still draft
    expect(summary.claims.draft).toBe(1);
    expect(summary.by_category[0].category).toBe('travel');
    expect(summary.by_category[0].amount).toBe(8000);
    expect(summary.pending_review).toBe(0);
  });

  it('scopes reads to the caller organization', async () => {
    const claimRepo = makeRepo();
    claimRepo.__rows.set('other', {
      id: 'other',
      organization_id: 'org-2',
      claim_number: 'EXP-CLM-00001',
    });
    const service = build(makeRepo(), claimRepo, makeRepo(), makeRepo());
    await expect(service.getClaimDetail('org-1', 'other')).rejects.toThrow(
      NotFoundException,
    );
  });
});