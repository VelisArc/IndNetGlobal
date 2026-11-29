import { BadRequestException, ConflictException } from '@nestjs/common';
import { Asset } from './entities/asset.entity';
import { AssetWorkOrder } from './entities/asset-work-order.entity';
import { MaintenancePlan } from './entities/maintenance-plan.entity';
import { AssetsService } from './assets.service';

describe('AssetsService', () => {
  const actor = {
    id: 'user-1',
    organization_id: 'org-1',
    first_name: 'Asha',
    last_name: 'Patel',
  };

  const makeRepo = () => ({
    find: jest.fn().mockResolvedValue([]),
    findOne: jest.fn().mockResolvedValue(null),
    create: jest.fn((v) => ({ id: '11111111-1111-4111-8111-111111111111', ...v })),
    save: jest.fn(async (v) => ({ id: v.id || '11111111-1111-4111-8111-111111111111', ...v })),
    update: jest.fn().mockResolvedValue({ affected: 1 }),
    createQueryBuilder: jest.fn(() => ({
      where: jest.fn().mockReturnThis(),
      andWhere: jest.fn().mockReturnThis(),
      orderBy: jest.fn().mockReturnThis(),
      take: jest.fn().mockReturnThis(),
      getMany: jest.fn().mockResolvedValue([]),
      getCount: jest.fn().mockResolvedValue(0),
    })),
  });

  const managerFor = (
    repos: Record<string, any>,
  ): any => ({
    getRepository: (entity: any) => repos[entity.name],
  });

  const build = (
    repos: {
      assetRepo: any;
      planRepo: any;
      workOrderRepo: any;
      calibrationRepo: any;
      webhooks?: any;
    },
    transaction?: (fn: any) => Promise<any>,
  ) => {
    const dataSource = {
      transaction: transaction || ((fn: any) => fn(managerFor({
        Asset: repos.assetRepo,
        MaintenancePlan: repos.planRepo,
        AssetWorkOrder: repos.workOrderRepo,
        AssetCalibration: repos.calibrationRepo,
      }))),
    };
    return new AssetsService(
      repos.assetRepo,
      repos.planRepo,
      repos.workOrderRepo,
      repos.calibrationRepo,
      dataSource as any,
      { log: jest.fn().mockResolvedValue({}) } as any,
      repos.webhooks,
    );
  };

  const makeAsset = (overrides: Record<string, any> = {}) => ({
    id: 'asset-1',
    organization_id: 'org-1',
    asset_tag: 'MC-01',
    name: 'CNC Vertical Machining Centre',
    category: 'machine',
    criticality: 'high',
    status: 'operational',
    running_hours: 0,
    version: 1,
    ...overrides,
  });

  const makePlan = (overrides: Record<string, any> = {}) => ({
    id: 'plan-1',
    organization_id: 'org-1',
    asset_id: 'asset-1',
    name: 'Monthly spindle service',
    plan_type: 'preventive',
    frequency: 'monthly',
    interval_value: 1,
    is_active: true,
    checklist: [
      { task: 'Lubricate spindle bearings', required: true, tolerance: '' },
      { task: 'Check coolant level', required: true, tolerance: 'full' },
    ],
    next_due_at: new Date(Date.now() - 3 * 86400000),
    version: 1,
    ...overrides,
  });

  it('creates an asset, computes the first plan due date and raises a breakdown work order', async () => {
    const assetRepo = makeRepo();
    assetRepo.findOne
      .mockResolvedValueOnce(null)
      .mockResolvedValue(makeAsset());
    const planRepo = makeRepo();
    const workOrderRepo = makeRepo();
    const webhooks = { dispatchEvent: jest.fn().mockResolvedValue(undefined) };

    const service = build({
      assetRepo,
      planRepo,
      workOrderRepo,
      calibrationRepo: makeRepo(),
      webhooks: webhooks as any,
    });

    const asset = await service.createAsset(actor, {
      asset_tag: 'MC-01',
      name: 'CNC Vertical Machining Centre',
      category: 'machine',
      criticality: 'high',
      serial_number: 'SN-77812',
      purchase_cost: 1450000,
    });
    expect(asset.asset_tag).toBe('MC-01');
    expect(asset.status).toBe('operational');
    expect(asset.purchase_cost).toBe(1450000);

    const plan = await service.createPlan(actor, {
      asset_id: 'asset-1',
      name: 'Monthly spindle service',
      frequency: 'monthly',
      interval_value: 1,
      checklist: [
        { task: 'Lubricate spindle bearings', required: true, tolerance: '' },
        { task: 'Check coolant level', required: true, tolerance: 'full' },
      ],
    });
    expect(plan.next_due_at).toBeInstanceOf(Date);
    expect(
      new Date(plan.next_due_at).getTime() - Date.now(),
    ).toBeGreaterThan(29 * 86400000);

    const workOrder = await service.createWorkOrder(actor, {
      asset_id: 'asset-1',
      work_type: 'breakdown',
      priority: 'emergency',
      description: 'Spindle vibration alarm',
    });
    expect(workOrder.work_type).toBe('breakdown');
    expect(workOrder.status).toBe('open');
    expect(workOrder.work_order_number).toMatch(/^WO-\d{8}-0001$/);
    expect(workOrder.reported_by).toBe('Asha Patel');
    // A breakdown report puts the asset into breakdown status.
    expect(assetRepo.save).toHaveBeenCalledWith(
      expect.objectContaining({ status: 'breakdown' }),
    );
  });

  it('rejects a duplicate asset tag for the same organisation', async () => {
    const assetRepo = makeRepo();
    assetRepo.findOne.mockResolvedValue(makeAsset());
    const service = build({
      assetRepo,
      planRepo: makeRepo(),
      workOrderRepo: makeRepo(),
      calibrationRepo: makeRepo(),
    });

    await expect(
      service.createAsset(actor, {
        asset_tag: 'MC-01',
        name: 'CNC Vertical Machining Centre',
      }),
    ).rejects.toThrow(ConflictException);
    expect(assetRepo.save).not.toHaveBeenCalled();
  });

  it('rejects running-hour readings that move the meter backwards', async () => {
    const assetRepo = makeRepo();
    assetRepo.findOne.mockResolvedValue(makeAsset({ running_hours: 1250 }));
    const service = build({
      assetRepo,
      planRepo: makeRepo(),
      workOrderRepo: makeRepo(),
      calibrationRepo: makeRepo(),
    });

    await expect(
      service.recordRunningHours(actor, 'asset-1', { running_hours: 900 }),
    ).rejects.toThrow(ConflictException);
    expect(assetRepo.save).not.toHaveBeenCalled();

    const saved = await service.recordRunningHours(actor, 'asset-1', {
      running_hours: 1400,
    });
    expect(saved.running_hours).toBe(1400);
  });

  it('rejects a calibration certificate whose due date precedes the calibration date', async () => {
    const assetRepo = makeRepo();
    assetRepo.findOne.mockResolvedValue(makeAsset({ category: 'instrument' }));
    const calibrationRepo = makeRepo();
    const service = build({
      assetRepo,
      planRepo: makeRepo(),
      workOrderRepo: makeRepo(),
      calibrationRepo,
    });

    await expect(
      service.recordCalibration(actor, {
        asset_id: 'asset-1',
        certificate_number: 'CAL-2026-0912',
        calibration_date: '2026-06-01',
        due_date: '2026-05-01',
        performed_by: 'Metrology Lab',
        result: 'pass',
      }),
    ).rejects.toThrow(BadRequestException);
    expect(calibrationRepo.save).not.toHaveBeenCalled();

    const valid = await service.recordCalibration(actor, {
      asset_id: 'asset-1',
      certificate_number: 'CAL-2026-0912',
      calibration_date: '2026-06-01',
      due_date: '2027-06-01',
      performed_by: 'Metrology Lab',
      result: 'pass',
    });
    expect(valid.status).toBe('valid');
  });

  it('derives a due/expired calibration status from the certificate window', async () => {
    const assetRepo = makeRepo();
    assetRepo.findOne.mockResolvedValue(makeAsset({ category: 'instrument' }));
    const calibrationRepo = makeRepo();
    const service = build({
      assetRepo,
      planRepo: makeRepo(),
      workOrderRepo: makeRepo(),
      calibrationRepo,
    });

    const dueSoon = new Date(Date.now() + 10 * 86400000)
      .toISOString()
      .slice(0, 10);
    const saved = await service.recordCalibration(actor, {
      asset_id: 'asset-1',
      certificate_number: 'CAL-2026-0913',
      calibration_date: '2026-01-01',
      due_date: dueSoon,
      performed_by: 'Metrology Lab',
      result: 'limited',
    });
    expect(saved.status).toBe('due');

    const expired = new Date(Date.now() - 5 * 86400000)
      .toISOString()
      .slice(0, 10);
    const stale = await service.recordCalibration(actor, {
      asset_id: 'asset-1',
      certificate_number: 'CAL-2025-0914',
      calibration_date: '2025-01-01',
      due_date: expired,
      performed_by: 'Metrology Lab',
      result: 'fail',
    });
    expect(stale.status).toBe('expired');
  });

  it('completes a breakdown work order, releases the asset and emits an event', async () => {
    const assetRepo = makeRepo();
    const asset = makeAsset({ status: 'breakdown' });
    assetRepo.findOne.mockResolvedValue(asset);
    const workOrderRepo = makeRepo();
    workOrderRepo.findOne.mockResolvedValue({
      id: 'wo-1',
      organization_id: 'org-1',
      work_order_number: 'WO-20261130-0001',
      asset_id: 'asset-1',
      work_type: 'breakdown',
      status: 'in_progress',
      scheduled_at: new Date(Date.now() - 86400000),
      started_at: new Date(Date.now() - 3600000),
      completed_at: null,
      downtime_minutes: 0,
      labor_hours: 0,
      parts_cost: 0,
      total_cost: 0,
      checklist_results: [],
      version: 1,
    } as Partial<AssetWorkOrder>);
    workOrderRepo.find.mockResolvedValue([]);
    const webhooks = { dispatchEvent: jest.fn().mockResolvedValue(undefined) };

    const service = build({
      assetRepo,
      planRepo: makeRepo(),
      workOrderRepo,
      calibrationRepo: makeRepo(),
      webhooks: webhooks as any,
    });

    const result = await service.completeWorkOrder(actor, 'wo-1', {
      downtime_minutes: 120,
      labor_hours: 4,
      parts_cost: 2500,
      labor_rate: 500,
      resolution: 'Replaced spindle bearing and rebalanced',
      checklist_results: [
        { task: 'Runout within tolerance', passed: true, notes: '0.01 mm' },
      ],
    });

    expect(result.work_order.status).toBe('completed');
    expect(result.work_order.total_cost).toBe(4500);
    expect(result.work_order.completed_at).toBeInstanceOf(Date);
    expect(result.asset.last_maintenance_at).toBeInstanceOf(Date);
    expect(result.asset.status).toBe('operational');
    expect(webhooks.dispatchEvent).toHaveBeenCalledWith(
      'org-1',
      'asset.work_order_completed',
      expect.objectContaining({
        work_order_number: 'WO-20261130-0001',
        total_cost: 4500,
      }),
    );
  });

  it('refuses to complete an already completed work order', async () => {
    const workOrderRepo = makeRepo();
    workOrderRepo.findOne.mockResolvedValue({
      id: 'wo-1',
      organization_id: 'org-1',
      asset_id: 'asset-1',
      work_type: 'preventive',
      status: 'completed',
      completed_at: new Date(),
      version: 2,
    } as Partial<AssetWorkOrder>);

    const service = build({
      assetRepo: makeRepo(),
      planRepo: makeRepo(),
      workOrderRepo,
      calibrationRepo: makeRepo(),
    });

    await expect(
      service.completeWorkOrder(actor, 'wo-1', { downtime_minutes: 30 }),
    ).rejects.toThrow(ConflictException);
    expect(workOrderRepo.save).not.toHaveBeenCalled();
  });

  it('turns every due plan into one scheduled work order and is idempotent per due date', async () => {
    const assetRepo = makeRepo();
    assetRepo.findOne.mockResolvedValue(makeAsset());
    const planRepo = makeRepo();
    const dueAt = new Date(Date.now() - 2 * 86400000);
    planRepo.find.mockResolvedValue([makePlan({ next_due_at: dueAt })]);
    const workOrderRepo = makeRepo();
    const webhooks = { dispatchEvent: jest.fn().mockResolvedValue(undefined) };

    const service = build({
      assetRepo,
      planRepo,
      workOrderRepo,
      calibrationRepo: makeRepo(),
      webhooks: webhooks as any,
    });

    const first = await service.runDuePlans(actor);
    expect(first.plans_scanned).toBe(1);
    expect(first.work_orders_created).toBe(1);
    expect(first.work_order_ids).toHaveLength(1);
    expect(workOrderRepo.save).toHaveBeenCalledWith(
      expect.objectContaining({
        plan_id: 'plan-1',
        status: 'scheduled',
        work_type: 'preventive',
        scheduled_at: dueAt,
      }),
    );
    expect(workOrderRepo.save.mock.calls[0][0].checklist_results).toEqual([
      { task: 'Lubricate spindle bearings', passed: false, notes: '' },
      { task: 'Check coolant level', passed: false, notes: '' },
    ]);
    expect(planRepo.save).toHaveBeenCalledWith(
      expect.objectContaining({
        next_due_at: expect.any(Date),
      }),
    );
    expect(assetRepo.save).toHaveBeenCalledWith(
      expect.objectContaining({ next_maintenance_at: expect.any(Date) }),
    );
    expect(webhooks.dispatchEvent).toHaveBeenCalledWith(
      'org-1',
      'asset.maintenance_due',
      expect.objectContaining({ plan_id: 'plan-1' }),
    );

    // A second run in the same day must not double-book the plan.
    workOrderRepo.find.mockResolvedValue([
      {
        id: 'wo-created',
        organization_id: 'org-1',
        plan_id: 'plan-1',
        status: 'scheduled',
        scheduled_at: dueAt,
        work_type: 'preventive',
      } as Partial<AssetWorkOrder>,
    ]);
    planRepo.find.mockResolvedValue([makePlan({ next_due_at: dueAt })]);
    workOrderRepo.save.mockClear();

    const second = await service.runDuePlans(actor);
    expect(second.work_orders_created).toBe(0);
    expect(workOrderRepo.save).not.toHaveBeenCalled();
    expect(planRepo.save).toHaveBeenCalled();
  });

  it('blocks retiring an asset that still has an open work order', async () => {
    const assetRepo = makeRepo();
    assetRepo.findOne.mockResolvedValue(makeAsset());
    const workOrderRepo = makeRepo();
    workOrderRepo.find.mockResolvedValue([
      {
        id: 'wo-2',
        organization_id: 'org-1',
        asset_id: 'asset-1',
        status: 'in_progress',
        work_type: 'breakdown',
      } as Partial<AssetWorkOrder>,
    ]);

    const service = build({
      assetRepo,
      planRepo: makeRepo(),
      workOrderRepo,
      calibrationRepo: makeRepo(),
    });

    await expect(service.retireAsset(actor, 'asset-1')).rejects.toThrow(
      ConflictException,
    );
    expect(assetRepo.save).not.toHaveBeenCalled();

    workOrderRepo.find.mockResolvedValue([]);
    const retired = await service.retireAsset(actor, 'asset-1');
    expect(retired.status).toBe('retired');
  });

  it('builds a per-asset reliability report with MTBF, MTTR, availability and PM compliance', async () => {
    const assetRepo = makeRepo();
    assetRepo.find.mockResolvedValue([makeAsset()]);
    const workOrderRepo = makeRepo();
    const scheduled = new Date(Date.now() - 40 * 86400000);
    const completed = new Date(scheduled.getTime() + 2 * 3600000);
    workOrderRepo.find.mockResolvedValue([
      {
        id: 'wo-3',
        organization_id: 'org-1',
        asset_id: 'asset-1',
        work_type: 'preventive',
        status: 'completed',
        created_at: scheduled,
        scheduled_at: scheduled,
        completed_at: new Date(completed.getTime() + 86400000),
        downtime_minutes: 60,
      } as Partial<AssetWorkOrder>,
      {
        id: 'wo-4',
        organization_id: 'org-1',
        asset_id: 'asset-1',
        work_type: 'breakdown',
        status: 'completed',
        created_at: new Date(Date.now() - 5 * 86400000),
        scheduled_at: null,
        completed_at: new Date(Date.now() - 4 * 86400000),
        downtime_minutes: 180,
      } as Partial<AssetWorkOrder>,
    ]);

    const service = build({
      assetRepo,
      planRepo: makeRepo(),
      workOrderRepo,
      calibrationRepo: makeRepo(),
    });

    const report = await service.getReliabilityReport(actor, {});
    expect(report.window_days).toBe(90);
    expect(report.assets).toHaveLength(1);
    const row = report.assets[0];
    expect(row.work_orders_total).toBe(2);
    expect(row.work_orders_completed).toBe(2);
    expect(row.breakdowns).toBe(1);
    expect(row.downtime_hours).toBe(4);
    expect(row.mttr_hours).toBe(4);
    expect(row.mtbf_hours).toBe(2156);
    expect(row.pm_total).toBe(1);
    expect(row.pm_compliance_pct).toBe(100);
    expect(report.totals.availability_pct).toBeGreaterThan(99);
    expect(report.totals.availability_pct).toBeLessThanOrEqual(100);
  });

  it('summarises assets, breakdowns and calibration exposure', async () => {
    const assetRepo = makeRepo();
    assetRepo.find.mockResolvedValue([
      makeAsset({ id: 'asset-1', status: 'operational' }),
      makeAsset({ id: 'asset-2', asset_tag: 'MC-02', status: 'breakdown', criticality: 'critical' }),
      makeAsset({ id: 'asset-3', asset_tag: 'TR-01', status: 'retired', category: 'vehicle' }),
    ]);
    const workOrderRepo = makeRepo();
    workOrderRepo.find.mockResolvedValue([
      {
        id: 'wo-5',
        organization_id: 'org-1',
        asset_id: 'asset-2',
        work_type: 'breakdown',
        status: 'in_progress',
      } as Partial<AssetWorkOrder>,
      {
        id: 'wo-6',
        organization_id: 'org-1',
        asset_id: 'asset-1',
        work_type: 'preventive',
        status: 'scheduled',
        scheduled_at: new Date(Date.now() - 86400000),
      } as Partial<AssetWorkOrder>,
    ]);
    const calibrationRepo = makeRepo();
    calibrationRepo.find.mockResolvedValue([
      {
        id: 'cal-1',
        organization_id: 'org-1',
        asset_id: 'asset-1',
        due_date: new Date(Date.now() + 10 * 86400000).toISOString().slice(0, 10),
        status: 'due',
      },
      {
        id: 'cal-2',
        organization_id: 'org-1',
        asset_id: 'asset-2',
        due_date: new Date(Date.now() - 86400000).toISOString().slice(0, 10),
        status: 'expired',
      },
    ]);

    const service = build({
      assetRepo,
      planRepo: makeRepo(),
      workOrderRepo,
      calibrationRepo,
    });

    const summary = await service.getSummary('org-1');
    expect(summary.assets.total).toBe(3);
    expect(summary.assets.by_status.operational).toBe(1);
    expect(summary.assets.by_status.breakdown).toBe(1);
    expect(summary.assets.by_criticality.critical).toBe(1);
    expect(summary.work_orders.open_breakdowns).toBe(1);
    expect(summary.work_orders.overdue_preventive).toBe(1);
    expect(summary.calibrations.due_soon).toBe(1);
    expect(summary.calibrations.expired).toBe(1);
    expect(summary.reliability.availability_pct).toBeGreaterThan(99);
  });

  it('lists upcoming maintenance sorted by date, merging plans and open work orders', async () => {
    const planDue = new Date(Date.now() + 2 * 86400000);
    const workDue = new Date(Date.now() - 86400000);
    const assetRepo = makeRepo();
    assetRepo.find.mockResolvedValue([makeAsset()]);
    const planRepo = makeRepo();
    planRepo.find.mockResolvedValue([
      makePlan({ next_due_at: planDue }),
      makePlan({ id: 'plan-2', is_active: false, next_due_at: planDue }),
    ]);
    const workOrderRepo = makeRepo();
    workOrderRepo.find.mockResolvedValue([
      {
        id: 'wo-7',
        organization_id: 'org-1',
        asset_id: 'asset-1',
        work_order_number: 'WO-20261130-0002',
        work_type: 'corrective',
        status: 'open',
        priority: 'high',
        created_at: new Date(),
        scheduled_at: workDue,
      } as Partial<AssetWorkOrder>,
      {
        id: 'wo-8',
        organization_id: 'org-1',
        asset_id: 'asset-1',
        work_order_number: 'WO-20261130-0003',
        work_type: 'corrective',
        status: 'completed',
        created_at: new Date(),
        scheduled_at: workDue,
      } as Partial<AssetWorkOrder>,
    ]);

    const service = build({
      assetRepo,
      planRepo,
      workOrderRepo,
      calibrationRepo: makeRepo(),
    });

    const items = await service.listUpcomingMaintenance('org-1', { days: 7 });
    expect(items).toHaveLength(2);
    expect(items[0].kind).toBe('work_order');
    expect(items[0].overdue).toBe(true);
    expect(items[1].kind).toBe('plan');
    expect(items[1].asset_tag).toBe('MC-01');
  });
});