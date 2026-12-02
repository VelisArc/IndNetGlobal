import { BadRequestException, ConflictException } from '@nestjs/common';
import { Blueprint } from '../procurement/entities/blueprint.entity';
import { BlueprintItem } from '../procurement/entities/blueprint-item.entity';
import { Product } from '../catalog/entities/product.entity';
import { InboundPlan } from '../inbound/entities/inbound.entity';
import { ProductionService } from './production.service';
import { ProductionWorkOrder } from './entities/production-work-order.entity';
import { ProductionComponentIssue } from './entities/production-component-issue.entity';
import { ProductionMrpRun } from './entities/production-mrp-run.entity';

type Row = Record<string, any>;

const actor = { id: 'user-1', organization_id: 'org-1', first_name: 'Asha' };

const isoDay = (offsetDays = 0): string =>
  new Date(Date.now() + offsetDays * 86_400_000).toISOString().slice(0, 10);

/**
 * Minimal in-memory TypeORM stand-in: `where` equality (plus `In()` arrays)
 * so the service under test exercises its real query shapes.
 */
const makeRepo = (entityName: string, seed: Row[] = []) => {
  const rows: Row[] = seed.map((row) => ({ ...row }));
  let created = 0;

  const matches = (row: Row, where?: any): boolean => {
    if (!where) return true;
    return Object.entries(where).every(([key, expected]) => {
      const actual = row[key];
      if (
        expected &&
        typeof expected === 'object' &&
        Array.isArray((expected as any).value)
      ) {
        return (expected as any).value.includes(actual);
      }
      return actual === expected;
    });
  };

  return {
    rows,
    find: jest.fn(async (options: any = {}) => {
      const found = rows.filter((row) => matches(row, options.where));
      return typeof options.take === 'number' ? found.slice(0, options.take) : found;
    }),
    findOne: jest.fn(
      async (options: any = {}) =>
        rows.find((row) => matches(row, options.where)) || null,
    ),
    create: jest.fn((value: any) => ({
      id: `00000000-0000-4000-8000-${String(++created).padStart(12, '0')}`,
      version: 1,
      ...value,
    })),
    save: jest.fn(async (value: any) => {
      if (Array.isArray(value)) {
        for (const item of value) {
          const existing = rows.find((row) => row.id === item.id);
          if (existing) Object.assign(existing, item);
          else rows.push(item);
        }
        return value;
      }
      const existing = rows.find((row) => row.id === value.id);
      if (existing) {
        Object.assign(existing, value);
        return existing;
      }
      rows.push(value);
      return value;
    }),
    remove: jest.fn(async (value: any) => {
      for (const item of Array.isArray(value) ? value : [value]) {
        const index = rows.findIndex((row) => row.id === item.id);
        if (index >= 0) rows.splice(index, 1);
      }
      return value;
    }),
    createQueryBuilder: jest.fn(() => ({
      where: jest.fn().mockReturnThis(),
      andWhere: jest.fn().mockReturnThis(),
      orderBy: jest.fn().mockReturnThis(),
      take: jest.fn().mockReturnThis(),
      getMany: jest.fn(async () => rows),
    })),
  };
};

const makeDataSource = (repos: Record<string, any>) => ({
  transaction: jest.fn(async (cb: any) =>
    cb({
      getRepository: (entity: any) => {
        const repo = repos[entity?.name];
        if (!repo) throw new Error(`No repository registered for ${entity?.name}`);
        return repo;
      },
    }),
  ),
});

