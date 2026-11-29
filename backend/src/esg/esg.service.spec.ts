import { BadRequestException, ConflictException } from '@nestjs/common';
import { EsgService } from './esg.service';
import { EmissionRecord } from './entities/emission-record.entity';
import { EsgTarget } from './entities/esg-target.entity';
import { SupplierEsgAssessment } from './entities/supplier-esg-assessment.entity';

const actor = { id: 'user-1', organization_id: 'org-1' };

function makeRepo() {
  return {
    find: jest.fn().mockResolvedValue([]),
    findOne: jest.fn().mockResolvedValue(null),
    create: jest.fn((value) => ({ id: 'row-1', version: 1, ...value })),
    save: jest.fn(async (value) => (Array.isArray(value) ? value : { id: value.id || 'row-1', ...value })),
    remove: jest.fn(async (value) => value),
    createQueryBuilder: jest.fn(() => ({
      where: jest.fn().mockReturnThis(),
      andWhere: jest.fn().mockReturnThis(),
      orderBy: jest.fn().mockReturnThis(),
      addOrderBy: jest.fn().mockReturnThis(),
      take: jest.fn().mockReturnThis(),
      getMany: jest.fn().mockResolvedValue([]),
      getOne: jest.fn().mockResolvedValue(null),
    })),
  };
}

function makeService(overrides: {
  emissions?: any;
  assessments?: any;
  targets?: any;
  dataSource?: any;
  webhooks?: any;
  audit?: any;
}) {
  const emissionRepo = { ...makeRepo(), ...(overrides.emissions || {}) };
  const assessmentRepo = { ...makeRepo(), ...(overrides.assessments || {}) };
  const targetRepo = { ...makeRepo(), ...(overrides.targets || {}) };
  const dataSource = overrides.dataSource ?? {
    transaction: async (fn: any) =>
      fn({
        getRepository: (entity: any) => {
          if (entity === EsgTarget) return targetRepo;
          if (entity === EmissionRecord) return emissionRepo;
          return assessmentRepo;
        },
      }),
  };
  const webhooks = overrides.webhooks ?? {
    dispatchEvent: jest.fn().mockResolvedValue(undefined),
  };
  const audit = overrides.audit ?? { log: jest.fn().mockResolvedValue({}) };

  const service = new EsgService(
    emissionRepo as any,
    assessmentRepo as any,
    targetRepo as any,
    dataSource as any,
    audit as any,
    webhooks as any,
  );
  return { service, emissionRepo, assessmentRepo, targetRepo, webhooks, audit };
}

