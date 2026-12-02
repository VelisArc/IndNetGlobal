import { BadRequestException, ConflictException } from '@nestjs/common';
import { SalesOperationsPlanningService } from './sales-operations-planning.service';

describe('SalesOperationsPlanningService', () => {
  const actor = {
    id: 'user-1',
    organization_id: 'org-1',
    first_name: 'Asha',
    last_name: 'Patel',
  };
  const UUID = '11111111-1111-4111-8111-111111111111';

  const makeRepo = () => ({
    find: jest.fn().mockResolvedValue([]),
    findOne: jest.fn().mockResolvedValue(null),
    create: jest.fn((value) => ({ id: UUID, ...value })),
    save: jest.fn(async (value) =>
      Array.isArray(value) ? value : { id: value?.id || UUID, ...value },
    ),
    update: jest.fn().mockResolvedValue({ affected: 1 }),
    delete: jest.fn().mockResolvedValue({ affected: 1 }),
    createQueryBuilder: jest.fn(() => ({
      where: jest.fn().mockReturnThis(),
      andWhere: jest.fn().mockReturnThis(),
      orderBy: jest.fn().mockReturnThis(),
      take: jest.fn().mockReturnThis(),
      getMany: jest.fn().mockResolvedValue([]),
    })),
  });

  function makeService() {
    const repos = {
      cycle: makeRepo(),
      demand: makeRepo(),
      supply: makeRepo(),
      gap: makeRepo(),
      scenario: makeRepo(),
      decision: makeRepo(),
      kpi: makeRepo(),
    };
    const manager = {
      getRepository: jest.fn(() => makeRepo()),
    };
    const dataSource = {
      transaction: jest.fn(async (callback: (m: unknown) => unknown) =>
        callback(manager),
      ),
    };
    const audit = { log: jest.fn().mockResolvedValue({}) };
    const webhooks = { dispatchEvent: jest.fn().mockResolvedValue(undefined) };
    const service = new SalesOperationsPlanningService(
      repos.cycle as any,
      repos.demand as any,
      repos.supply as any,
      repos.gap as any,
      repos.scenario as any,
      repos.decision as any,
      repos.kpi as any,
      dataSource as any,
      audit as any,
      webhooks as any,
    );
    return { service, repos, audit, webhooks, dataSource };
  }

  it('creates a cycle with a server-generated number, audit entry and event', async () => {
    const { service, repos, audit, webhooks } = makeService();
    const result = await service.createCycle(actor, {
      period: '2026-12',
      notes: 'December consensus cycle',
    });
    expect(result.status).toBe('draft');
    expect(result.period_start).toBe('2026-12-01');
    expect(result.period_end).toBe('2026-12-31');
    expect(result.cycle_number).toMatch(/^SOP-\d{8}-0001$/);
    expect(result.organization_id).toBe('org-1');
    expect(repos.cycle.save).toHaveBeenCalledTimes(1);
    expect(audit.log).toHaveBeenCalledWith(
      expect.objectContaining({
        action: 'sop.cycle_created',
        resource_type: 'sop_cycle',
        resource_id: result.id,
        organization_id: 'org-1',
      }),
    );
    expect(webhooks.dispatchEvent).toHaveBeenCalledWith(
      'org-1',
      'sop.cycle_created',
      expect.objectContaining({ cycle_id: result.id }),
    );
  });

  it('rejects a missing or malformed period before saving', async () => {
    const { service, repos } = makeService();
    await expect(service.createCycle(actor, {})).rejects.toThrow(
      BadRequestException,
    );
    await expect(
      service.createCycle(actor, { period: '2026-13' }),
    ).rejects.toThrow(BadRequestException);
    expect(repos.cycle.save).not.toHaveBeenCalled();
  });

  it('refuses to move a published (terminal) cycle back to draft', async () => {
    const { service, repos } = makeService();
    repos.cycle.findOne.mockResolvedValue({
      id: UUID,
      organization_id: 'org-1',
      cycle_number: 'SOP-20261201-0001',
      period: '2026-12',
      status: 'published',
      notes: '',
    });
    await expect(
      service.transitionCycle(actor, UUID, 'draft'),
    ).rejects.toThrow(ConflictException);
    expect(repos.cycle.save).not.toHaveBeenCalled();
  });

  it('rejects a bulk plan payload larger than 500 rows', async () => {
    const { service } = makeService();
    const rows = Array.from({ length: 501 }, (_, i) => ({
      sku: `SKU-${i}`,
      forecast_quantity: 1,
    }));
    await expect(
      service.addDemandPlans(actor, UUID, rows),
    ).rejects.toThrow(BadRequestException);
  });

  it('records an accepted consensus and approves the cycle transactionally', async () => {
    const { service, repos, audit, webhooks, dataSource } = makeService();
    repos.cycle.findOne.mockResolvedValue({
      id: UUID,
      organization_id: 'org-1',
      cycle_number: 'SOP-20261201-0001',
      period: '2026-12',
      status: 'reconciled',
      notes: '',
      created_at: new Date(),
    });
    const result = await service.recordConsensus(actor, UUID, {
      decision: 'accept',
      rationale: 'Demand and supply are in balance for December',
      follow_up_tasks: ['Confirm supplier slot'],
    });
    expect(result.decision).toBe('accept');
    expect(result.follow_up_tasks).toEqual(['Confirm supplier slot']);
    expect(dataSource.transaction).toHaveBeenCalledTimes(1);
    expect(audit.log).toHaveBeenCalledWith(
      expect.objectContaining({
        action: 'sop.consensus_recorded',
        metadata: expect.objectContaining({ from: 'reconciled', to: 'approved' }),
      }),
    );
    expect(webhooks.dispatchEvent).toHaveBeenCalledWith(
      'org-1',
      'sop.consensus_recorded',
      expect.objectContaining({ decision: 'accept', status: 'approved' }),
    );
  });

  it('publishes only approved cycles and treats publish as terminal', async () => {
    const { service, repos } = makeService();
    repos.cycle.findOne.mockResolvedValue({
      id: UUID,
      organization_id: 'org-1',
      cycle_number: 'SOP-20261201-0001',
      period: '2026-12',
      status: 'reconciled',
      notes: '',
    });
    await expect(service.publishCycle(actor, UUID)).rejects.toThrow(
      ConflictException,
    );
    repos.cycle.findOne.mockResolvedValue({
      id: UUID,
      organization_id: 'org-1',
      cycle_number: 'SOP-20261201-0001',
      period: '2026-12',
      status: 'approved',
      notes: '',
    });
    const published = await service.publishCycle(actor, UUID);
    expect(published.status).toBe('published');
  });

  it('exports gap CSV with formula injection neutralised', async () => {
    const { service, repos } = makeService();
    repos.cycle.findOne.mockResolvedValue({
      id: UUID,
      organization_id: 'org-1',
      cycle_number: 'SOP-20261201-0001',
      period: '2026-12',
      status: 'reconciled',
      notes: '',
    });
    repos.gap.find.mockResolvedValue([
      {
        sku: '=HYPERLINK("evil")',
        demand_quantity: 100,
        supply_quantity: 60,
        gap_quantity: -40,
        coverage_days: 18,
        fill_rate: 0.6,
        severity: 'critical',
        recommendation: 'Expedite, "now"',
        computed_at: new Date('2026-12-01T00:00:00Z'),
      },
    ]);
    const csv = await service.exportGapsCsv('org-1', UUID);
    expect(csv.mime_type).toBe('text/csv');
    expect(csv.filename).toContain('SOP-20261201-0001');
    expect(csv.content).toContain(`"'=HYPERLINK(""evil"")"`);
    expect(csv.content).toContain('"Expedite, ""now"""');
  });
});