const build = (
  seeds: {
    workOrders?: Row[];
    issues?: Row[];
    mrpRuns?: Row[];
    blueprints?: Row[];
    blueprintItems?: Row[];
    products?: Row[];
    inboundPlans?: Row[];
  } = {},
  inventory?: any,
) => {
  const repos: Record<string, any> = {
    [ProductionWorkOrder.name]: makeRepo(ProductionWorkOrder.name, seeds.workOrders),
    [ProductionComponentIssue.name]: makeRepo(
      ProductionComponentIssue.name,
      seeds.issues,
    ),
    [ProductionMrpRun.name]: makeRepo(ProductionMrpRun.name, seeds.mrpRuns),
    [Blueprint.name]: makeRepo(Blueprint.name, seeds.blueprints),
    [BlueprintItem.name]: makeRepo(BlueprintItem.name, seeds.blueprintItems),
    [Product.name]: makeRepo(Product.name, seeds.products),
    [InboundPlan.name]: makeRepo(InboundPlan.name, seeds.inboundPlans),
  };
  const dataSource = makeDataSource(repos);
  const audit = { log: jest.fn().mockResolvedValue({}) };
  const webhooks = { dispatchEvent: jest.fn().mockResolvedValue(undefined) };
  const service = new ProductionService(
    repos[ProductionWorkOrder.name] as any,
    repos[ProductionComponentIssue.name] as any,
    repos[ProductionMrpRun.name] as any,
    repos[Blueprint.name] as any,
    repos[BlueprintItem.name] as any,
    repos[Product.name] as any,
    repos[InboundPlan.name] as any,
    dataSource as any,
    audit as any,
    inventory,
    webhooks as any,
  );
  return { service, repos, dataSource, audit, webhooks };
};

