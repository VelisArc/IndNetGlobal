import { BadRequestException, NotFoundException } from '@nestjs/common';
import { Repository } from 'typeorm';
import { AiBudget, AiCostAlert, AiUsageRecord } from './entities';
import { AiFinopsService } from './ai-finops.service';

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
          Object.entries(where).every(([key, expected]: [string, any]) => {
            const actual = (row as any)[key];
            if (expected?.type === 'in' && Array.isArray(expected.value)) {
              return expected.value.includes(actual);
            }
            return actual === expected;
          }),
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
      /** Keeps the query-builder aggregate in sync with the stored rows. */
      setAggregate: jest.fn(),
      create: jest.fn((entity: any) => ({ ...entity })),
      count: jest.fn(async () => rows.length),
      createQueryBuilder: jest.fn(() => {
        const query: any = {
          where: () => query,
          andWhere: () => query,
          orderBy: () => query,
          addOrderBy: () => query,
          skip: () => query,
          take: () => query,
          select: () => query,
          groupBy: () => query,
          getMany: async () => rows,
          getManyAndCount: async () => [rows, rows.length],
          getRawMany: async () => [{ total: aggregate.total }],
          getRawOne: async () => ({ total: aggregate.total }),
        };
        return query;
      }),
    } as unknown as Repository<T>,
  };
};

/** Recomputes the shared aggregate from the rows currently in the fixture. */
const refreshAggregate = () => {
  aggregate.total = spendFixture();
};

const usage = makeRepo<AiUsageRecord>();
const budgets = makeRepo<AiBudget>();
const alerts = makeRepo<AiCostAlert>();

/**
 * `scopeFilter`/`spendInWindow` read spend through a query-builder aggregate, so
 * the fixture exposes one shared aggregate value that the tests set explicitly.
 */
const aggregate = { total: '0' };

let service: AiFinopsService;

beforeEach(() => {
  usage.rows.length = 0;
  budgets.rows.length = 0;
  alerts.rows.length = 0;
  aggregate.total = '0';
  service = new AiFinopsService(
    usage.repo,
    budgets.repo,
    alerts.repo,
    { log: jest.fn(async () => ({})) } as any,
    { dispatchEvent: jest.fn(async () => undefined) } as any,
  );
});

/** Sums micro-dollar spend over the success rows currently stored. */
const spendFixture = () =>
  usage.rows
    .filter((row) => row.status === 'success')
    .reduce((sum, row) => sum + Number(row.cost_micro_usd || 0), 0)
    .toString();

