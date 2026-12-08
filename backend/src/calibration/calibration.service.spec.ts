import { BadRequestException, ConflictException, NotFoundException } from '@nestjs/common';
import { CalibrationService } from './calibration.service';

function makeRepo(initial: any[] = []) {
  let seq = 1;
  const rows = [...initial];
  return {
    rows,
    create: jest.fn((data) => ({ id: `id-${seq++}`, ...data })),
    save: jest.fn(async (entity) => {
      const idx = rows.findIndex((r) => r.id === entity.id);
      if (idx >= 0) rows[idx] = entity;
      else rows.push(entity);
      return entity;
    }),
    findOne: jest.fn(async ({ where }: any) => {
      return (
        rows.find((r) =>
          Object.entries(where).every(([k, v]) => r[k] === v),
        ) ?? null
      );
    }),
    find: jest.fn(async ({ where }: any) => {
      return rows.filter((r) =>
        Object.entries(where || {}).every(([k, v]) => r[k] === v),
      );
    }),
    count: jest.fn(async ({ where }: any) => {
      return rows.filter((r) =>
        Object.entries(where || {}).every(([k, v]) => r[k] === v),
      ).length;
    }),
    update: jest.fn(async (where: any, partial: any) => {
      for (const r of rows) {
        if (Object.entries(where).every(([k, v]) => r[k] === v)) {
          Object.assign(r, partial);
        }
      }
      return { affected: 1 };
    }),
    createQueryBuilder: jest.fn(() => {
      let filtered = [...rows];
      const qb: any = {
        where: jest.fn((_sql, params) => {
          if (params?.orgId) {
            filtered = filtered.filter((r) => r.organization_id === params.orgId);
          }
          return qb;
        }),
        andWhere: jest.fn((sql, params) => {
          if (params?.category) filtered = filtered.filter((r) => r.category === params.category);
          if (params?.status) filtered = filtered.filter((r) => r.status === params.status);
          if (params?.risk_class) filtered = filtered.filter((r) => r.risk_class === params.risk_class);
          if (params?.instrument_id) filtered = filtered.filter((r) => r.instrument_id === params.instrument_id);
          if (params?.term && sql.includes('instrument_code')) {
            const q = String(params.term).replace(/%/g, '');
            filtered = filtered.filter((r) =>
              `${r.instrument_code} ${r.name} ${r.serial_number}`.toLowerCase().includes(q),
            );
          }
          return qb;
        }),
        orderBy: jest.fn(() => qb),
        skip: jest.fn((n) => {
          filtered = filtered.slice(n);
          return qb;
        }),
        take: jest.fn((n) => {
          filtered = filtered.slice(0, n);
          return qb;
        }),
        getMany: jest.fn(async () => filtered),
        getManyAndCount: jest.fn(async () => [filtered, filtered.length]),
      };
      return qb;
    }),
  };
}

