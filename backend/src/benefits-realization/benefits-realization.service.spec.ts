import { BadRequestException, NotFoundException } from '@nestjs/common';
import { Repository } from 'typeorm';
import {
  BenefitInitiative,
  BenefitMeasurement,
  BenefitMilestone,
} from './entities';
import { BenefitsRealizationService } from './benefits-realization.service';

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

const initiatives = makeRepo<BenefitInitiative>();
const measurements = makeRepo<BenefitMeasurement>();
const milestones = makeRepo<BenefitMilestone>();

let service: BenefitsRealizationService;

beforeEach(() => {
  initiatives.rows.length = 0;
  measurements.rows.length = 0;
  milestones.rows.length = 0;
  service = new BenefitsRealizationService(
    initiatives.repo,
    measurements.repo,
    milestones.repo,
    { log: jest.fn(async () => ({})) } as any,
    { dispatchEvent: jest.fn(async () => undefined) } as any,
  );
});

describe('BenefitsRealizationService', () => {
  it('creates an initiative initialised to its baseline', async () => {
    const saved = await service.createInitiative(
      { id: 'u1', organization_id: 'org1' },
      { name: 'Consolidate warehousing', baseline_value: 500, target_value: 1000 },
    );
    expect(saved.status).toBe('planned');
    expect(saved.current_value).toBe(500);
    expect(saved.target_value).toBe(1000);
  });

  it('recomputes realization percentage on each measurement', async () => {
    const saved = await service.createInitiative(
      { id: 'u1', organization_id: 'org1' },
      { name: 'Save energy', target_value: 1000 },
    );
    await service.recordMeasurement('org1', saved.id, { id: 'u1' }, { period: '2026-Q4', period_value: 250 });
    expect(Number(initiatives.rows[0].realization_percentage)).toBe(25);

    await service.recordMeasurement('org1', saved.id, { id: 'u1' }, { period: '2027-Q1', period_value: 750 });
    expect(Number(initiatives.rows[0].realization_percentage)).toBe(100);
    expect(Number(initiatives.rows[0].realized_value)).toBe(1000);
    expect(initiatives.rows[0].status).toBe('realized');
  });

  it('rejects a duplicate measurement period', async () => {
    const saved = await service.createInitiative(
      { id: 'u1', organization_id: 'org1' },
      { name: 'Dup', target_value: 10 },
    );
    await service.recordMeasurement('org1', saved.id, { id: 'u1' }, { period: '2026-Q4', period_value: 1 });
    await expect(
      service.recordMeasurement('org1', saved.id, { id: 'u1' }, { period: '2026-Q4', period_value: 2 }),
    ).rejects.toThrow(BadRequestException);
  });

  it('marks an initiative at_risk when the target date has passed', async () => {
    const saved = await service.createInitiative(
      { id: 'u1', organization_id: 'org1' },
      { name: 'Late', target_value: 1000, target_date: '2020-01-01' },
    );
    await service.recordMeasurement('org1', saved.id, { id: 'u1' }, { period: '2026-Q4', period_value: 100 });
    expect(initiatives.rows[0].status).toBe('at_risk');
  });

  it('requires a target for a linear forecast', () => {
    const forecast = (service as any).forecastRealization(
      { target_value: 100, realization_percentage: 0 } as BenefitInitiative,
      [],
    );
    expect(forecast.confidence).toBe('low');
  });

  it('forecasts realisation from a positive trend', () => {
    const forecast = (service as any).forecastRealization(
      { target_value: 100, realization_target_percentage: 80 } as BenefitInitiative,
      [
        { cumulative_value: 0 } as BenefitMeasurement,
        { cumulative_value: 40 } as BenefitMeasurement,
        { cumulative_value: 80 } as BenefitMeasurement,
        { cumulative_value: 120 } as BenefitMeasurement,
      ],
    );
    expect(forecast.projected_realization_percentage).toBeGreaterThan(80);
    expect(forecast.confidence).toBe('high');
  });

  it('rolls up a portfolio summary', async () => {
    const saved = await service.createInitiative(
      { id: 'u1', organization_id: 'org1' },
      { name: 'Rollup initiative', target_value: 200 },
    );
    await service.recordMeasurement('org1', saved.id, { id: 'u1' }, {
      period: '2026-Q4',
      period_value: 100,
      avoided_cost: 50,
      investment: 25,
    });
    const summary = await service.getPortfolioSummary('org1');
    expect(summary.total).toBe(1);
    expect(summary.target_value).toBe(200);
    expect(summary.realized_value).toBe(100);
    expect(summary.avoided_cost).toBe(50);
    expect(summary.investment_to_date).toBe(25);
    expect(summary.net_value).toBe(125);
    expect(summary.portfolio_realization_rate).toBe(50);
  });

  it('throws when the initiative is missing', async () => {
    await expect(service.getInitiative('org1', 'missing')).rejects.toThrow(NotFoundException);
  });

  it('completes a milestone', async () => {
    const saved = await service.createInitiative(
      { id: 'u1', organization_id: 'org1' },
      { name: 'Milestone test', target_value: 1 },
    );
    const milestone = await service.addMilestone('org1', saved.id, { id: 'u1' }, { name: 'Kickoff' });
    const updated = await service.updateMilestone('org1', saved.id, milestone.id, { id: 'u1' }, {
      status: 'completed',
    });
    expect(updated.status).toBe('completed');
    expect(updated.completed_at).toBeDefined();
  });
});