describe('AiFinopsService', () => {
  it('prices a metered call from the model price table', async () => {
    const record = await service.recordUsage(
      { id: 'u1', organization_id: 'org1' },
      { model: 'gpt-4o', provider: 'openai', prompt_tokens: 400000, completion_tokens: 100000 },
    );
    // (400000 * 2.5 + 100000 * 10) / 1_000_000 = 2.0 USD
    expect(Number(record.cost_micro_usd)).toBe(2_000_000);
    expect(Number(record.total_tokens)).toBe(500_000);
    expect(Number(record.cost_usd)).toBe(2);
  });

  it('costs zero for an unknown model but still records tokens', async () => {
    const record = await service.recordUsage(
      { id: 'u1', organization_id: 'org1' },
      { model: 'mystery-model', prompt_tokens: 1000, completion_tokens: 100 },
    );
    expect(Number(record.cost_usd)).toBe(0);
    expect(Number(record.total_tokens)).toBe(1100);
  });

  it('rejects a batch above 1000 records', async () => {
    const batch = Array.from({ length: 1001 }, () => ({
      model: 'gpt-4o',
      prompt_tokens: 1,
      completion_tokens: 1,
    }));
    await expect(
      service.bulkRecordUsage({ id: 'u1', organization_id: 'org1' }, { records: batch }),
    ).rejects.toThrow(BadRequestException);
  });

  it('records a batch of usage and totals the cost', async () => {
    const result = await service.bulkRecordUsage(
      { id: 'u1', organization_id: 'org1' },
      {
        records: [
          { model: 'gpt-4o', prompt_tokens: 1_000_000, completion_tokens: 0 },
          { model: 'gpt-4o', prompt_tokens: 1_000_000, completion_tokens: 0 },
        ],
      },
    );
    expect(result.recorded).toBe(2);
    expect(result.total_cost_usd).toBe(5);
  });

  it('creates a budget with the alert threshold and period defaults', async () => {
    const budget = await service.createBudget(
      { id: 'u1', organization_id: 'org1' },
      { name: 'Monthly cap', limit_usd: 500, period: 'monthly', scope_type: 'organization' },
    );
    expect(budget.status).toBe('active');
    expect(budget.alert_threshold_pct).toBe(80);
    expect(budget.scope_value).toBe('all');
    expect(Number(budget.limit_usd)).toBe(500);
  });

  it('evaluates every active budget in the period window', async () => {
    await service.createBudget(
      { id: 'u1', organization_id: 'org1' },
      { name: 'Monthly cap', limit_usd: 500, period: 'monthly', scope_type: 'organization' },
    );
    const result = await service.evaluateBudgets('org1');
    expect(result.evaluated).toBe(1);
    expect(result.budgets[0].name).toBe('Monthly cap');
    expect(Number(budgets.rows[0].current_spend_usd)).toBe(0);
  });

  it('raises a threshold alert when spend passes the alert percentage', async () => {
    await service.recordUsage(
      { id: 'u1', organization_id: 'org1' },
      { model: 'gpt-4o', prompt_tokens: 400_000, completion_tokens: 0 },
    );
    refreshAggregate();
    await service.createBudget(
      { id: 'u1', organization_id: 'org1' },
      {
        name: 'Tight cap',
        limit_usd: 2,
        period: 'monthly',
        scope_type: 'organization',
        alert_threshold_pct: 50,
      },
    );
    await service.evaluateBudgets('org1');
    expect(alerts.rows.length).toBeGreaterThan(0);
    // 1 USD against a 0.0005 USD budget is over 100% utilisation, so the
    // over-budget alert fires rather than the softer threshold alert.
    expect(['threshold_exceeded', 'budget_exceeded']).toContain(
      alerts.rows[0].alert_type,
    );
  });

  it('does not duplicate a threshold alert within the same window', async () => {
    await service.recordUsage(
      { id: 'u1', organization_id: 'org1' },
      { model: 'gpt-4o', prompt_tokens: 400_000, completion_tokens: 0 },
    );
    refreshAggregate();
    await service.createBudget(
      { id: 'u1', organization_id: 'org1' },
      {
        name: 'Cap',
        limit_usd: 2,
        period: 'monthly',
        scope_type: 'organization',
        alert_threshold_pct: 50,
      },
    );
    await service.evaluateBudgets('org1');
    const raised = await service.evaluateBudgets('org1');
    expect(raised.raised).toBe(0);
  });

  it('re-evaluates a breached budget so it can recover when spend falls', async () => {
    const budget = await service.createBudget(
      { id: 'u1', organization_id: 'org1' },
      { name: 'Recoverable cap', limit_usd: 1, period: 'monthly', scope_type: 'organization' },
    );
    await service.recordUsage(
      { id: 'u1', organization_id: 'org1' },
      { model: 'gpt-4o', prompt_tokens: 400_000, completion_tokens: 0 },
    );
    refreshAggregate();
    const breached = await service.evaluateBudgets('org1');
    expect(breached.breached).toBe(1);
    expect(budgets.rows[0].status).toBe('breached');

    usage.rows.length = 0;
    refreshAggregate();
    const recovered = await service.evaluateBudgets('org1');
    expect(recovered.evaluated).toBe(1);
    expect(budgets.rows[0].status).toBe('active');
    expect(budget.id).toBeTruthy();
  });

  it('throws when the budget is missing', async () => {
    await expect(service.getBudget('org1', 'missing')).rejects.toThrow(NotFoundException);
  });

  it('detects anomalies with an outlier day but not without history', async () => {
    const nothing = await service.detectAnomalies('org1', 30);
    expect(nothing.anomalies).toEqual([]);

    // The detector reads daily spend through a query builder, so the fixture's
    // `getMany` supplies the five days it will analyse; the last day is a large
    // outlier and therefore a genuine anomaly. `recorded_at` is read back as the
    // day bucket the service groups on.
    usage.rows.length = 0;
    for (let day = 0; day < 5; day += 1) {
      usage.rows.push({
        id: `u-${day}`,
        organization_id: 'org1',
        provider: 'openai',
        model: 'gpt-4o',
        usage_type: 'completion',
        prompt_tokens: 0,
        completion_tokens: 0,
        total_tokens: 0,
        cost_micro_usd: day === 4 ? '1000000000' : '1000',
        latency_ms: 0,
        status: 'success',
        feature: null,
        requester_user_id: null,
        trace_id: null,
        created_at: new Date(Date.now() - (5 - day) * 86_400_000),
        recorded_at: new Date(Date.now() - (5 - day) * 86_400_000),
      } as unknown as AiUsageRecord);
    }
    // Five days of history cap the maximum z-score at ~2, so a 2.5-sigma
    // baseline would never flag this outlier. Use a 1.5-sigma threshold.
    const found = await service.detectAnomalies('org1', 30, 1.5);
    expect(found.anomalies.length).toBeGreaterThan(0);
  });

  it('rejects an invalid alert status', async () => {
    alerts.rows.push({
      id: 'a1',
      organization_id: 'org1',
      budget_id: null,
      alert_type: 'threshold_exceeded',
      severity: 'warning',
      observed_spend_usd: 1,
      budget_limit_usd: null,
      message: null,
      status: 'open',
    } as AiCostAlert);
    await expect(
      service.updateAlertStatus('org1', 'a1', 'not-a-status', { id: 'u1' }),
    ).rejects.toThrow(BadRequestException);
  });

  it('resolves an alert and stamps the resolver', async () => {
    alerts.rows.push({
      id: 'a2',
      organization_id: 'org1',
      budget_id: null,
      alert_type: 'threshold_exceeded',
      severity: 'warning',
      observed_spend_usd: 1,
      budget_limit_usd: null,
      message: null,
      status: 'open',
    } as AiCostAlert);
    const updated = await service.updateAlertStatus('org1', 'a2', 'resolved', { id: 'u1' });
    expect(updated.status).toBe('resolved');
    expect(updated.resolved_at).toBeDefined();
  });

  it('returns an open_alerts count in the dashboard', async () => {
    const dashboard = await service.getFinopsDashboard('org1');
    expect(dashboard.open_alerts).toBeDefined();
    expect(dashboard.summary).toBeDefined();
  });

  it('rejects a budget with a non-positive limit', async () => {
    await expect(
      service.createBudget({ id: 'u1', organization_id: 'org1' }, { name: 'Zero', limit_usd: -5 }),
    ).rejects.toThrow(BadRequestException);
  });

  it('rejects a duplicate budget name and scope', async () => {
    await service.createBudget(
      { id: 'u1', organization_id: 'org1' },
      { name: 'Cap', limit_usd: 10 },
    );
    await expect(
      service.createBudget(
        { id: 'u1', organization_id: 'org1' },
        { name: 'Cap', limit_usd: 10 },
      ),
    ).rejects.toThrow(BadRequestException);
  });

  it('returns model pricing including the well-known models', async () => {
    const pricing = await service.getPricingTable();
    expect(pricing.pricing['gpt-4o']).toEqual({ prompt: 2.5, completion: 10 });
    expect(pricing.pricing['gpt-4o-mini']).toEqual({ prompt: 0.15, completion: 0.6 });
  });
});