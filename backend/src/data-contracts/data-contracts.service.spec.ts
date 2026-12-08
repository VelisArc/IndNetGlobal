import { BadRequestException, NotFoundException } from '@nestjs/common';
import { Repository } from 'typeorm';
import {
  ContractSubscription,
  ContractViolation,
  DataContract,
  DataContractVersion,
} from './entities';
import { DataContractsService } from './data-contracts.service';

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
      create: jest.fn((entity: any) => entity),
      update: jest.fn(async (criteria: any, patch: any) => {
        rows.forEach((row) => Object.assign(row, patch));
        return { affected: rows.length };
      }),
      count: jest.fn(async () => rows.length),
      remove: jest.fn(async (entity: T) => {
        const index = rows.findIndex((r) => r.id === entity.id);
        if (index >= 0) rows.splice(index, 1);
      }),
      createQueryBuilder: jest.fn(() => {
        const query: any = {
          where: () => query,
          andWhere: () => query,
          orderBy: () => query,
          skip: () => query,
          take: () => query,
          update: () => query,
          set: () => query,
          returning: () => query,
          execute: async () => ({ raw: [] }),
          getMany: async () => rows,
          getManyAndCount: async () => [rows, rows.length],
        };
        return query;
      }),
    } as unknown as Repository<T>,
  };
};

const contracts = makeRepo<DataContract>();
const versions = makeRepo<DataContractVersion>();
const subscriptions = makeRepo<ContractSubscription>();
const violations = makeRepo<ContractViolation>();

let service: DataContractsService;

beforeEach(() => {
  contracts.rows.length = 0;
  versions.rows.length = 0;
  subscriptions.rows.length = 0;
  violations.rows.length = 0;
  service = new DataContractsService(
    contracts.repo,
    versions.repo,
    subscriptions.repo,
    violations.repo,
    { log: jest.fn(async () => ({})) } as any,
    { dispatchEvent: jest.fn(async () => undefined) } as any,
  );
  // Seed a contract for the tests that need one.
  contracts.rows.push({
    id: 'contract-1',
    organization_id: 'org1',
    name: 'orders.core',
    domain: 'orders',
    owner_team: 'commerce',
    status: 'published',
    current_version: '1.0.0',
    schema_format: 'json_schema',
    compatibility_mode: 'backward',
    partition_key: null,
    freshness_sla_minutes: null,
    volume_sla_rows_per_day: null,
    created_by: null,
  } as DataContract);
});

