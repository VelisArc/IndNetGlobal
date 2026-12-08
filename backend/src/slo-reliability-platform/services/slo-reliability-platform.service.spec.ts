import { NotFoundException } from '@nestjs/common';
import {
  ComplianceStatus,
  ErrorBudgetPolicy,
  SLOStatus,
  SLOType,
} from '../entities';
import { SloReliabilityPlatformService } from './slo-reliability-platform.service';

describe('SloReliabilityPlatformService', () => {
  function buildService() {
    let seq = 1;
    const slos: any[] = [];
    const measurements: any[] = [];

    const sloRepo = {
      create: jest.fn((data) => ({ id: `slo-${seq++}`, ...data })),
      save: jest.fn(async (entity) => {
        const idx = slos.findIndex((s) => s.id === entity.id);
        if (idx >= 0) slos[idx] = entity;
        else slos.push(entity);
        return entity;
      }),
      findOne: jest.fn(async ({ where }: any) => {
        return (
          slos.find((s) =>
            Object.entries(where).every(([k, v]) => s[k] === v),
          ) ?? null
        );
      }),
      find: jest.fn(async ({ where }: any) => {
        return slos.filter((s) =>
          Object.entries(where || {}).every(([k, v]) => s[k] === v),
        );
      }),
      update: jest.fn(async (id: string, partial: any) => {
        const s = slos.find((x) => x.id === id);
        if (s) Object.assign(s, partial);
        return { affected: s ? 1 : 0 };
      }),
      remove: jest.fn(async (entity) => {
        const idx = slos.findIndex((s) => s.id === entity.id);
        if (idx >= 0) slos.splice(idx, 1);
      }),
    };

    const measurementRepo = {
      create: jest.fn((data) => ({ id: `m-${seq++}`, ...data })),
      save: jest.fn(async (entity) => {
        measurements.push(entity);
        return entity;
      }),
      find: jest.fn(async ({ where }: any) => {
        return measurements.filter((m) =>
          Object.entries(where || {}).every(([k, v]) => m[k] === v),
        );
      }),
    };

    const auditService = { log: jest.fn().mockResolvedValue({}) };
    const notifications = { broadcast: jest.fn().mockResolvedValue({ sent: 1 }) };
    const webhooks = { dispatchEvent: jest.fn().mockResolvedValue(undefined) };

    const service = new SloReliabilityPlatformService(
      sloRepo as any,
      measurementRepo as any,
      auditService as any,
      notifications as any,
      webhooks as any,
    );

    return { service, notifications, webhooks, slos };
  }

  it('creates an SLO with full initial error budget and 100% compliance score', async () => {
    const { service } = buildService();
    const created = await service.createSLO(
      {
        slo_name: 'Checkout API Availability',
        slo_type: SLOType.AVAILABILITY,
        target_value: 99.9,
        error_budget_percent: 5,
        error_budget_policy_type: ErrorBudgetPolicy.SLOW_DOWN,
        service_name: 'checkout-api',
      },
      'org-1',
      'user-1',
    );
    expect(created.status).toBe(SLOStatus.ACTIVE);
    expect(created.error_budget_remaining_percent).toBe(5);
    expect(created.compliance_score).toBe(100);
  });

  it('evaluates lower-is-better latency SLOs and decrements error budget on breach', async () => {
    const { service, notifications, webhooks } = buildService();
    const slo = await service.createSLO(
      {
        slo_name: 'P99 Latency',
        slo_type: SLOType.LATENCY,
        target_value: 250,
        target_unit: 'ms',
        error_budget_percent: 10,
      },
      'org-1',
      'user-1',
    );

    const ok = await service.recordMeasurement(
      slo.id,
      'org-1',
      180,
      new Date('2026-12-08T10:00:00Z'),
    );
    expect(ok.is_compliant).toBe(true);
    expect(ok.compliance_status).toBe(ComplianceStatus.COMPLIANT);
    expect(ok.error_budget_remaining_percent).toBe(10);

    // 1 compliant + 1 non-compliant -> 50% compliance -> budget exhausted (10 - 50 -> 0)
    const breach = await service.recordMeasurement(
      slo.id,
      'org-1',
      420,
      new Date('2026-12-08T11:00:00Z'),
    );
    expect(breach.is_compliant).toBe(false);
    expect(breach.compliance_score).toBe(50);
    expect(breach.error_budget_remaining_percent).toBe(0);
    expect(breach.compliance_status).toBe(ComplianceStatus.NON_COMPLIANT);
    expect(notifications.broadcast).toHaveBeenCalled();
    expect(webhooks.dispatchEvent).toHaveBeenCalledWith(
      'org-1',
      'slo.breached',
      expect.objectContaining({ slo_id: slo.id }),
    );
  });

  it('throws NotFoundException for unknown SLO', async () => {
    const { service } = buildService();
    await expect(service.getSLO('missing', 'org-1')).rejects.toThrow(
      NotFoundException,
    );
  });
});
