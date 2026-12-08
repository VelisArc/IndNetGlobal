import { BadRequestException, NotFoundException } from '@nestjs/common';
import { Repository } from 'typeorm';
import {
  PolicyDefinition,
  PolicyEvaluation,
  PolicyException,
  PolicyRule,
} from './entities';
import { PolicyAsCodeService } from './policy-as-code.service';

const makeRepo = <T extends { id: string; priority?: number }>() => {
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
        const sorted = rows.filter((row) =>
          Object.entries(where).every(([key, value]) => (row as any)[key] === value),
        );
        return sorted.sort((a, b) => (a.priority ?? 0) - (b.priority ?? 0));
      }),
      count: jest.fn(async (opts?: any) => {
        const where = opts?.where || {};
        return rows.filter((row) =>
          Object.entries(where).every(([key, value]) => (row as any)[key] === value),
        ).length;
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
      remove: jest.fn(async (entity: T) => {
        const index = rows.findIndex((r) => r.id === entity.id);
        if (index >= 0) rows.splice(index, 1);
      }),
      createQueryBuilder: jest.fn(() => {
        // `expireExceptions` runs a bulk UPDATE, so the fixture needs the update
        // chain as well as the read chain.
        const query: any = {
          where: () => query,
          andWhere: () => query,
          orderBy: () => query,
          addOrderBy: () => query,
          skip: () => query,
          take: () => query,
          update: () => query,
          set: (patch: any) => {
            query.__patch = patch;
            return query;
          },
          returning: () => query,
          execute: async () => {
            const affected = rows.filter(
              (row: any) => row.status === 'active' && row.valid_until && row.valid_until < new Date(),
            );
            affected.forEach((row: any) => Object.assign(row, query.__patch || {}));
            return { raw: affected.map((row: any) => ({ id: row.id })) };
          },
          getMany: async () => rows,
          getManyAndCount: async () => [rows, rows.length],
        };
        return query;
      }),
    } as unknown as Repository<T>,
  };
};

const policies = makeRepo<PolicyDefinition>();
const rules = makeRepo<PolicyRule>();
const evaluations = makeRepo<PolicyEvaluation>();
const exceptions = makeRepo<PolicyException>();

let service: PolicyAsCodeService;

beforeEach(() => {
  policies.rows.length = 0;
  rules.rows.length = 0;
  evaluations.rows.length = 0;
  exceptions.rows.length = 0;
  service = new PolicyAsCodeService(
    policies.repo,
    rules.repo,
    evaluations.repo,
    exceptions.repo,
    { log: jest.fn(async () => ({})) } as any,
    { dispatchEvent: jest.fn(async () => undefined) } as any,
  );

  policies.rows.push({
    id: 'p1',
    organization_id: 'org1',
    key: 'spend.ceiling',
    name: 'Spend ceiling',
    description: null,
    status: 'draft',
    enforcement: 'enforce',
    default_decision: 'deny',
    priority: 100,
    subject_type: 'requisition',
    version: '1.0.0',
    tags: [],
    metadata: {},
    created_by: null,
  } as PolicyDefinition);

  rules.rows.push(
    {
      id: 'r1',
      organization_id: 'org1',
      policy_id: 'p1',
      name: 'Deny over ceiling',
      field: 'amount',
      operator: 'gt',
      value: 5000,
      effect: 'deny',
      priority: 1,
      enabled: true,
      explanation: 'Over ceiling',
      version: '1.0.0',
    } as PolicyRule,
    {
      id: 'r2',
      organization_id: 'org1',
      policy_id: 'p1',
      name: 'Allow under ceiling',
      field: 'amount',
      operator: 'lte',
      value: 5000,
      effect: 'allow',
      priority: 2,
      enabled: true,
      explanation: null,
      version: '1.0.0',
    } as PolicyRule,
  );
});

