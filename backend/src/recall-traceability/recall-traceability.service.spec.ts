import { BadRequestException, ConflictException, NotFoundException } from '@nestjs/common';
import { RecallCase } from './entities/recall-case.entity';
import { LotGenealogy } from './entities/lot-genealogy.entity';
import { MockDrill } from './entities/mock-drill.entity';
import { RecallNotification } from './entities/recall-notification.entity';
import { RecallTask } from './entities/recall-task.entity';
import { TraceResult } from './entities/trace-result.entity';
import { RecallTraceabilityService } from './recall-traceability.service';

const UUID = '11111111-1111-4111-8111-111111111111';
const CASE_ID = '22222222-2222-4222-8222-222222222222';

const actor = {
  id: 'user-1',
  organization_id: 'org-1',
  first_name: 'Asha',
  last_name: 'Patel',
};

function makeRepo() {
  return {
    find: jest.fn().mockResolvedValue([]),
    findOne: jest.fn().mockResolvedValue(null),
    create: jest.fn((value: any) => ({ id: UUID, ...value })),
    save: jest.fn(async (value: any) =>
      Array.isArray(value)
        ? value.map((item) => ({ id: UUID, ...item }))
        : { id: value?.id || UUID, ...value },
    ),
    createQueryBuilder: jest.fn(() => ({
      where: jest.fn().mockReturnThis(),
      andWhere: jest.fn().mockReturnThis(),
      orderBy: jest.fn().mockReturnThis(),
      take: jest.fn().mockReturnThis(),
      getMany: jest.fn().mockResolvedValue([]),
      getCount: jest.fn().mockResolvedValue(0),
    })),
  };
}

function makeService() {
  const repos = {
    case: makeRepo(),
    genealogy: makeRepo(),
    trace: makeRepo(),
    task: makeRepo(),
    notification: makeRepo(),
    drill: makeRepo(),
  };
  const manager = {
    getRepository: jest.fn((entity: unknown) => {
      if (entity === RecallCase) return repos.case;
      if (entity === LotGenealogy) return repos.genealogy;
      if (entity === TraceResult) return repos.trace;
      if (entity === RecallTask) return repos.task;
      if (entity === RecallNotification) return repos.notification;
      if (entity === MockDrill) return repos.drill;
      throw new Error('Unexpected entity');
    }),
  };
  const dataSource = {
    transaction: jest.fn(async (work: (m: typeof manager) => Promise<unknown>) => work(manager)),
    manager,
  };
  const audit = { log: jest.fn().mockResolvedValue({}) };
  const webhooks = { dispatchEvent: jest.fn().mockResolvedValue(undefined) };
  const service = new RecallTraceabilityService(
    repos.case as any,
    repos.genealogy as any,
    repos.trace as any,
    repos.task as any,
    repos.notification as any,
    repos.drill as any,
    dataSource as any,
    audit as any,
    webhooks as any,
  );
  return { service, repos, manager, dataSource, audit, webhooks };
}

