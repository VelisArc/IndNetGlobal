import {
  BadRequestException,
  ConflictException,
  NotFoundException,
} from '@nestjs/common';
import { SpcService } from './spc.service';

describe('SpcService', () => {
  const actor = {
    id: 'user-1',
    organization_id: 'org-1',
    first_name: 'Asha',
    last_name: 'Patel',
  };

  /**
   * A TypeORM query-builder double.
   *
   * The shape is identical everywhere so the mock keeps a single inferred
   * type; tests only override `getOne`/`getMany` to feed rows.
   */
  const makeQueryBuilder = (options: { one?: any; many?: any[] } = {}) => ({
    where: jest.fn().mockReturnThis(),
    andWhere: jest.fn().mockReturnThis(),
    orderBy: jest.fn().mockReturnThis(),
    take: jest.fn().mockReturnThis(),
    getOne: jest.fn().mockResolvedValue(options.one ?? null),
    getMany: jest.fn().mockResolvedValue(options.many ?? []),
  });

  const makeRepo = () => ({
    find: jest.fn().mockResolvedValue([]),
    findOne: jest.fn().mockResolvedValue(null),
    // TypeORM's `create` returns an array when it receives an array.
    create: jest.fn((v) =>
      Array.isArray(v)
        ? v.map((item) => ({ id: 'v-1', ...item }))
        : { id: 'v-1', ...v },
    ),
    // TypeORM's `save` returns an array when it receives an array; the mock
    // preserves that contract so batch writes are asserted correctly.
    save: jest.fn(async (v) =>
      Array.isArray(v)
        ? v.map((item) => ({ id: item.id || 'v-1', ...item }))
        : { id: v.id || 'v-1', ...v },
    ),
    createQueryBuilder: jest.fn(() => makeQueryBuilder()),
  });

  const buildService = (overrides: Record<string, any> = {}) => {
    const chartRepo = makeRepo();
    const observationRepo = makeRepo();
    const violationRepo = makeRepo();
    const capabilityRepo = makeRepo();
    const gaugeRepo = makeRepo();
    const audit = { log: jest.fn().mockResolvedValue({}) };
    const operations = { create: jest.fn().mockResolvedValue({ id: 'task-1' }) };
    const notifications = { sendInApp: jest.fn().mockResolvedValue(true) };
    const quality = { createNcr: jest.fn().mockResolvedValue({ id: 'ncr-1' }) };
    const webhooks = {
      dispatchEvent: jest.fn().mockResolvedValue(undefined),
    };

    const service = new SpcService(
      chartRepo as any,
      observationRepo as any,
      violationRepo as any,
      capabilityRepo as any,
      gaugeRepo as any,
      audit as any,
      operations as any,
      notifications as any,
      quality as any,
      webhooks as any,
    );

    return {
      service,
      chartRepo,
      observationRepo,
      violationRepo,
      capabilityRepo,
      gaugeRepo,
      audit,
      operations,
      notifications,
      quality,
      webhooks,
      ...overrides,
    };
  };

  const chartFixture = (overrides: Record<string, any> = {}) => ({
    id: 'chart-1',
    organization_id: 'org-1',
    chart_code: 'SPC-DIA-001',
    title: 'Bore diameter',
    chart_type: 'i_mr',
    process_name: 'Turning',
    sku: 'SHAFT-1',
    characteristic: 'Bore diameter',
    unit: 'mm',
    subgroup_size: 1,
    status: 'active',
    lower_spec_limit: 9.9,
    upper_spec_limit: 10.1,
    target_value: 10,
    center_line: null,
    upper_control_limit: null,
    lower_control_limit: null,
    process_sigma: null,
    observation_count: 0,
    violation_count: 0,
    enabled_rules: [
      'rule_1',
      'rule_2',
      'rule_3',
      'rule_4',
      'rule_5',
      'rule_6',
      'rule_7',
    ],
    notes: '',
    owner_id: 'user-1',
    owner_name: 'Asha Patel',
    last_analyzed_at: null,
    version: 1,
    ...overrides,
  });

  const observation = (sequence: number, value: number) => ({
    id: `obs-${sequence}`,
    organization_id: 'org-1',
    chart_id: 'chart-1',
    sequence,
    value,
    units_inspected: null,
    lot_number: '',
    operator_name: '',
    source: 'manual',
    inspection_id: null,
    notes: '',
    observed_at: new Date('2026-12-01T10:00:00.000Z'),
    recorded_by: 'user-1',
    recorded_by_name: 'Asha Patel',
  });

  describe('createChart', () => {
    it('creates a chart with server-side numbering and audits it', async () => {
      const ctx = buildService();
      ctx.chartRepo.findOne.mockResolvedValue(null);

      const chart = await ctx.service.createChart(actor, {
        title: 'Bore diameter',
        chart_type: 'i_mr',
        process_name: 'Turning',
        lower_spec_limit: 9.9,
        upper_spec_limit: 10.1,
      });

      expect(chart.chart_code).toMatch(/^SPC-\d{8}-\d{5}$/);
      expect(chart.organization_id).toBe('org-1');
      expect(ctx.audit.log).toHaveBeenCalledWith(
        expect.objectContaining({
          action: 'spc.chart_create',
          resource_type: 'spc_control_chart',
          resource_id: 'v-1',
        }),
      );
      expect(ctx.webhooks.dispatchEvent).toHaveBeenCalledWith(
        'org-1',
        'spc.chart_created',
        expect.objectContaining({ chart_type: 'i_mr' }),
      );
    });

    it('rejects an unknown chart type', async () => {
      const ctx = buildService();
      await expect(
        ctx.service.createChart(actor, { title: 'Bad chart', chart_type: 'zzz' }),
      ).rejects.toBeInstanceOf(BadRequestException);
    });

    it('rejects inverted specification limits', async () => {
      const ctx = buildService();
      await expect(
        ctx.service.createChart(actor, {
          title: 'Inverted limits',
          chart_type: 'i_mr',
          lower_spec_limit: 12,
          upper_spec_limit: 8,
        }),
      ).rejects.toBeInstanceOf(BadRequestException);
    });

    it('rejects a target outside the specification window', async () => {
      const ctx = buildService();
      await expect(
        ctx.service.createChart(actor, {
          title: 'Bad target',
          chart_type: 'i_mr',
          lower_spec_limit: 9,
          upper_spec_limit: 11,
          target_value: 15,
        }),
      ).rejects.toBeInstanceOf(BadRequestException);
    });

    it('rejects a subgroup size below 2 for X-bar charts', async () => {
      const ctx = buildService();
      await expect(
        ctx.service.createChart(actor, {
          title: 'X bar chart',
          chart_type: 'xbar_r',
          subgroup_size: 1,
        }),
      ).rejects.toBeInstanceOf(BadRequestException);
    });

    it('rejects a duplicate chart code', async () => {
      const ctx = buildService();
      ctx.chartRepo.findOne.mockResolvedValue(chartFixture());
      await expect(
        ctx.service.createChart(actor, {
          chart_code: 'SPC-DIA-001',
          title: 'Duplicate chart',
          chart_type: 'i_mr',
        }),
      ).rejects.toBeInstanceOf(ConflictException);
    });
  });

  describe('recordObservations', () => {
    it('stores observations with a monotonic sequence', async () => {
      const ctx = buildService();
      ctx.chartRepo.findOne.mockResolvedValue(chartFixture());
      ctx.observationRepo.createQueryBuilder = jest.fn(() =>
        makeQueryBuilder({ one: observation(7, 10) }),
      );

      const result = await ctx.service.recordObservations(actor, 'chart-1', {
        values: [10.01, 9.99],
      });

      expect(result.observations).toHaveLength(2);
      expect(result.observations[0].sequence).toBe(8);
      expect(result.observations[1].sequence).toBe(9);
    });

    it('rejects an empty value list', async () => {
      const ctx = buildService();
      ctx.chartRepo.findOne.mockResolvedValue(chartFixture());
      await expect(
        ctx.service.recordObservations(actor, 'chart-1', { values: [] }),
      ).rejects.toBeInstanceOf(BadRequestException);
    });

    it('requires units_inspected for p charts', async () => {
      const ctx = buildService();
      ctx.chartRepo.findOne.mockResolvedValue(chartFixture({ chart_type: 'p' }));
      await expect(
        ctx.service.recordObservations(actor, 'chart-1', { values: [2] }),
      ).rejects.toBeInstanceOf(BadRequestException);
    });

    it('rejects negative defect counts on attribute charts', async () => {
      const ctx = buildService();
      ctx.chartRepo.findOne.mockResolvedValue(chartFixture({ chart_type: 'c' }));
      await expect(
        ctx.service.recordObservations(actor, 'chart-1', { values: [-1] }),
      ).rejects.toBeInstanceOf(BadRequestException);
    });

    it('throws when the chart does not belong to the organisation', async () => {
      const ctx = buildService();
      ctx.chartRepo.findOne.mockResolvedValue(null);
      await expect(
        ctx.service.recordObservations(actor, 'chart-1', { values: [1] }),
      ).rejects.toBeInstanceOf(NotFoundException);
    });
  });

  describe('analyzeChart', () => {
    it('computes control limits, records a rule 1 violation and escalates it', async () => {
      const ctx = buildService();
      ctx.chartRepo.findOne.mockResolvedValue(chartFixture());
      // A stable series with a single gross outlier at index 1. The moving
      // range absorbs the jump, so the estimated sigma is ~1.22 and the
      // upper control limit is ~14.34 - the outlier at 30 is genuinely
      // beyond 3 sigma and must raise rule 1.
      const readings = Array.from({ length: 30 }, (_, index) =>
        observation(index + 1, index === 1 ? 30 : 10),
      );
      ctx.observationRepo.createQueryBuilder = jest.fn(() =>
        makeQueryBuilder({ many: readings }),
      );
      ctx.violationRepo.find.mockResolvedValue([]);

      const result = await ctx.service.analyzeChart(actor, 'chart-1');

      expect(result.limits).not.toBeNull();
      expect(result.plotted).toHaveLength(30);
      expect(result.violations.length).toBeGreaterThan(0);
      expect(
        result.violations.some((violation) => violation.rule === 'rule_1'),
      ).toBe(true);
      // A rule 1 violation must open an NCR and a containment task.
      expect(ctx.quality.createNcr).toHaveBeenCalled();
      expect(ctx.operations.create).toHaveBeenCalled();
      expect(ctx.webhooks.dispatchEvent).toHaveBeenCalledWith(
        'org-1',
        'spc.violation_detected',
        expect.objectContaining({ rule: 'rule_1' }),
      );
    });

    it('refuses to analyze a chart with no observations', async () => {
      const ctx = buildService();
      ctx.chartRepo.findOne.mockResolvedValue(chartFixture());
      ctx.observationRepo.createQueryBuilder = jest.fn(() =>
        makeQueryBuilder({ many: [] }),
      );

      await expect(
        ctx.service.analyzeChart(actor, 'chart-1'),
      ).rejects.toBeInstanceOf(BadRequestException);
    });

    it('does not duplicate a violation that is already recorded', async () => {
      const ctx = buildService();
      ctx.chartRepo.findOne.mockResolvedValue(chartFixture());
      const readings = Array.from({ length: 30 }, (_, index) =>
        observation(index + 1, index === 1 ? 30 : 10),
      );
      ctx.observationRepo.createQueryBuilder = jest.fn(() =>
        makeQueryBuilder({ many: readings }),
      );
      ctx.violationRepo.find.mockResolvedValue([
        {
          id: 'existing',
          rule: 'rule_1',
          start_index: 1,
          end_index: 1,
          status: 'open',
          version: 1,
        },
      ]);

      await ctx.service.analyzeChart(actor, 'chart-1');

      // The pre-existing rule 1 violation is reused rather than re-inserted.
      // Other rules may legitimately fire on this series, so the assertion
      // targets the duplicate specifically.
      const ruleOneSaves = ctx.violationRepo.save.mock.calls.filter(
        ([payload]: any[]) =>
          payload &&
          payload.rule === 'rule_1' &&
          payload.start_index === 1 &&
          payload.end_index === 1,
      );
      expect(ruleOneSaves).toHaveLength(0);
      // The already-known violation is not re-escalated into a second NCR.
      expect(ctx.quality.createNcr).not.toHaveBeenCalled();
    });
  });

  describe('updateViolation', () => {
    it('rejects an invalid status transition', async () => {
      const ctx = buildService();
      ctx.violationRepo.findOne.mockResolvedValue({
        id: 'violation-1',
        organization_id: 'org-1',
        status: 'closed',
        version: 1,
      });

      await expect(
        ctx.service.updateViolation(actor, 'violation-1', { status: 'open' }),
      ).rejects.toBeInstanceOf(ConflictException);
    });

    it('requires a note when dismissing a violation', async () => {
      const ctx = buildService();
      ctx.violationRepo.findOne.mockResolvedValue({
        id: 'violation-1',
        organization_id: 'org-1',
        status: 'open',
        version: 1,
      });

      await expect(
        ctx.service.updateViolation(actor, 'violation-1', {
          status: 'dismissed',
        }),
      ).rejects.toBeInstanceOf(BadRequestException);
    });

    it('rejects a stale version', async () => {
      const ctx = buildService();
      ctx.violationRepo.findOne.mockResolvedValue({
        id: 'violation-1',
        organization_id: 'org-1',
        status: 'open',
        version: 3,
      });

      await expect(
        ctx.service.updateViolation(actor, 'violation-1', { version: 1 }),
      ).rejects.toBeInstanceOf(ConflictException);
    });
  });

  describe('runCapabilityStudy', () => {
    it('writes an immutable capability snapshot', async () => {
      const ctx = buildService();
      // The series has a standard deviation of ~0.142. A 9.9-10.1 window
      // would legitimately make this process incapable, so the window is
      // widened to 9.4-10.6, which yields Cpk ~1.41 (capable).
      ctx.chartRepo.findOne.mockResolvedValue(
        chartFixture({ lower_spec_limit: 9.4, upper_spec_limit: 10.6 }),
      );
      const observations = Array.from({ length: 100 }, (_, index) =>
        observation(index + 1, 10 + Math.sin(index) * 0.2),
      );
      ctx.observationRepo.createQueryBuilder = jest.fn(() =>
        makeQueryBuilder({ many: observations }),
      );

      const study = await ctx.service.runCapabilityStudy(actor, 'chart-1', {});

      expect(study.sample_size).toBe(100);
      expect(study.cpk).not.toBeNull();
      expect(Number(study.cpk)).toBeGreaterThan(1.33);
      expect(study.verdict).toBe('capable');
      expect(study.study_code).toMatch(/^CAP-/);
      expect(ctx.webhooks.dispatchEvent).toHaveBeenCalledWith(
        'org-1',
        'spc.capability_study_completed',
        expect.objectContaining({ verdict: 'capable' }),
      );
    });

    it('classifies a process as incapable when the spread exceeds the tolerance', async () => {
      const ctx = buildService();
      ctx.chartRepo.findOne.mockResolvedValue(chartFixture());
      const observations = Array.from({ length: 100 }, (_, index) =>
        observation(index + 1, 10 + Math.sin(index) * 0.2),
      );
      ctx.observationRepo.createQueryBuilder = jest.fn(() =>
        makeQueryBuilder({ many: observations }),
      );

      // The default fixture window (9.9-10.1) is far tighter than the
      // process spread, so the study must report an incapable process.
      const study = await ctx.service.runCapabilityStudy(actor, 'chart-1', {});

      expect(study.verdict).toBe('incapable');
      expect(Number(study.cpk)).toBeLessThan(1);
      expect(study.ppm_out_of_spec).not.toBeNull();
    });

    it('refuses a study with too few observations', async () => {
      const ctx = buildService();
      ctx.chartRepo.findOne.mockResolvedValue(chartFixture());
      ctx.observationRepo.createQueryBuilder = jest.fn(() =>
        makeQueryBuilder({ many: [observation(1, 10)] }),
      );

      await expect(
        ctx.service.runCapabilityStudy(actor, 'chart-1', {}),
      ).rejects.toBeInstanceOf(BadRequestException);
    });

    it('requires at least one specification limit', async () => {
      const ctx = buildService();
      ctx.chartRepo.findOne.mockResolvedValue(
        chartFixture({ lower_spec_limit: null, upper_spec_limit: null }),
      );
      const observations = Array.from({ length: 30 }, (_, index) =>
        observation(index + 1, 10),
      );
      ctx.observationRepo.createQueryBuilder = jest.fn(() =>
        makeQueryBuilder({ many: observations }),
      );

      await expect(
        ctx.service.runCapabilityStudy(actor, 'chart-1', {}),
      ).rejects.toBeInstanceOf(BadRequestException);
    });
  });

  describe('runGaugeStudy', () => {
    it('computes a Gauge R&R and stores the verdict', async () => {
      const ctx = buildService();
      ctx.chartRepo.findOne.mockResolvedValue(chartFixture());

      const study = await ctx.service.runGaugeStudy(actor, 'chart-1', {
        parts: ['P1', 'P2', 'P3'],
        operators: ['OP1', 'OP2'],
        measurements: [10, 10, 20, 20, 30, 30],
        instrument_name: 'Micrometer 01',
      });

      expect(study.part_count).toBe(3);
      expect(study.operator_count).toBe(2);
      expect(study.verdict).toBe('acceptable');
      expect(study.ndc).toBeGreaterThanOrEqual(5);
    });

    it('rejects a measurement matrix with the wrong size', async () => {
      const ctx = buildService();
      ctx.chartRepo.findOne.mockResolvedValue(chartFixture());

      await expect(
        ctx.service.runGaugeStudy(actor, 'chart-1', {
          parts: ['P1', 'P2'],
          operators: ['OP1', 'OP2'],
          measurements: [1, 2, 3],
        }),
      ).rejects.toBeInstanceOf(BadRequestException);
    });

    it('rejects a study without at least two operators', async () => {
      const ctx = buildService();
      ctx.chartRepo.findOne.mockResolvedValue(chartFixture());

      await expect(
        ctx.service.runGaugeStudy(actor, 'chart-1', {
          parts: ['P1', 'P2'],
          operators: ['OP1'],
          measurements: [1, 2],
        }),
      ).rejects.toBeInstanceOf(BadRequestException);
    });
  });

  describe('getSummary', () => {
    it('aggregates charts, violations and capability verdicts', async () => {
      const ctx = buildService();
      ctx.chartRepo.find.mockResolvedValue([
        chartFixture(),
        chartFixture({ id: 'chart-2', status: 'paused' }),
      ]);
      ctx.violationRepo.find.mockResolvedValue([
        { id: 'v1', status: 'open', severity: 'critical', chart_id: 'chart-1' },
        { id: 'v2', status: 'closed', severity: 'low', chart_id: 'chart-1' },
      ]);
      ctx.capabilityRepo.find.mockResolvedValue([
        {
          id: 's1',
          chart_id: 'chart-1',
          verdict: 'capable',
          cpk: 1.5,
          created_at: new Date(),
        },
        {
          id: 's2',
          chart_id: 'chart-2',
          verdict: 'marginal',
          cpk: 1.1,
          created_at: new Date(),
        },
      ]);
      ctx.gaugeRepo.find.mockResolvedValue([
        { id: 'g1', verdict: 'acceptable' },
      ]);

      const summary = await ctx.service.getSummary('org-1');

      expect(summary.charts.total).toBe(2);
      expect(summary.charts.active).toBe(1);
      expect(summary.violations.open).toBe(1);
      expect(summary.violations.critical).toBe(1);
      expect(summary.capability.capable).toBe(1);
      expect(summary.capability.marginal).toBe(1);
      expect(summary.gauge.acceptable).toBe(1);
      expect(summary.chart_health).toHaveLength(2);
    });
  });
});
