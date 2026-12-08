import { BadRequestException, NotFoundException } from '@nestjs/common';
import { Repository } from 'typeorm';
import { DecisionOption, DecisionRecord, DecisionReview } from './entities';
import { DecisionRegisterService } from './decision-register.service';

const makeRepo = <T extends { id: string }>() => {
  const rows: T[] = [];
  return {
    rows,
    repo: {
      rows,
      findOne: jest.fn(async (opts?: any) => {
        const where = opts?.where || {};
        return (
          rows.find((row) =>
            Object.entries(where).every(([key, value]) => (row as any)[key] === value),
          ) || null
        );
      }),
      find: jest.fn(async (opts?: any) => {
        const where = opts?.where || {};
        return rows.filter((row) =>
          Object.entries(where).every(([key, value]) => (row as any)[key] === value),
        );
      }),
      save: jest.fn(async (entity: any) => {
        if (entity.id) {
          const index = rows.findIndex((r) => r.id === entity.id);
          if (index >= 0) {
            rows[index] = entity;
            return entity;
          }
        }
        entity.id = entity.id || Math.random().toString(36).slice(2);
        rows.push(entity);
        return entity;
      }),
      create: jest.fn((entity: any) => ({ ...entity })),
      update: jest.fn(async (criteria: any, patch: any) => {
        rows.forEach((row) => Object.assign(row, patch));
        return { affected: rows.length };
      }),
      createQueryBuilder: jest.fn(() => {
        const query: any = {
          where: () => query,
          andWhere: () => query,
          orderBy: () => query,
          addOrderBy: () => query,
          skip: () => query,
          take: () => query,
          getMany: async () => rows,
          getManyAndCount: async () => [rows, rows.length],
        };
        return query;
      }),
    } as unknown as Repository<T>,
  };
};

const decisions = makeRepo<DecisionRecord>();
const options = makeRepo<DecisionOption>();
const reviews = makeRepo<DecisionReview>();

let service: DecisionRegisterService;

beforeEach(() => {
  decisions.rows.length = 0;
  options.rows.length = 0;
  reviews.rows.length = 0;
  service = new DecisionRegisterService(
    decisions.repo,
    options.repo,
    reviews.repo,
    { log: jest.fn(async () => ({})) } as any,
    { dispatchEvent: jest.fn(async () => undefined) } as any,
  );
  decisions.rows.push({
    id: 'd1',
    organization_id: 'org1',
    reference: null,
    title: 'Pick a warehouse',
    question: 'EU or NA?',
    context: null,
    decision: null,
    rationale: null,
    consequences: null,
    status: 'under_review',
    category: 'operational',
    impact: 'medium',
    owner_user_id: null,
    decision_date: null,
    review_due_date: null,
    outcome: null,
    outcome_score: 0,
    superseded_by: null,
    stakeholders: [],
    linked_records: [],
    metadata: {},
    tags: [],
    created_by: null,
  } as DecisionRecord);
});

describe('DecisionRegisterService', () => {
  it('creates a decision in proposed status', async () => {
    const saved = await service.createDecision({ id: 'u1', organization_id: 'org1' }, {
      title: 'Move to cloud',
    });
    expect(saved.status).toBe('proposed');
  });

  it('rejects an approval when the decision has no reviews', async () => {
    await expect(
      service.changeStatus('org1', 'd1', { id: 'u1' }, { status: 'approved' }),
    ).rejects.toThrow(/no reviews recorded/);
  });

  it('enforces the transition matrix', async () => {
    // `superseded` is only reachable from `approved`, so it must be rejected
    // while the decision is still under review.
    await expect(
      service.changeStatus('org1', 'd1', { id: 'u1' }, { status: 'superseded' }),
    ).rejects.toThrow(/Cannot move/);
    // Back to proposed is allowed.
    const moved = await service.changeStatus('org1', 'd1', { id: 'u1' }, {
      status: 'proposed',
    });
    expect(moved.status).toBe('proposed');
  });

  it('reviews one reviewer twice', async () => {
    await service.addReview('org1', 'd1', { id: 'u1' }, { outcome: 'approve', submitted_by: 'r1' });
    await expect(
      service.addReview('org1', 'd1', { id: 'u1' }, { outcome: 'reject', submitted_by: 'r1' }),
    ).rejects.toThrow(BadRequestException);
  });

  it('normalises option scores with the best at 100', async () => {
    await service.addOption('org1', 'd1', { id: 'u1' }, {
      title: 'Cheap', benefit_score: 3, cost_score: 1, risk_score: 0,
    });
    await service.addOption('org1', 'd1', { id: 'u1' }, {
      title: 'Best', benefit_score: 10, cost_score: 0, risk_score: 0,
    });
    const ranked = await service.getDecision('org1', 'd1');
    const best = ranked.ranked_options[0];
    const worst = ranked.ranked_options[1];
    expect(best.title).toBe('Best');
    expect(Number(best.score)).toBe(100);
    expect(Number(worst.score)).toBe(0);
  });

  it('selecting an option writes the decision text', async () => {
    const option = await service.addOption('org1', 'd1', { id: 'u1' }, {
      title: 'Option A', benefit_score: 5, cost_score: 1, risk_score: 1,
    });
    await service.selectOption('org1', 'd1', option.id, { id: 'u1' });
    expect(decisions.rows[0].decision).toBe('Option A');
    expect(options.rows[0].selected).toBe(true);
  });

  it('supersession links the successor and marks the original', async () => {
    const successor = await service.supersede('org1', 'd1', { id: 'u1' }, {
      title: 'Pick a smarter warehouse',
    });
    expect(decisions.rows[0].status).toBe('superseded');
    expect(decisions.rows[0].superseded_by).toBe(successor.successor.id);
    expect(successor.successor.status).toBe('proposed');
  });

  it('records an outcome only for approved decisions', async () => {
    await expect(
      service.recordOutcome('org1', 'd1', { id: 'u1' }, { outcome: 'Good', outcome_score: 0.5 }),
    ).rejects.toThrow(BadRequestException);
  });

  it('links two decisions', async () => {
    const second = await service.createDecision({ id: 'u1', organization_id: 'org1' }, {
      title: 'Second decision',
    });
    const linked = await service.linkDecisions('org1', 'd1', { id: 'u1' }, { decision_id: second.id });
    expect(linked.linked_records).toContain(second.id);
  });

  it('rejects linking a decision to itself', async () => {
    await expect(
      service.linkDecisions('org1', 'd1', { id: 'u1' }, { decision_id: 'd1' }),
    ).rejects.toThrow(BadRequestException);
  });

  it('throws when the decision is missing', async () => {
    await expect(service.getDecision('org1', 'missing')).rejects.toThrow(NotFoundException);
  });

  it('summarises the register', async () => {
    const summary = await service.getSummary('org1');
    expect(summary.total).toBe(1);
    expect(summary.by_status.under_review).toBe(1);
    expect(summary.decision_rate).toBe(0);
  });
});