import { SloReliabilityPlatformService } from './services/slo-reliability-platform.service';
import {
  ComplianceStatus,
  ErrorBudgetPolicy,
  SLOStatus,
  SLOType,
  ServiceLevelObjective,
} from './entities';

describe('SloReliabilityPlatformService', () => {
  const makeSlo = (overrides: Partial<ServiceLevelObjective> = {}): ServiceLevelObjective =>
    ({
      id: '11111111-2222-3333-4444-555555555555',
      organization_id: 'org-1',
      created_by_id: 'user-1',
      slo_name: 'Checkout API Availability',
      description: 'Core checkout endpoint uptime SLO',
      slo_type: SLOType.AVAILABILITY,
      status: SLOStatus.ACTIVE,
      service_name: 'checkout-api',
      service_version: '1.0.0',
      slo_definition: {},
      target_value: 99.9,
      target_unit: '%',
      measurement_window: {},
      error_budget_policy: {},
      indicators: [],
      alerts: [],
      error_budget_policy_type: ErrorBudgetPolicy.ALERT_ONLY,
      error_budget_percent: 5,
      error_budget_remaining_percent: 5,
      current_value: 0,
      compliance_score: 100,
      compliance_status: ComplianceStatus.COMPLIANT,
      total_measurements: 0,
      compliant_measurements: 0,
      non_compliant_measurements: 0,
      last_measurement_at: new Date(),
      owner_team: 'sre-core',
      stakeholder_team: 'platform',
      created_at: new Date(),
      updated_at: new Date(),
      ...overrides,
    }) as ServiceLevelObjective;

  it('evaluates latency SLOs as lower-is-better and availability SLOs as higher-is-better', async () => {
    const latencySlo = makeSlo({
      slo_type: SLOType.LATENCY,
      target_value: 200,
      target_unit: 'ms',
    });
    const sloRepo: any = {
      findOne: jest.fn().mockResolvedValue(latencySlo),
      update: jest.fn().mockResolvedValue({}),
    };
    const measurementRepo: any = {
      create: jest.fn((x: any) => ({ id: 'm-1', ...x })),
      save: jest.fn((x: any) => Promise.resolve(x)),
    };

    const svc = new SloReliabilityPlatformService(sloRepo, measurementRepo);
    const res = await svc.recordMeasurement(latencySlo.id, 'org-1', 150, new Date());

    expect(res.is_compliant).toBe(true);
    expect(res.compliance_status).toBe(ComplianceStatus.COMPLIANT);
  });

  it('raises notification, webhook, and Decision Register record when SLO error budget is exhausted', async () => {
    const slo = makeSlo({
      total_measurements: 9,
      compliant_measurements: 7,
      non_compliant_measurements: 2,
      error_budget_percent: 1,
      error_budget_remaining_percent: 1,
    });
    const sloRepo: any = {
      findOne: jest.fn().mockResolvedValue(slo),
      update: jest.fn().mockResolvedValue({}),
    };
    const measurementRepo: any = {
      create: jest.fn((x: any) => ({ id: 'm-breach', ...x })),
      save: jest.fn((x: any) => Promise.resolve(x)),
    };
    const notifications: any = { broadcast: jest.fn().mockResolvedValue({}) };
    const webhooks: any = { dispatchEvent: jest.fn().mockResolvedValue({}) };
    const decisions: any = { createDecision: jest.fn().mockResolvedValue({ id: 'dec-1' }) };

    const svc = new SloReliabilityPlatformService(
      sloRepo,
      measurementRepo,
      undefined,
      notifications,
      webhooks,
      decisions,
    );

    const res = await svc.recordMeasurement(slo.id, 'org-1', 98.0, new Date());

    expect(res.is_compliant).toBe(false);
    expect(res.compliance_status).toBe(ComplianceStatus.NON_COMPLIANT);
    expect(notifications.broadcast).toHaveBeenCalledTimes(1);
    expect(webhooks.dispatchEvent).toHaveBeenCalledWith(
      'org-1',
      'slo.breached',
      expect.objectContaining({ slo_id: slo.id }),
    );
    expect(decisions.createDecision).toHaveBeenCalledWith(
      { organization_id: 'org-1', id: 'user-1' },
      expect.objectContaining({
        reference: `SLO-${slo.id.slice(0, 36)}`,
        category: 'operational',
        impact: 'critical',
        linked_records: [{ type: 'service_level_objective', id: slo.id }],
      }),
    );
  });

  it('swallows Decision Register errors without rolling back measurement commit', async () => {
    const slo = makeSlo({
      total_measurements: 9,
      compliant_measurements: 6,
      non_compliant_measurements: 3,
      error_budget_percent: 1,
      error_budget_remaining_percent: 0,
    });
    const sloRepo: any = {
      findOne: jest.fn().mockResolvedValue(slo),
      update: jest.fn().mockResolvedValue({}),
    };
    const measurementRepo: any = {
      create: jest.fn((x: any) => ({ id: 'm-breach-2', ...x })),
      save: jest.fn((x: any) => Promise.resolve(x)),
    };
    const decisions: any = {
      createDecision: jest.fn().mockRejectedValue(new Error('duplicate reference')),
    };

    const svc = new SloReliabilityPlatformService(
      sloRepo,
      measurementRepo,
      undefined,
      undefined,
      undefined,
      decisions,
    );

    await expect(
      svc.recordMeasurement(slo.id, 'org-1', 95.0, new Date()),
    ).resolves.toMatchObject({
      measurementId: 'm-breach-2',
      compliance_status: ComplianceStatus.NON_COMPLIANT,
    });
  });

  it('sweeps active SLOs in evaluateErrorBudgets and raises remediation decisions for exhausted budgets', async () => {
    const okSlo = makeSlo({
      id: '22222222-2222-3333-4444-555555555555',
      compliance_status: ComplianceStatus.COMPLIANT,
      error_budget_remaining_percent: 4,
    });
    const riskSlo = makeSlo({
      id: '33333333-2222-3333-4444-555555555555',
      compliance_status: ComplianceStatus.AT_RISK,
      error_budget_remaining_percent: 0.5,
    });
    const exhaustedSlo = makeSlo({
      id: '44444444-2222-3333-4444-555555555555',
      compliance_status: ComplianceStatus.NON_COMPLIANT,
      error_budget_remaining_percent: 0,
      compliance_score: 75,
    });
    const sloRepo: any = {
      find: jest.fn().mockResolvedValue([okSlo, riskSlo, exhaustedSlo]),
    };
    const measurementRepo: any = {};
    const decisions: any = { createDecision: jest.fn().mockResolvedValue({ id: 'dec-2' }) };

    const svc = new SloReliabilityPlatformService(
      sloRepo,
      measurementRepo,
      undefined,
      undefined,
      undefined,
      decisions,
    );

    const summary = await svc.evaluateErrorBudgets('org-1');
    expect(summary).toEqual({
      evaluated: 3,
      at_risk: 1,
      exhausted: 1,
      decisions_raised: 1,
    });
    expect(decisions.createDecision).toHaveBeenCalledTimes(1);
  });
});