describe('PolicyAsCodeService', () => {
  it('denies when the deny rule matches', async () => {
    const result = await service.evaluate('org1', { id: 'u1' }, {
      policy_id: 'p1',
      context: { amount: 9000 },
    });
    expect(result.decision).toBe('deny');
    expect(result.decided_by).toBe('r1');
  });

  it('allows when only the allow rule matches', async () => {
    const result = await service.evaluate('org1', { id: 'u1' }, {
      policy_id: 'p1',
      context: { amount: 100 },
    });
    expect(result.decision).toBe('allow');
    expect(result.decided_by).toBe('r2');
  });

  it('falls back to the default decision when no rule matches', async () => {
    policies.rows[0].default_decision = 'allow';
    const result = await service.evaluate('org1', { id: 'u1' }, {
      policy_id: 'p1',
      context: { amount: 'not-a-number' },
    });
    // amount > 5000 is false, amount <= 5000 is false -> default
    expect(result.decision).toBe('allow');
    expect(result.decided_by).toBeNull();
  });

  it('downgrades deny to warn in audit mode', async () => {
    policies.rows[0].enforcement = 'audit';
    const result = await service.evaluate('org1', { id: 'u1' }, {
      policy_id: 'p1',
      context: { amount: 9000 },
    });
    expect(result.decision).toBe('warn');
  });

  it('an active exception relaxes a deny to a warn', async () => {
    exceptions.rows.push({
      id: 'e1',
      organization_id: 'org1',
      policy_id: 'p1',
      subject_type: 'requisition',
      subject_id: 'req-1',
      reason: 'Emergency',
      rule_ids: [],
      status: 'active',
      valid_from: null,
      valid_until: null,
      requested_by: 'u1',
      granted_by: 'u1',
    } as PolicyException);
    const result = await service.evaluate('org1', { id: 'u1' }, {
      policy_id: 'p1',
      context: { amount: 9000 },
      subject_type: 'requisition',
      subject_id: 'req-1',
    });
    expect(result.decision).toBe('warn');
    expect(result.exception_id).toBe('e1');
  });

  it('resolves nested dotted paths', () => {
    const path = (service as any).resolvePath(
      { supplier: { country: 'US' } },
      'supplier.country',
    );
    expect(path).toBe('US');
    expect((service as any).resolvePath({ a: { b: 1 } }, 'a.missing.c')).toBeUndefined();
  });

  it('matches operators', () => {
    const m = (operator: string, actual: unknown, expected: unknown) =>
      (service as any).matches(actual, operator, expected);
    expect(m('in', 'a', ['a', 'b'])).toBe(true);
    expect(m('not_in', 'c', ['a', 'b'])).toBe(true);
    expect(m('between', 5, [1, 10])).toBe(true);
    expect(m('contains', 'hello world', 'world')).toBe(true);
    expect(m('starts_with', 'abc', 'ab')).toBe(true);
    expect(m('regex', 'abc-123', '^[a-z]+-\\d+$')).toBe(true);
    expect(m('exists', 1, null)).toBe(true);
    expect(m('not_exists', undefined, null)).toBe(true);
    expect(m('gt', 5, 3)).toBe(true);
    expect(m('eq', '5000', 5000)).toBe(true);
  });

  it('validates operator operands', () => {
    expect(() => (service as any).validateOperatorOperand('in', 'x')).toThrow(BadRequestException);
    expect(() => (service as any).validateOperatorOperand('exists', 'x')).toThrow(BadRequestException);
    expect(() => (service as any).validateOperatorOperand('between', [1, 2, 3])).toThrow(
      BadRequestException,
    );
  });

  it('refuses to publish a policy with no rules', async () => {
    const empty = await service.createPolicy({ id: 'u1', organization_id: 'org1' }, {
      key: 'empty.policy',
      name: 'Empty',
      subject_type: 'test',
    });
    await expect(service.publishPolicy('org1', empty.id, { id: 'u1' })).rejects.toThrow(
      BadRequestException,
    );
  });

  it('rejects a duplicate reviewer review on the same policy key', async () => {
    await expect(
      service.createPolicy({ id: 'u1', organization_id: 'org1' }, {
        key: 'spend.ceiling',
        name: 'Dup',
        subject_type: 'requisition',
      }),
    ).rejects.toThrow(BadRequestException);
  });

  it('expires an exception past its validity window', async () => {
    exceptions.rows.push({
      id: 'e2',
      organization_id: 'org1',
      policy_id: 'p1',
      subject_type: 'requisition',
      subject_id: 'req-2',
      reason: 'Old',
      rule_ids: [],
      status: 'active',
      valid_from: new Date('2020-01-01'),
      valid_until: new Date('2020-02-01'),
      requested_by: 'u1',
      granted_by: 'u1',
    } as PolicyException);
    const result = await service.expireExceptions('org1');
    expect(exceptions.rows[0].status).toBe('expired');
    expect(result).toBeDefined();
  });

  it('throws when the policy is missing', async () => {
    await expect(service.getPolicy('org1', 'missing')).rejects.toThrow(NotFoundException);
  });

  it('summarises the policy registry', async () => {
    const summary = await service.getPolicySummary('org1');
    expect(summary.total_policies).toBe(1);
    expect(summary.draft_policies).toBe(1);
    expect(summary.total_evaluations).toBe(0);
  });

  it('truncates a very large evaluation input', () => {
    const huge = { blob: 'x'.repeat(64 * 1024) };
    const truncated = (service as any).truncate(huge);
    const serialized = JSON.stringify(truncated);
    expect(serialized.length).toBeLessThanOrEqual(16 * 1024 + 2);
  });
});