describe('CalibrationService', () => {
  const actor = { id: 'user-1', email: 'qa@indnet.io', organization_id: 'org-1' };

  function buildService() {
    const instrumentRepo = makeRepo();
    const eventRepo = makeRepo();
    const ootRepo = makeRepo();
    const auditService = { log: jest.fn().mockResolvedValue({}) };
    const qualityService = {
      createNcr: jest.fn().mockResolvedValue({ id: 'ncr-101', ncr_number: 'NCR-20261208-00001' }),
    };
    const notifications = { broadcast: jest.fn().mockResolvedValue({ sent: 1 }) };
    const webhooks = { dispatchEvent: jest.fn().mockResolvedValue(undefined) };

    const service = new CalibrationService(
      instrumentRepo as any,
      eventRepo as any,
      ootRepo as any,
      auditService as any,
      qualityService as any,
      notifications as any,
      webhooks as any,
    );
    return { service, instrumentRepo, eventRepo, ootRepo, auditService, qualityService, notifications, webhooks };
  }

  it('creates an instrument and rejects duplicate instrument_code within the same org', async () => {
    const { service } = buildService();
    const created = await service.createInstrument('org-1', actor, {
      instrument_code: 'CAL-001',
      name: 'Micrometer',
      category: 'dimensional',
      tolerance_abs: 0.01,
      expanded_uncertainty: 0.002,
      risk_class: 'A',
    });
    expect(created.instrument_code).toBe('CAL-001');
    expect(created.status).toBe('active');

    await expect(
      service.createInstrument('org-1', actor, {
        instrument_code: 'CAL-001',
        name: 'Duplicate',
        category: 'dimensional',
      }),
    ).rejects.toThrow(ConflictException);
  });

  it('records a clean calibration event, computes TUR, and updates next_due_date', async () => {
    const { service, webhooks } = buildService();
    const inst = await service.createInstrument('org-1', actor, {
      instrument_code: 'CAL-002',
      name: 'Pressure Gauge',
      category: 'pressure',
      tolerance_abs: 0.5,
      expanded_uncertainty: 0.1,
      calibration_interval_days: 180,
      risk_class: 'B',
    });

    const outcome = await service.recordEvent('org-1', inst.id, actor, {
      event_type: 'periodic',
      performed_date: '2026-12-01T00:00:00Z',
      points: [{ reference: 100, as_found: 100.1, as_left: 100.0 }],
    });

    expect(outcome.event.result).toBe('pass');
    expect(outcome.event.oot).toBe(false);
    expect(outcome.evaluation.tur).toBe(5);
    expect(outcome.evaluation.tur_verdict).toBe('ok');
    expect(outcome.oot_assessment).toBeNull();
    expect(outcome.instrument.event_count).toBe(1);
    expect(webhooks.dispatchEvent).toHaveBeenCalledWith(
      'org-1',
      'calibration.event_recorded',
      expect.objectContaining({ instrument_id: inst.id, oot: false }),
    );
  });

  it('auto-quarantines instrument, creates OOT assessment, and opens Quality NCR when OOT is detected', async () => {
    const { service, qualityService, notifications, webhooks } = buildService();
    const inst = await service.createInstrument('org-1', actor, {
      instrument_code: 'CAL-003',
      name: 'Critical Torque Wrench',
      category: 'torque',
      tolerance_abs: 0.5,
      expanded_uncertainty: 0.1,
      calibration_interval_days: 365,
      risk_class: 'A',
    });

    // Prior good calibration 30 days earlier
    await service.recordEvent('org-1', inst.id, actor, {
      event_type: 'initial',
      performed_date: '2026-11-01T00:00:00Z',
      points: [{ reference: 50, as_found: 50.1 }],
    });

    const ootOutcome = await service.recordEvent('org-1', inst.id, actor, {
      event_type: 'periodic',
      performed_date: '2026-12-01T00:00:00Z',
      points: [{ reference: 50, as_found: 52.0 }],
      impacted_items: ['LOT-9001'],
    });

    expect(ootOutcome.event.oot).toBe(true);
    expect(ootOutcome.event.result).toBe('fail');
    expect(ootOutcome.instrument.status).toBe('quarantined');
    expect(ootOutcome.instrument.oot_count).toBe(1);
    expect(ootOutcome.oot_assessment).not.toBeNull();
    expect(ootOutcome.oot_assessment?.affected_days).toBe(30);
    expect(ootOutcome.oot_assessment?.ncr_id).toBe('ncr-101');
    expect(qualityService.createNcr).toHaveBeenCalledWith(
      expect.objectContaining({ organization_id: 'org-1' }),
      expect.objectContaining({ severity: 'critical' }),
    );
    expect(notifications.broadcast).toHaveBeenCalled();
    expect(webhooks.dispatchEvent).toHaveBeenCalledWith(
      'org-1',
      'calibration.oot_detected',
      expect.objectContaining({ ncr_id: 'ncr-101', affected_days: 30 }),
    );

    // Review and close OOT assessment, releasing the quarantined instrument
    const closed = await service.reviewOotAssessment(
      'org-1',
      ootOutcome.oot_assessment!.id,
      actor,
      {
        status: 'closed',
        root_cause: 'Spring fatigue',
        disposition: 'Re-calibrated and verified',
        capa_ref: 'CAPA-2026-12',
        release_instrument: true,
      },
    );
    expect(closed.status).toBe('closed');
    const refreshed = await service.getInstrument('org-1', inst.id);
    expect(refreshed.instrument.status).toBe('active');
  });

  it('rejects reviewing a closed OOT assessment or missing instrument', async () => {
    const { service } = buildService();
    await expect(service.getInstrument('org-1', 'missing-id')).rejects.toThrow(NotFoundException);
    const inst = await service.createInstrument('org-1', actor, {
      instrument_code: 'CAL-004',
      name: 'Thermometer',
      category: 'temperature',
      tolerance_abs: 0.2,
    });
    const res = await service.recordEvent('org-1', inst.id, actor, {
      event_type: 'periodic',
      points: [{ reference: 25, as_found: 26.0 }],
    });
    await service.reviewOotAssessment('org-1', res.oot_assessment!.id, actor, { status: 'closed' });
    await expect(
      service.reviewOotAssessment('org-1', res.oot_assessment!.id, actor, { status: 'open' }),
    ).rejects.toThrow(BadRequestException);
  });
});