describe('ProductionService', () => {
  it('runs the full work-order lifecycle and emits domain events', async () => {
    const { service, repos, audit, webhooks } = build();

    const workOrder = await service.createWorkOrder(actor, {
      output_sku: 'PUMP-50',
      output_item_name: 'Centrifugal Pump 50kW',
      quantity: 10,
      planned_start: isoDay(0),
      planned_end: isoDay(30),
      priority: 'high',
      components: [
        { sku: 'MTR-1KW', component_name: '1kW motor', quantity: 2 },
        { sku: 'CSL-15', component_name: 'Casing', quantity: 4, unit_cost: 5 },
      ],
    });

    expect(workOrder.status).toBe('draft');
    expect(workOrder.work_order_number).toMatch(/^WO-\d{8}-0001$/);
    expect(workOrder.priority).toBe('high');
    const issues = repos[ProductionComponentIssue.name].rows;
    expect(issues).toHaveLength(2);
    expect(issues[0].required_quantity).toBe(2);

    const planned = await service.updateWorkOrder(actor, workOrder.id, {
      status: 'planned',
    });
    expect(planned.status).toBe('planned');
    expect(planned.version).toBe(2);

    const released = await service.releaseWorkOrder(actor, workOrder.id);
    expect(released.status).toBe('released');

    const issued = await service.issueComponents(actor, workOrder.id, {
      issues: [
        { id: issues[0].id, issued_quantity: 1.5, unit_cost: 4200 },
        { id: issues[1].id, issued_quantity: 4 },
      ],
    });
    expect(issued.component_issues[0].issued_quantity).toBe(1.5);
    expect(issued.component_issues[0].total_cost).toBe(6300);

    const started = await service.startWorkOrder(actor, workOrder.id);
    expect(started.status).toBe('in_progress');
    expect(started.actual_start).toBeInstanceOf(Date);

    const recorded = await service.recordProduction(actor, workOrder.id, {
      produced_quantity: 8,
      scrap_quantity: 2,
    });
    expect(recorded.completed).toBe(true);
    expect(recorded.work_order.status).toBe('completed');
    expect(recorded.work_order.produced_quantity).toBe(8);
    expect(recorded.work_order.scrap_quantity).toBe(2);
    expect(recorded.work_order.actual_unit_cost).toBe(6320 / 8);
    expect(recorded.work_order.actual_end).toBeInstanceOf(Date);

    expect(webhooks.dispatchEvent).toHaveBeenCalledWith(
      'org-1',
      'production.work_order_released',
      expect.objectContaining({
        work_order_number: workOrder.work_order_number,
      }),
    );
    expect(webhooks.dispatchEvent).toHaveBeenCalledWith(
      'org-1',
      'production.work_order_completed',
      expect.objectContaining({ produced_quantity: 8, scrap_quantity: 2 }),
    );
    expect(audit.log).toHaveBeenCalledWith(
      expect.objectContaining({ action: 'production.work_order_complete' }),
    );

    const summary = await service.getSummary('org-1');
    expect(summary.total_work_orders).toBe(1);
    expect(summary.produced_quantity).toBe(8);
    expect(summary.scrap_quantity).toBe(2);
    expect(summary.yield_pct).toBe(80);
    expect(summary.on_time_completion_pct).toBe(100);
    expect(summary.actual_material_cost).toBe(6320);
  });

  it('explodes a blueprint BOM into component requirements', async () => {
    const bpId = '11111111-1111-4111-8111-111111111111';
    const { service, repos } = build({
      blueprints: [
        {
          id: bpId,
          organization_id: 'org-1',
          name: 'Pump assembly',
          product_id: 'prod-1',
          status: 'active',
        },
      ],
      blueprintItems: [
        {
          id: 'bpi-1',
          blueprint_id: bpId,
          component_code: 'MTR-1KW',
          component_name: '1kW motor',
          quantity: 4,
          status: 'active',
        },
        {
          id: 'bpi-2',
          blueprint_id: bpId,
          component_code: 'SEAL-9',
          component_name: 'Shaft seal',
          quantity: 2,
          status: 'active',
        },
      ],
    });

    const workOrder = await service.createWorkOrder(actor, {
      output_sku: 'PUMP-50',
      output_item_name: 'Centrifugal Pump 50kW',
      quantity: 5,
      blueprint_id: bpId,
      blueprint_quantity: 2,
    });

    const issues = repos[ProductionComponentIssue.name].rows;
    expect(issues).toHaveLength(2);
    // required = component_quantity * work_order_quantity / blueprint_quantity
    expect(issues[0].required_quantity).toBe(10);
    expect(issues[1].required_quantity).toBe(5);
    expect(workOrder.blueprint_id).toBe(bpId);
  });

  it('rejects over-issuing, over-recording and invalid lifecycle transitions', async () => {
    const ciId = '22222222-2222-4222-8222-222222222222';
    const { service, repos } = build({
      workOrders: [
        {
          id: 'wo-1',
          organization_id: 'org-1',
          work_order_number: 'WO-20261129-0007',
          output_sku: 'PUMP-50',
          output_item_name: 'Pump',
          quantity: 10,
          produced_quantity: 0,
          scrap_quantity: 0,
          status: 'planned',
          priority: 'normal',
          planned_start: isoDay(0),
          planned_end: isoDay(30),
          version: 1,
        },
      ],
      issues: [
        {
          id: ciId,
          organization_id: 'org-1',
          work_order_id: 'wo-1',
          sku: 'MTR-1KW',
          component_name: '1kW motor',
          required_quantity: 2,
          issued_quantity: 0,
          version: 1,
        },
      ],
    });

    // Releasing from draft is impossible: step back to draft first, which the
    // transition map forbids as a path to release.
    await expect(
      service.updateWorkOrder(actor, 'wo-1', { status: 'draft' }),
    ).resolves.toMatchObject({ status: 'draft' });
    await expect(service.releaseWorkOrder(actor, 'wo-1')).rejects.toThrow(
      ConflictException,
    );

    // Back to planned, release, and a second release is rejected.
    await service.updateWorkOrder(actor, 'wo-1', { status: 'planned' });
    await expect(service.releaseWorkOrder(actor, 'wo-1')).resolves.toMatchObject({
      status: 'released',
    });
    await expect(service.releaseWorkOrder(actor, 'wo-1')).rejects.toThrow(
      ConflictException,
    );

    // No over-issue beyond the required quantity.
    await expect(
      service.issueComponents(actor, 'wo-1', {
        issues: [{ id: ciId, issued_quantity: 3 }],
      }),
    ).rejects.toThrow(BadRequestException);

    await service.issueComponents(actor, 'wo-1', {
      issues: [{ id: ciId, issued_quantity: 2 }],
    });
    expect(repos[ProductionComponentIssue.name].rows[0].issued_quantity).toBe(2);

    // Production cannot be recorded before the order is started.
    await expect(
      service.recordProduction(actor, 'wo-1', { produced_quantity: 6 }),
    ).rejects.toThrow(ConflictException);
    await service.startWorkOrder(actor, 'wo-1');

    // ...nor beyond the remaining planned quantity.
    await expect(
      service.recordProduction(actor, 'wo-1', { produced_quantity: 11 }),
    ).rejects.toThrow(BadRequestException);

    await service.recordProduction(actor, 'wo-1', { produced_quantity: 10 });
    await expect(
      service.cancelWorkOrder(actor, 'wo-1', 'customer cancelled'),
    ).rejects.toThrow(ConflictException);
  });

  it('plans material requirements and applies produce lines as work orders', async () => {
    const horizon = isoDay(0);
    const { service, repos, webhooks } = build({
      workOrders: [
        {
          id: 'wo-1',
          organization_id: 'org-1',
          work_order_number: 'WO-20261129-0001',
          output_sku: 'PUMP-50',
          output_item_name: 'Centrifugal Pump 50kW',
          quantity: 100,
          produced_quantity: 20,
          scrap_quantity: 0,
          status: 'planned',
          priority: 'normal',
          planned_start: horizon,
          planned_end: horizon,
          version: 1,
        },
      ],
      blueprints: [
        {
          id: 'bp-1',
          organization_id: 'org-1',
          name: 'Pump assembly',
          product_id: 'prod-1',
          status: 'active',
        },
      ],
      products: [
        {
          id: 'prod-1',
          organization_id: 'org-1',
          name: 'Centrifugal Pump 50kW',
          sku: 'PUMP-50',
        },
      ],
      blueprintItems: [
        {
          id: 'bpi-1',
          blueprint_id: 'bp-1',
          component_code: 'MTR-1KW',
          component_name: '1kW motor',
          quantity: 1,
          status: 'active',
        },
      ],
    });

    const run = await service.runMrp(actor, { horizon_days: 30 });
    expect(run.status).toBe('generated');
    expect(run.run_number).toMatch(/^MRP-\d{8}-0001$/);

    const pumpLine = (run.lines || []).find((line) => line.sku === 'PUMP-50');
    expect(pumpLine).toBeDefined();
    expect(pumpLine!.action).toBe('produce');
    expect(pumpLine!.demand_quantity).toBe(80);
    expect(pumpLine!.net_requirement).toBe(80);
    expect(pumpLine!.source).toBe('inventory_unavailable');
    expect(pumpLine!.on_hand).toBe(0);
    expect(pumpLine!.blueprint_count).toBe(1);
    expect(run.totals.produce_lines).toBe(1);

    expect(webhooks.dispatchEvent).toHaveBeenCalledWith(
      'org-1',
      'production.mrp_generated',
      expect.objectContaining({ run_number: run.run_number }),
    );

    const applied = await service.applyMrpRun(actor, run.id, {
      selected_lines: ['PUMP-50'],
    });
    expect(applied.run.status).toBe('applied');
    expect(applied.work_orders).toHaveLength(1);
    expect(applied.work_orders[0].status).toBe('draft');
    expect(applied.work_orders[0].quantity).toBe(80);
    expect(applied.work_orders[0].output_sku).toBe('PUMP-50');
    expect(applied.work_orders[0].linked_requisition).toBe(run.run_number);
    // The blueprint BOM of the pump recipe pre-fills the draft components.
    expect(repos[ProductionComponentIssue.name].rows).toHaveLength(1);
    expect(repos[ProductionComponentIssue.name].rows[0].sku).toBe('MTR-1KW');
    expect(repos[ProductionComponentIssue.name].rows[0].required_quantity).toBe(80);

    expect(webhooks.dispatchEvent).toHaveBeenCalledWith(
      'org-1',
      'production.mrp_applied',
      expect.objectContaining({ run_number: run.run_number }),
    );

    // A run can only be applied once.
    await expect(
      service.applyMrpRun(actor, run.id, { selected_lines: ['PUMP-50'] }),
    ).rejects.toThrow(ConflictException);

    // Selecting a SKU that is not a produce line is rejected, not ignored.
    const unappliedRun = await service.runMrp(actor, { horizon_days: 30 });
    await expect(
      service.applyMrpRun(actor, unappliedRun.id, { selected_lines: ['MTR-1KW'] }),
    ).rejects.toThrow(BadRequestException);
  });

  it('nets inventory on-hand and inbound commitments when inventory is available', async () => {
    const inventory = {
      getInventoryItems: jest.fn().mockResolvedValue([
        {
          id: 'inv-1',
          sku: 'PUMP-50',
          name: 'Pump',
          quantity_on_hand: 40,
          quantity_reserved: 5,
          unit_cost: 1200,
        },
      ]),
      recordStockMovement: jest.fn().mockResolvedValue({ id: 'mv-1' }),
    };
    const { service } = build(
      {
        workOrders: [
          {
            id: 'wo-1',
            organization_id: 'org-1',
            work_order_number: 'WO-20261129-0001',
            output_sku: 'PUMP-50',
            output_item_name: 'Pump',
            quantity: 60,
            produced_quantity: 0,
            scrap_quantity: 0,
            status: 'released',
            priority: 'normal',
            planned_start: isoDay(0),
            planned_end: isoDay(0),
            version: 1,
          },
        ],
        inboundPlans: [
          {
            id: 'ip-1',
            organization_id: 'org-1',
            sku: 'PUMP-50',
            item_name: 'Pump',
            status: 'expected',
            expected_quantity: 30,
            accepted_quantity: 10,
          },
        ],
      },
      inventory,
    );

    const run = await service.runMrp(actor, {
      horizon_days: 30,
      safety_stock: 10,
    });
    const line = (run.lines || []).find((l) => l.sku === 'PUMP-50');
    // 60 demand + 10 safety stock - 40 on hand - 20 inbound outstanding
    expect(line!.on_hand).toBe(40);
    expect(line!.reserved).toBe(5);
    expect(line!.inbound_committed).toBe(20);
    expect(line!.net_requirement).toBe(10);
    expect(line!.source).toBe('inventory_lookup');
    expect(inventory.getInventoryItems).toHaveBeenCalled();

    // Issuing components with inventory wired records a stock-out movement.
    const ci2Id = '33333333-3333-4333-8333-333333333333';
    const { service: issuing } = build(
      {
        workOrders: [
          {
            id: 'wo-2',
            organization_id: 'org-1',
            work_order_number: 'WO-20261129-0002',
            output_sku: 'PUMP-50',
            output_item_name: 'Pump',
            quantity: 60,
            status: 'released',
            priority: 'normal',
            version: 1,
          },
        ],
        issues: [
          {
            id: ci2Id,
            organization_id: 'org-1',
            work_order_id: 'wo-2',
            sku: 'PUMP-50',
            component_name: 'Pump assembly',
            required_quantity: 5,
            issued_quantity: 0,
            version: 1,
          },
        ],
      },
      inventory,
    );

    await issuing.issueComponents(actor, 'wo-2', {
      issues: [{ id: ci2Id, issued_quantity: 5, warehouse: 'Main plant' }],
    });
    expect(inventory.recordStockMovement).toHaveBeenCalledWith(
      expect.objectContaining({
        itemId: 'inv-1',
        movement_type: 'out',
        quantity: 5,
        referenceType: 'production_work_order',
      }),
      actor.id,
      'org-1',
    );
  });
});