describe('RecallTraceabilityService', () => {
  it('creates a case with a server-generated number, audit trail and event', async () => {
    const { service, repos, audit, webhooks } = makeService();
    const saved = await service.createCase(actor, {
      title: 'Contaminated frozen batches',
      product_sku: 'SKU-42',
      product_name: 'Frozen Peas 1kg',
      reason: 'contamination',
      severity: 'critical',
    });

    expect(saved.case_number).toMatch(/^RC-\d{8}-\d{4}$/);
    expect(saved.status).toBe('draft');
    expect(saved.organization_id).toBe('org-1');
    expect(repos.case.save).toHaveBeenCalledTimes(1);
    expect(audit.log).toHaveBeenCalledWith(
      expect.objectContaining({
        action: 'recall.case_created',
        resource_type: 'recall_case',
        organization_id: 'org-1',
        actor_user_id: 'user-1',
      }),
    );
    expect(webhooks.dispatchEvent).toHaveBeenCalledWith(
      'org-1',
      'recall.case_created',
      expect.objectContaining({ product_sku: 'SKU-42' }),
    );
  });

  it('rejects malformed case input before any write', async () => {
    const { service, repos } = makeService();
    await expect(
      service.createCase(actor, { title: 'No SKU', product_name: 'Nameless' }),
    ).rejects.toThrow(BadRequestException);
    expect(repos.case.save).not.toHaveBeenCalled();
  });

  it('enforces the case transition map and never reopens terminal cases', async () => {
    const { service, repos } = makeService();
    repos.case.findOne.mockResolvedValue({
      id: CASE_ID,
      organization_id: 'org-1',
      case_number: 'RC-20261209-0001',
      status: 'draft',
      severity: 'high',
      root_cause: '',
      containment_summary: '',
    });

    await expect(
      service.transitionCase(actor, CASE_ID, 'completed' as any),
    ).rejects.toThrow(ConflictException);

    const moved = await service.transitionCase(actor, CASE_ID, 'investigating', 'Lab tests started');
    expect(moved.status).toBe('investigating');
    expect(moved.root_cause).toContain('Lab tests started');

    repos.case.findOne.mockResolvedValue({
      id: CASE_ID,
      organization_id: 'org-1',
      status: 'completed',
    });
    await expect(
      service.transitionCase(actor, CASE_ID, 'active' as any),
    ).rejects.toThrow(ConflictException);
  });

  it('runs a trace, persists the graph and updates the case blast radius', async () => {
    const { service, repos, webhooks } = makeService();
    repos.genealogy.find.mockResolvedValue([
      {
        lot_number: 'L1',
        parent_lots: [],
        child_lots: ['L2'],
        quantity: 40,
        source_reference: 'GRN-1',
      },
      {
        lot_number: 'L2',
        parent_lots: ['L1'],
        child_lots: [],
        quantity: 60,
        source_reference: 'PROD-1',
      },
    ]);
    repos.case.findOne.mockResolvedValue({
      id: CASE_ID,
      organization_id: 'org-1',
      affected_quantity: 0,
      status: 'active',
    });

    const result = await service.runTrace(actor, CASE_ID, {
      seed_lots: ['L1'],
      direction: 'forward',
      max_depth: 5,
    });

    expect(result.radius.quantity).toBe(100);
    expect(result.radius.lots).toEqual(['L1', 'L2']);
    expect(repos.trace.save).toHaveBeenCalledWith(
      expect.objectContaining({ case_id: CASE_ID, affected_quantity: 100 }),
    );
    expect(repos.case.save).toHaveBeenCalledWith(
      expect.objectContaining({ affected_quantity: 100 }),
    );
    expect(webhooks.dispatchEvent).toHaveBeenCalledWith(
      'org-1',
      'recall.trace_completed',
      expect.objectContaining({ affected_quantity: 100 }),
    );
  });

  it('rejects a trace with no usable seed lots', async () => {
    const { service, repos } = makeService();
    await expect(
      service.runTrace(actor, CASE_ID, { seed_lots: [], direction: 'forward' }),
    ).rejects.toThrow(BadRequestException);
    expect(repos.trace.save).not.toHaveBeenCalled();
  });

  it('records a containment note when a quarantine task is completed', async () => {
    const { service, repos, audit } = makeService();
    repos.task.findOne.mockResolvedValue({
      id: UUID,
      organization_id: 'org-1',
      case_id: CASE_ID,
      action_type: 'quarantine_stock',
      title: 'Quarantine all remaining stock',
      status: 'in_progress',
    });
    repos.case.findOne.mockResolvedValue({
      id: CASE_ID,
      organization_id: 'org-1',
      containment_summary: '',
    });

    const task = await service.completeTask(actor, UUID, {
      status: 'done',
      result_notes: '210 units segregated in warehouse 4',
    });

    expect(task.status).toBe('done');
    expect(repos.case.save).toHaveBeenCalledWith(
      expect.objectContaining({
        containment_summary: expect.stringContaining('210 units segregated'),
      }),
    );
    expect(audit.log).toHaveBeenCalledWith(
      expect.objectContaining({ action: 'recall.task_completed', resource_id: UUID }),
    );
  });

  it('blocks bulk genealogy imports above 500 rows', async () => {
    const { service } = makeService();
    const rows = Array.from({ length: 501 }, (_, i) => ({ lot_number: `L${i}` }));
    await expect(service.addGenealogyBulk(actor, rows)).rejects.toThrow(BadRequestException);
  });

  it('returns 404 when a case detail is requested in another organisation', async () => {
    const { service, repos } = makeService();
    repos.case.findOne.mockResolvedValue(null);
    await expect(service.getCaseDetail('other-org', CASE_ID)).rejects.toThrow(
      NotFoundException,
    );
  });

  it('exports CSV with quoted fields and neutralised formulas', async () => {
    const { service, repos } = makeService();
    repos.case.find.mockResolvedValue([
      {
        case_number: 'RC-1',
        title: 'Contamination, "confirmed"',
        product_sku: 'SKU-1',
        product_name: 'Peas',
        reason: 'contamination',
        severity: 'high',
        status: 'active',
        affected_quantity: 10,
        discovered_date: '2026-12-01',
        owner_user_id: null,
        containment_summary: '=HYPERLINK("x")',
        root_cause: '',
        disposition: null,
        closed_at: null,
        created_at: new Date('2026-12-01T00:00:00Z'),
      },
    ]);
    const csv = await service.exportCasesCsv('org-1');
    expect(csv.split('\r\n')[0]).toContain('case_number,title,product_sku');
    expect(csv).toContain('"Contamination, ""confirmed"""');
    expect(csv).toContain("'=HYPERLINK");
  });

  it('aggregates summary counts and containment rate', async () => {
    const { service, repos } = makeService();
    repos.case.find.mockResolvedValue([
      { status: 'active', severity: 'critical', affected_quantity: 100 },
      { status: 'completed', severity: 'low', affected_quantity: 50 },
    ]);
    repos.task.find.mockResolvedValue([
      { status: 'pending', due_date: '2999-01-01' },
      { status: 'done', due_date: null },
    ]);
    const summary = await service.getSummary('org-1');
    expect(summary.total_cases).toBe(2);
    expect(summary.cases_by_status.active).toBe(1);
    expect(summary.critical_cases).toBe(1);
    expect(summary.open_tasks).toBe(1);
    expect(summary.containment_rate_pct).toBe(50);
    expect(summary.affected_quantity).toBe(150);
  });
});