describe('DataContractsService', () => {
  it('publishes an initial version at 1.0.0', async () => {
    const result = await service.publishVersion('org1', 'contract-1', { id: 'u1' }, {
      schema_definition: {
        type: 'object',
        required: ['order_id'],
        properties: { order_id: { type: 'string' } },
      },
    });
    expect(result.version.version).toBe('1.0.0');
    expect(contracts.rows[0].current_version).toBe('1.0.0');
    expect(contracts.rows[0].status).toBe('published');
  });

  it('bumps the minor version when a new optional field is added', async () => {
    await service.publishVersion('org1', 'contract-1', { id: 'u1' }, {
      schema_definition: {
        type: 'object',
        required: ['order_id'],
        properties: { order_id: { type: 'string' } },
      },
    });
    const result = await service.publishVersion('org1', 'contract-1', { id: 'u1' }, {
      schema_definition: {
        type: 'object',
        required: ['order_id'],
        properties: {
          order_id: { type: 'string' },
          tracking: { type: 'string' },
        },
      },
    });
    expect(result.version.version).toBe('1.1.0');
    expect((result.compatibility as Record<string, any>).status).toBe('compatible');
    expect((result.compatibility as Record<string, any>).fields_added).toEqual(['tracking']);
  });

  it('bumps the major version and reports a breaking change when a required field is removed', async () => {
    await service.publishVersion('org1', 'contract-1', { id: 'u1' }, {
      schema_definition: {
        type: 'object',
        required: ['order_id', 'total'],
        properties: { order_id: { type: 'string' }, total: { type: 'number' } },
      },
    });
    const result = await service.publishVersion('org1', 'contract-1', { id: 'u1' }, {
      schema_definition: {
        type: 'object',
        required: ['order_id'],
        properties: { order_id: { type: 'string' } },
      },
    });
    expect(result.version.version).toBe('2.0.0');
    expect(result.compatibility.status).toBe('breaking');
    expect(result.compatibility.breaking_changes.length).toBe(1);
  });

  it('rejects a version that is not greater than the current one', async () => {
    await service.publishVersion('org1', 'contract-1', { id: 'u1' }, {
      schema_definition: { type: 'object', required: ['id'], properties: { id: { type: 'string' } } },
    });
    await expect(
      service.publishVersion('org1', 'contract-1', { id: 'u1' }, {
        version: '1.0.0',
        schema_definition: { type: 'object', required: ['id'], properties: { id: { type: 'string' } } },
      }),
    ).rejects.toThrow(BadRequestException);
  });

  it('validates a payload against the published fields', async () => {
    await service.publishVersion('org1', 'contract-1', { id: 'u1' }, {
      schema_definition: {
        type: 'object',
        required: ['order_id', 'status'],
        properties: {
          order_id: { type: 'string' },
          status: { type: 'string', enum: ['pending', 'paid'] },
        },
      },
    });
    const good = await service.validatePayload('org1', 'contract-1', { id: 'u1' }, {
      payload: { order_id: 'o-1', status: 'paid' },
    });
    expect(good.valid).toBe(true);

    const bad = await service.validatePayload('org1', 'contract-1', { id: 'u1' }, {
      payload: { order_id: 'o-1', status: 'unknown', surprise: 1 },
    });
    expect(bad.valid).toBe(false);
    expect(bad.errors.map((e) => e.type)).toContain('schema_mismatch');
    expect(bad.errors.map((e) => e.type)).toContain('unexpected_field');
  });

  it('flags a freshness breach and records a violation', async () => {
    contracts.rows[0].freshness_sla_minutes = 60;
    const stale = new Date(Date.now() - 120 * 60 * 1000).toISOString();
    const result = await service.recordFreshnessBreach('org1', 'contract-1', { id: 'u1' }, {
      last_updated_at: stale,
    });
    expect(result.breached).toBe(true);
    expect(violations.rows).toHaveLength(1);
    expect(violations.rows[0].violation_type).toBe('freshness_breach');
  });

  it('re-subsscribing re-activates and raises the minimum version', async () => {
    await service.subscribe('org1', 'contract-1', { id: 'u1' }, {
      consumer: 'billing',
      min_version: '1.0.0',
    });
    await service.subscribe('org1', 'contract-1', { id: 'u1' }, {
      consumer: 'billing',
      min_version: '2.0.0',
    });
    expect(subscriptions.rows).toHaveLength(1);
    expect(subscriptions.rows[0].min_version).toBe('2.0.0');
    expect(subscriptions.rows[0].status).toBe('active');
  });

  it('computes the impacted subscriber set for a version', async () => {
    await service.subscribe('org1', 'contract-1', { id: 'u1' }, { consumer: 'old', min_version: '1.0.0' });
    await service.subscribe('org1', 'contract-1', { id: 'u1' }, { consumer: 'new', min_version: '3.0.0' });
    const impact = await service.impactedSubscribers('org1', 'contract-1', '2.0.0');
    expect(impact.impacted).toHaveLength(1);
    expect(impact.impacted[0].consumer).toBe('old');
    expect(impact.safe).toHaveLength(1);
  });

  it('compares two published versions and reports the change set', async () => {
    await service.publishVersion('org1', 'contract-1', { id: 'u1' }, {
      version: '1.0.0',
      schema_definition: {
        type: 'object',
        required: ['order_id'],
        properties: { order_id: { type: 'string' } },
      },
    });
    await service.publishVersion('org1', 'contract-1', { id: 'u1' }, {
      version: '1.1.0',
      schema_definition: {
        type: 'object',
        required: ['order_id'],
        properties: { order_id: { type: 'string' }, tracking: { type: 'string' } },
      },
    });
    const comparison = (await service.compareVersions(
      'org1',
      'contract-1',
      '1.0.0',
      '1.1.0',
    )) as Record<string, any>;
    expect(comparison.breaking_changes).toHaveLength(0);
    expect(comparison.fields_added).toEqual(['tracking']);
    expect(comparison.fields_removed).toEqual([]);
  });

  it('throws when the contract is missing', async () => {
    await expect(service.getContract('org1', 'missing')).rejects.toThrow(NotFoundException);
  });

  it('records a registry summary', async () => {
    const summary = await service.getRegistrySummary('org1');
    expect(summary.total_contracts).toBe(1);
    expect(summary.by_domain).toEqual({ orders: 1 });
    expect(summary.active_subscribers).toBe(0);
    expect(summary.total_violations).toBe(0);
  });
});