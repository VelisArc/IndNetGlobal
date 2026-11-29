import { BadRequestException, ConflictException } from '@nestjs/common';
import { AssetService } from './asset.service';

describe('AssetService', () => {
  const actor = { id: 'user-1', organization_id: 'org-1', first_name: 'Asha' };

  const makeRepo = () => {
    const rows = new Map<string, any>();
    const repo = {
      find: jest.fn().mockResolvedValue([]),
      findOne: jest.fn(async (opts: any) => {
        const id = typeof opts === 'string' ? opts : opts?.where?.id;
        if (id && rows.has(id)) return { ...rows.get(id) };
        return null;
      }),
      create: jest.fn((v) => ({ id: '11111111-1111-4111-8111-111111111111', ...v })),
      // TypeORM's save() returns the same shape it was given: a single entity
      // for one row and an array for a batch. The mock mirrors that contract
      // (and stores rows so findOne observes committed state transitions).
      save: jest.fn(async (v: any) => {
        const persist = (entity: any) => {
          const row = { id: entity.id || '11111111-1111-1111-8111-111111111111', ...entity };
          rows.set(row.id, row);
          return row;
        };
        if (Array.isArray(v)) return v.map(persist);
        return persist(v);
      }),
      createQueryBuilder: jest.fn(() => ({
        where: jest.fn().mockReturnThis(),
        andWhere: jest.fn().mockReturnThis(),
        orderBy: jest.fn().mockReturnThis(),
        skip: jest.fn().mockReturnThis(),
        take: jest.fn().mockReturnThis(),
        getMany: jest.fn().mockResolvedValue([]),
        getManyAndCount: jest.fn().mockResolvedValue([[], 0]),
      })),
    };
    // Seed store, so lifecycle tests can start from a persisted row.
    (repo as any).__rows = rows;
    return repo;
  };

  const build = (repo?: any, eventRepo?: any) =>
    new AssetService(repo ?? (makeRepo() as any), eventRepo ?? (makeRepo() as any));

  it('registers explicit serial numbers and guards duplicates', async () => {
    const repo = makeRepo();
    const service = build(repo);
    const saved = await service.register(actor, {
      serials: ['SN-1001', 'SN-1002'],
      sku: 'PUMP-50',
      item_name: 'Centrifugal Pump 50kW',
    });
    expect(saved).toHaveLength(2);
    expect(saved[0].serial_number).toBe('SN-1001');
    expect(saved[0].status).toBe('in_stock');

    const duplicateRepo = makeRepo();
    duplicateRepo.createQueryBuilder = jest.fn(() => ({
      where: jest.fn().mockReturnThis(),
      andWhere: jest.fn().mockReturnThis(),
      getMany: jest.fn().mockResolvedValue([{ serial_number: 'SN-1001' }]),
    }));
    const dupService = build(duplicateRepo);
    await expect(
      dupService.register(actor, { serials: ['SN-1001'], item_name: 'Pump' }),
    ).rejects.toThrow(ConflictException);
  });

  it('generates sequential serial units for production output', async () => {
    const service = build();
    const saved = await service.register(actor, {
      count: 3,
      prefix: 'MO-2026-',
      sku: 'PUMP-50',
      item_name: 'Centrifugal Pump 50kW',
      source: 'production',
      production_order_number: 'MO-20261130-0001',
      warranty_months: 12,
      manufactured_date: '2026-11-30',
    });
    expect(saved).toHaveLength(3);
    expect(saved[2].serial_number).toContain('MO-2026-');
    expect(saved[2].warranty_expiry).toBe('2027-11-30');
  });

  it('rejects duplicate serials inside one request', async () => {
    const service = build();
    await expect(
      service.register(actor, {
        serials: ['SN-1', 'SN-1'],
        item_name: 'Pump',
      }),
    ).rejects.toThrow(BadRequestException);
  });

  it('enforces lifecycle transitions and records the ledger', async () => {
    const repo = makeRepo();
    repo.__rows.set('11111111-1111-4111-8111-111111111111', {
      id: '11111111-1111-4111-8111-111111111111',
      organization_id: 'org-1',
      serial_number: 'SN-1001',
      status: 'in_stock',
    });
    const eventRepo = makeRepo();
    const service = build(repo, eventRepo);

    const allocated = await service.transition(actor, '11111111-1111-4111-8111-111111111111', 'allocated', {
      holder: 'Sunrise Foods Pvt Ltd',
    });
    expect(allocated.status).toBe('allocated');
    expect(eventRepo.save).toHaveBeenCalled();

    await expect(
      service.transition(actor, '11111111-1111-4111-8111-111111111111', 'scrapped'),
    ).rejects.toThrow(ConflictException);
  });

  it('summarises fleet health including warranty and scrap telemetry', async () => {
    const repo = makeRepo();
    const today = new Date().toISOString().slice(0, 10);
    repo.find.mockResolvedValue([
      { status: 'in_stock', sku: 'A', warranty_expiry: null },
      { status: 'in_service', sku: 'A', warranty_expiry: today },
      { status: 'scrapped', sku: 'B', warranty_expiry: null },
      { status: 'in_stock', sku: 'B', warranty_expiry: null },
    ]);
    const service = build(repo);
    const summary = await service.summary(actor);
    expect(summary.total).toBe(4);
    expect(summary.in_service).toBe(1);
    expect(summary.scrapped).toBe(1);
    expect(summary.scrap_rate_pct).toBe(25);
    expect(summary.warranty_expiring_60d).toBe(1);
  });
});