describe('EsgService', () => {
  it('records an emission using the reference freight factor and emits an event', async () => {
    const { service, webhooks, audit } = makeService({});

    const record = await service.recordEmission(actor, {
      activity_type: 'freight',
      mode: 'road',
      activity_value: 500,
      activity_unit: 'tonne_km',
      data_quality: 'calculated',
    });

    expect(record.emissions_kgco2e).toBe(52);
    expect(record.emission_factor).toBe(0.104);
    expect(record.factor_unit).toBe('tonne_km');
    expect(record.scope).toBe('scope3');
    expect(record.record_number.startsWith('EMI-')).toBe(true);
    expect(record.emissions_tonneco2e).toBe(0.05);
    expect(webhooks.dispatchEvent).toHaveBeenCalledWith(
      'org-1',
      'esg.emission_recorded',
      expect.objectContaining({ emissions_kgco2e: 52, activity_detail: 'Road freight' }),
    );
    expect(audit.log).toHaveBeenCalledWith(
      expect.objectContaining({ action: 'esg.emission_recorded' }),
    );
  });

  it('accepts a caller-supplied factor override bounded by the ceiling', async () => {
    const { service } = makeService({});

    const record = await service.recordEmission(actor, {
      activity_type: 'freight',
      mode: 'sea',
      activity_value: 100,
      activity_unit: 'tonne_km',
      emission_factor: 0.05,
    });
    expect(record.emission_factor).toBe(0.05);
    expect(record.emissions_kgco2e).toBe(5);

    await expect(
      service.recordEmission(actor, {
        activity_type: 'freight',
        mode: 'sea',
        activity_value: 100,
        activity_unit: 'tonne_km',
        emission_factor: 0,
      }),
    ).rejects.toThrow(BadRequestException);

    await expect(
      service.recordEmission(actor, {
        activity_type: 'freight',
        mode: 'sea',
        activity_value: 100,
        activity_unit: 'tonne_km',
        emission_factor: 10001,
      }),
    ).rejects.toThrow(/<= 10000/);
  });

  it('rejects an unsupported emission factor combination', async () => {
    const { service } = makeService({});
    await expect(
      service.recordEmission(actor, {
        activity_type: 'freight',
        mode: 'pipeline',
        activity_value: 10,
        activity_unit: 'tonne_km',
      }),
    ).rejects.toThrow(BadRequestException);
  });

  it('computes freight emissions from weight and distance', async () => {
    const { service } = makeService({});
    const record = await service.recordFreightEmission(actor, {
      origin: 'Pune',
      destination: 'Delhi',
      actual_weight_kg: 12000,
      distance_km: 1450,
      mode: 'road',
    });

    expect(record.freight.tonne_km).toBe(17400);
    expect(record.emissions_kgco2e).toBe(1809.6);
    expect(record.mode).toBe('road');
    expect(record.notes).toContain('Pune');
  });

  it('creates a supplier assessment with a weighted overall score and approves it once', async () => {
    const stored: any[] = [];
    const assessmentRepo = {
      ...makeRepo(),
      findOne: jest.fn(async () => stored[0] ?? null),
      save: jest.fn(async (value) => {
        if (!stored.includes(value)) stored.push(value);
        return value;
      }),
    };
    const { service, webhooks } = makeService({ assessments: assessmentRepo });

    const created = await service.createAssessment(actor, {
      supplier_name: 'GreenMetals Pvt Ltd',
      assessment_date: '2026-11-20',
      environment_score: 80,
      social_score: 60,
      governance_score: 70,
      renewable_energy_pct: 35,
      waste_recycled_pct: 62,
      certifications: [
        { name: 'ISO 14001', issuer: 'TUV', valid_until: '2027-06-30', verified: false },
      ],
    });

    expect(created.overall_score).toBe(71); // 0.4*80 + 0.3*60 + 0.3*70
    expect(created.status).toBe('draft');

    const approved = await service.approveAssessment(actor, created.id);
    expect(approved.status).toBe('approved');
    expect(webhooks.dispatchEvent).toHaveBeenCalledWith(
      'org-1',
      'esg.assessment_approved',
      expect.objectContaining({ supplier_name: 'GreenMetals Pvt Ltd' }),
    );

    await expect(service.approveAssessment(actor, created.id)).rejects.toThrow(
      ConflictException,
    );
  });

  it('rejects E/S/G scores outside the 0-100 range', async () => {
    const { service } = makeService({});
    await expect(
      service.createAssessment(actor, {
        supplier_name: 'OverScored Ltd',
        assessment_date: '2026-11-20',
        environment_score: 140,
        social_score: 10,
        governance_score: 10,
      }),
    ).rejects.toThrow(/between 0 and 100/);
  });

  it('toggles a single certification inside the array', async () => {
    const assessment = {
      id: 'a-1',
      organization_id: 'org-1',
      supplier_name: 'GreenMetals',
      status: 'draft',
      version: 2,
      certifications: [
        { name: 'ISO 14001', issuer: 'TUV', valid_until: '2027-06-30', verified: false },
        { name: 'ISO 50001', issuer: 'BSI', valid_until: '2028-01-31', verified: false },
      ],
    };
    const { service } = makeService({
      assessments: { ...makeRepo(), findOne: jest.fn().mockResolvedValue(assessment) },
    });

    const updated = await service.verifyCertification(actor, 'a-1', {
      certification_index: 1,
      verified: true,
    });
    expect(updated.certifications[0].verified).toBe(false);
    expect(updated.certifications[1].verified).toBe(true);
    expect(updated.version).toBe(3);

    await expect(
      service.verifyCertification(actor, 'a-1', { certification_index: 5, verified: true }),
    ).rejects.toThrow(BadRequestException);
  });

  it('creates a target only when the period advances and the direction is coherent', async () => {
    const { service } = makeService({});
    const target = await service.createTarget(actor, {
      title: 'Cut scope 1 emissions 30% by FY27',
      target_type: 'emissions_reduction',
      baseline_value: 500000,
      baseline_period: '2025',
      target_value: 350000,
      target_period: '2027',
      unit: 'kgco2e',
    });
    expect(target.target_period).toBe('2027');
    expect(target.progress_pct).toBe(0);

    await expect(
      service.createTarget(actor, {
        title: 'Backwards reduction',
        target_type: 'emissions_reduction',
        baseline_value: 100,
        baseline_period: '2027',
        target_value: 50,
        target_period: '2026',
        unit: 'kgco2e',
      }),
    ).rejects.toThrow(/must be after baseline_period/);

    await expect(
      service.createTarget(actor, {
        title: 'Reduction that increases',
        target_type: 'emissions_reduction',
        baseline_value: 100,
        baseline_period: '2025',
        target_value: 150,
        target_period: '2026',
        unit: 'kgco2e',
      }),
    ).rejects.toThrow(/target_value below baseline_value/);
  });

  it('refreshes target progress from measured emissions inside a transaction', async () => {
    const target = {
      id: 't-1',
      organization_id: 'org-1',
      title: 'Cut scope 1 emissions',
      target_type: 'emissions_reduction',
      baseline_value: 1000,
      baseline_period: '2025',
      target_value: 700,
      target_period: '2026-11',
      unit: 'kgco2e',
      status: 'off_track',
      progress_pct: 0,
      version: 3,
    };
    const emissions = {
      id: 'e-1',
      organization_id: 'org-1',
      emissions_kgco2e: 1000,
      recorded_at: new Date('2026-11-05T00:00:00Z'),
    };

    const targetRepo = { ...makeRepo(), findOne: jest.fn().mockResolvedValue(target) };
    const emissionRepo = { ...makeRepo(), find: jest.fn().mockResolvedValue([emissions]) };
    const { service, webhooks } = makeService({ emissions: emissionRepo, targets: targetRepo });

    const refreshed = await service.refreshTarget(actor, 't-1');

    // baseline 1000 -> goal 700, measured 1000: no progress, still off track.
    expect(refreshed.progress_pct).toBe(0);
    expect(refreshed.status).toBe('off_track');
    expect(refreshed.version).toBe(4);
    expect(webhooks.dispatchEvent).not.toHaveBeenCalled();
  });

  it('marks a target achieved once the measured metric meets the goal', async () => {
    const target = {
      id: 't-2',
      organization_id: 'org-1',
      title: 'Renewable share',
      target_type: 'renewable_energy',
      baseline_value: 10,
      baseline_period: '2025',
      target_value: 40,
      target_period: '2026',
      unit: 'pct',
      status: 'off_track',
      progress_pct: 0,
      version: 1,
    };
    const assessments = [
      {
        id: 'a-1',
        organization_id: 'org-1',
        supplier_name: 'GreenMetals',
        assessment_date: '2026-10-01',
        renewable_energy_pct: 55,
        waste_recycled_pct: 40,
        status: 'approved',
      },
    ];
    const targetRepo = { ...makeRepo(), findOne: jest.fn().mockResolvedValue(target) };
    const assessmentRepo = { ...makeRepo(), find: jest.fn().mockResolvedValue(assessments) };
    const { service, webhooks } = makeService({
      assessments: assessmentRepo,
      targets: targetRepo,
    });

    const refreshed = await service.refreshTarget(actor, 't-2');
    expect(refreshed.progress_pct).toBe(100);
    expect(refreshed.status).toBe('achieved');
    expect(webhooks.dispatchEvent).toHaveBeenCalledWith(
      'org-1',
      'esg.target_status_changed',
      expect.objectContaining({ previous_status: 'off_track', status: 'achieved' }),
    );
  });

  it('summarises emissions by scope and builds a 12 month series', async () => {
    const now = new Date();
    const monthKey = `${now.getUTCFullYear()}-${String(now.getUTCMonth() + 1).padStart(2, '0')}`;
    const emissions = [
      {
        id: 'e-1',
        organization_id: 'org-1',
        scope: 'scope1',
        mode: 'other',
        activity_value: 100,
        emissions_kgco2e: 268,
        recorded_at: now,
      },
      {
        id: 'e-2',
        organization_id: 'org-1',
        scope: 'scope2',
        mode: 'electricity',
        activity_value: 1000,
        emissions_kgco2e: 710,
        recorded_at: now,
      },
    ];
    const assessments = [
      {
        id: 'a-1',
        organization_id: 'org-1',
        supplier_name: 'GreenMetals',
        status: 'approved',
        overall_score: 71,
        environment_score: 80,
        social_score: 60,
        governance_score: 70,
        renewable_energy_pct: 35,
        waste_recycled_pct: 62,
      },
    ];
    const targets = [
      { id: 't-1', organization_id: 'org-1', status: 'on_track', progress_pct: 90 },
      { id: 't-2', organization_id: 'org-1', status: 'off_track', progress_pct: 10 },
    ];
    const { service } = makeService({
      emissions: { ...makeRepo(), find: jest.fn().mockResolvedValue(emissions) },
      assessments: { ...makeRepo(), find: jest.fn().mockResolvedValue(assessments) },
      targets: { ...makeRepo(), find: jest.fn().mockResolvedValue(targets) },
    });

    const summary = await service.getSummary('org-1', 10000000);

    expect(summary.emissions.total_kgco2e).toBe(978);
    expect(summary.emissions.by_scope.scope1).toBe(268);
    expect(summary.emissions.by_scope.scope2).toBe(710);
    expect(summary.suppliers.average_overall_score).toBe(71);
    expect(summary.targets.on_track).toBe(1);
    expect(summary.targets.off_track).toBe(1);
    expect(summary.monthly_series).toHaveLength(12);
    const current = summary.monthly_series.find((m) => m.key === monthKey);
    expect(current?.total).toBe(978);
  });

  it('builds an exportable report with the audit disclaimer', async () => {
    const { service } = makeService({});
    const report = await service.getEsgReport('org-1');
    expect(report.report).toBe('sustainability_esg');
    expect(report.disclaimer).toMatch(/must be replaced with audited/);
    expect(report.disclaimer).toMatch(/no assurance or certification claim/);
    expect(report.emissions.record_count).toBe(0);
    expect(report.targets).toEqual([]);
  });

  it('lists emission factors with source labels', () => {
    const { service } = makeService({});
    const factors = service.listEmissionFactors();
    expect(factors.length).toBeGreaterThan(0);
    for (const factor of factors) {
      expect(factor.source.length).toBeGreaterThan(5);
    }
  });

  it('deletes an emission record for the owning organisation only', async () => {
    const record = {
      id: 'e-1',
      organization_id: 'org-1',
      record_number: 'EMI-20261129-1234',
      emissions_kgco2e: 52,
    };
    const { service, audit } = makeService({
      emissions: { ...makeRepo(), findOne: jest.fn().mockResolvedValue(record) },
    });

    const result = await service.deleteEmission(actor, 'e-1');
    expect(result.deleted).toBe(true);
    expect(audit.log).toHaveBeenCalledWith(
      expect.objectContaining({ action: 'esg.emission_deleted' }),
    );

    const otherOrg = { ...makeRepo(), findOne: jest.fn().mockResolvedValue(null) };
    const { service: scoped } = makeService({ emissions: otherOrg });
    await expect(scoped.deleteEmission(actor, 'e-9')).rejects.toThrow(/not found/);
  });

  it('updates an assessment through a whitelist and recomputes the weighted score', async () => {
    const assessment = {
      id: 'a-1',
      organization_id: 'org-1',
      supplier_name: 'GreenMetals',
      status: 'draft',
      environment_score: 80,
      social_score: 60,
      governance_score: 70,
      overall_score: 71,
      version: 4,
    };
    const { service } = makeService({
      assessments: { ...makeRepo(), findOne: jest.fn().mockResolvedValue(assessment) },
    });

    const updated = await service.updateAssessment(actor, 'a-1', {
      social_score: 90,
      organization_id: 'org-hacked',
    } as any);
    expect(updated.overall_score).toBe(80); // 0.4*80 + 0.3*90 + 0.3*70
    expect(updated.organization_id).toBe('org-1');
    expect(updated.version).toBe(5);
  });
});