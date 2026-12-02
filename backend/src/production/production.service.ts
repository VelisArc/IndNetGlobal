import {
  BadRequestException,
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, In, Repository } from 'typeorm';
import { AuditService } from '../audit/audit.service';
import { Product } from '../catalog/entities/product.entity';
import { Blueprint } from '../procurement/entities/blueprint.entity';
import { BlueprintItem } from '../procurement/entities/blueprint-item.entity';
import { InboundPlan } from '../inbound/entities/inbound.entity';
import { InventoryService } from '../inventory/inventory.service';
import {
  optionalDate,
  optionalUuid,
  pickDefined,
  requireFields,
  requireNumber,
  requireString,
} from '../utils/validation.util';
import { WebhooksService } from '../webhooks/webhooks.service';
import { ProductionComponentIssue } from './entities/production-component-issue.entity';
import { OPEN_WORK_ORDER_STATUSES, WORK_ORDER_PRIORITIES, WORK_ORDER_STATUSES, WORK_ORDER_TRANSITIONS, WorkOrderPriority, WorkOrderStatus, ProductionWorkOrder } from './entities/production-work-order.entity';
import { MrpAction, MrpLine, MrpRunTotals, ProductionMrpRun } from './entities/production-mrp-run.entity';

const round2 = (n: number): number => Math.round(n * 100) / 100;
const round3 = (n: number): number => Math.round(n * 1000) / 1000;
const round4 = (n: number): number => Math.round(n * 10000) / 10000;

/** Numeric columns read back from the database may arrive as strings. */
const num = (value: unknown): number => {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : 0;
};

const trimmed = (value: unknown, max: number): string | null => {
  if (value === undefined || value === null) return null;
  const text = String(value).trim();
  if (!text) return null;
  return text.slice(0, max);
};

const todayIso = (): string => new Date().toISOString().slice(0, 10);
const documentDate = (): string => todayIso().replace(/-/g, '');

interface ComponentInput {
  sku: string;
  component_name: string;
  specification: string | null;
  quantity: number;
  unit_cost: number | null;
}

interface ActorLike {
  id?: string;
  organization_id: string;
  first_name?: string;
  last_name?: string;
}

interface DemandEntry {
  sku: string;
  item_name: string;
  quantity: number;
}

@Injectable()
export class ProductionService {
  private readonly logger = new Logger(ProductionService.name);

  constructor(
    @InjectRepository(ProductionWorkOrder)
    private readonly workOrderRepo: Repository<ProductionWorkOrder>,
    @InjectRepository(ProductionComponentIssue)
    private readonly componentIssueRepo: Repository<ProductionComponentIssue>,
    @InjectRepository(ProductionMrpRun)
    private readonly mrpRunRepo: Repository<ProductionMrpRun>,
    @InjectRepository(Blueprint)
    private readonly blueprintRepo: Repository<Blueprint>,
    @InjectRepository(BlueprintItem)
    private readonly blueprintItemRepo: Repository<BlueprintItem>,
    @InjectRepository(Product)
    private readonly productRepo: Repository<Product>,
    @InjectRepository(InboundPlan)
    private readonly inboundPlanRepo: Repository<InboundPlan>,
    private readonly dataSource: DataSource,
    private readonly auditService: AuditService,
    @Optional() private readonly inventoryService?: InventoryService,
    @Optional() private readonly webhooks?: WebhooksService,
  ) {}

  // ============================================================
  // Shared helpers
  // ============================================================

  /**
   * `<PREFIX>-<YYYYMMDD>-<4 digit sequence>` unique per organisation. The
   * sequence continues after the highest number issued for that day so two
   * concurrent planners cannot collide on the unique index.
   */
  private async nextDocumentNumber(
    repo: Repository<any>,
    orgId: string,
    prefix: string,
    column: string,
  ): Promise<string> {
    const dayPrefix = `${prefix}-${documentDate()}-`;
    const rows: Array<Record<string, unknown>> = await repo.find({
      where: { organization_id: orgId },
      select: [column],
      order: { created_at: 'DESC' },
      take: 500,
    });
    let sequence = 1;
    for (const row of rows) {
      const match = /-(\d{4})$/.exec(String(row[column] || ''));
      if (match) sequence = Math.max(sequence, Number(match[1]) + 1);
    }
    return `${dayPrefix}${String(sequence).padStart(4, '0')}`;
  }

  private assertTransition(from: WorkOrderStatus, to: WorkOrderStatus): void {
    if (from === to) return;
    if (!WORK_ORDER_TRANSITIONS[from].includes(to)) {
      throw new ConflictException(
        `Cannot transition work order from ${from} to ${to}`,
      );
    }
  }

  private findWorkOrder(
    repo: Repository<ProductionWorkOrder>,
    orgId: string,
    id: string,
  ) {
    return repo.findOne({ where: { id, organization_id: orgId } });
  }

  private findComponentIssues(
    repo: Repository<ProductionComponentIssue>,
    orgId: string,
    workOrderId: string,
  ): Promise<ProductionComponentIssue[]> {
    return repo.find({
      where: { organization_id: orgId, work_order_id: workOrderId },
      order: { created_at: 'ASC' },
    });
  }

  private componentRows(components: ComponentInput[], orgId: string, work_order_id: string) {
    const repo = this.componentIssueRepo;
    return components.map((component) =>
      repo.create({
        organization_id: orgId,
        work_order_id: work_order_id,
        sku: component.sku,
        component_name: component.component_name,
        specification: component.specification,
        required_quantity: component.quantity,
        unit_cost: component.unit_cost,
        total_cost: null,
        notes: '',
      }),
    );
  }

  /**
   * Resolves an explicit component list. Used both for the caller-supplied
   * override array and for the manual component editor.
   */
  private parseComponents(raw: any): ComponentInput[] {
    if (!Array.isArray(raw) || raw.length === 0) return [];
    return raw
      .slice(0, 200)
      .map((line: any, index: number): ComponentInput => {
        const sku = requireString(line?.sku, `components[${index}].sku`, {
          min: 1,
          max: 80,
        })!;
        const componentName = requireString(
          line?.component_name,
          `components[${index}].component_name`,
          { min: 1, max: 300 },
        )!;
        const quantity = requireNumber(
          line?.quantity,
          `components[${index}].quantity`,
          { min: 0.001, max: 10_000_000, required: true },
        )!;
        const unitCost = requireNumber(
          line?.unit_cost,
          `components[${index}].unit_cost`,
          { min: 0, max: 1_000_000_000 },
        );
        return {
          sku,
          component_name: componentName,
          specification: trimmed(line?.specification, 300),
          quantity: round3(quantity),
          unit_cost: unitCost === undefined ? null : round4(unitCost),
        };
      });
  }

  /**
   * Explodes blueprint BOM rows into component requirements using
   * required = component_quantity * work_order_quantity / blueprint_quantity.
   * Blueprint rows store the per-unit component quantity, so the divisor
   * defaults to 1; callers with batch-sized BOM rows pass `blueprint_quantity`.
   */
  private explodeBlueprint(
    items: BlueprintItem[],
    workOrderQuantity: number,
    blueprintQuantity: number,
  ): ComponentInput[] {
    const divisor = blueprintQuantity > 0 ? blueprintQuantity : 1;
    const components: ComponentInput[] = [];
    for (const item of items) {
      if (item.status && item.status !== 'active') continue;
      const sku = trimmed(item.component_code || item.component_name, 80);
      if (!sku) continue;
      const quantity = round3((num(item.quantity) * workOrderQuantity) / divisor);
      if (quantity <= 0) continue;
      components.push({
        sku,
        component_name: trimmed(item.component_name, 300) || sku,
        specification: trimmed(item.description, 300),
        quantity,
        unit_cost: num(item.target_cost) > 0 ? round4(num(item.target_cost)) : null,
      });
    }
    return components;
  }

  // ============================================================
  // Summary & listings
  // ============================================================

  async getSummary(orgId: string) {
    const [workOrders, componentIssues, mrpRuns] = await Promise.all([
      this.workOrderRepo.find({ where: { organization_id: orgId } }),
      this.componentIssueRepo.find({ where: { organization_id: orgId } }),
      this.mrpRunRepo.find({
        where: { organization_id: orgId },
        order: { created_at: 'DESC' },
        take: 100,
      }),
    ]);

    const workOrdersByStatus: Record<string, number> = {};
    for (const status of WORK_ORDER_STATUSES) workOrdersByStatus[status] = 0;

    let producedQuantity = 0;
    let scrapQuantity = 0;
    let estimatedMaterialCost = 0;
    let completedCount = 0;
    let onTimeCount = 0;

    for (const wo of workOrders) {
      workOrdersByStatus[wo.status] = (workOrdersByStatus[wo.status] || 0) + 1;
      producedQuantity += num(wo.produced_quantity);
      scrapQuantity += num(wo.scrap_quantity);
      estimatedMaterialCost += num(wo.estimated_unit_cost) * num(wo.quantity);
      if (wo.status === 'completed' || wo.status === 'closed') {
        completedCount += 1;
        if (
          wo.actual_end &&
          wo.planned_end &&
          new Date(wo.actual_end).getTime() <= new Date(wo.planned_end).getTime()
        ) {
          onTimeCount += 1;
        }
      }
    }

    let actualMaterialCost = 0;
    for (const issue of componentIssues) {
      actualMaterialCost += num(issue.total_cost);
    }

    const openSuggestions = mrpRuns.reduce(
      (sum, run) =>
        sum +
        (run.lines || []).filter((line) => num(line.net_requirement) > 0).length,
      0,
    );

    const denom = producedQuantity + scrapQuantity;
    return {
      total_work_orders: workOrders.length,
      work_orders_by_status: workOrdersByStatus,
      produced_quantity: round3(producedQuantity),
      scrap_quantity: round3(scrapQuantity),
      yield_pct: denom > 0 ? round2((producedQuantity / denom) * 100) : 0,
      on_time_completion_pct:
        completedCount > 0 ? round2((onTimeCount / completedCount) * 100) : 0,
      completed_work_orders: completedCount,
      open_mrp_suggestions: openSuggestions,
      estimated_material_cost: round2(estimatedMaterialCost),
      actual_material_cost: round2(actualMaterialCost),
    };
  }

  async listWorkOrders(
    orgId: string,
    filters: { status?: string; q?: string; priority?: string } = {},
  ) {
    const qb = this.workOrderRepo
      .createQueryBuilder('wo')
      .where('wo.organization_id = :orgId', { orgId });

    if (
      filters.status &&
      (WORK_ORDER_STATUSES as readonly string[]).includes(filters.status)
    ) {
      qb.andWhere('wo.status = :status', { status: filters.status });
    }
    if (
      filters.priority &&
      (WORK_ORDER_PRIORITIES as readonly string[]).includes(filters.priority)
    ) {
      qb.andWhere('wo.priority = :priority', { priority: filters.priority });
    }
    if (filters.q?.trim()) {
      const term = `%${filters.q.trim().toLowerCase()}%`;
      qb.andWhere(
        '(LOWER(wo.work_order_number) LIKE :term OR LOWER(wo.output_sku) LIKE :term OR LOWER(wo.output_item_name) LIKE :term)',
        { term },
      );
    }

    return qb.orderBy('wo.created_at', 'DESC').take(100).getMany();
  }

  async getWorkOrder(orgId: string, id: string) {
    const workOrder = await this.workOrderRepo.findOne({
      where: { id, organization_id: orgId },
    });
    if (!workOrder) throw new NotFoundException('Work order not found');

    const componentIssues = await this.findComponentIssues(
      this.componentIssueRepo,
      orgId,
      id,
    );
    const materialCost = round2(
      componentIssues.reduce((sum, issue) => sum + num(issue.total_cost), 0),
    );

    return {
      work_order: workOrder,
      component_issues: componentIssues,
      component_summary: {
        line_count: componentIssues.length,
        material_cost: materialCost,
        issued_lines: componentIssues.filter((i) => num(i.issued_quantity) > 0)
          .length,
      },
    };
  }

  // ============================================================
  // Create / update
  // ============================================================

  async createWorkOrder(actor: ActorLike, body: any) {
    const orgId = actor.organization_id;
    requireFields(body, ['output_sku', 'output_item_name', 'quantity']);
    optionalUuid(body.blueprint_id, 'blueprint_id');

    const outputSku = requireString(body.output_sku, 'output_sku', {
      min: 1,
      max: 80,
    })!;
    const outputItemName = requireString(
      body.output_item_name,
      'output_item_name',
      { min: 1, max: 300 },
    )!;
    const quantity = round3(
      requireNumber(body.quantity, 'quantity', {
        min: 0.001,
        max: 10_000_000,
        required: true,
      })!,
    );
    const priority = this.parsePriority(body.priority);
    const estimatedUnitCost =
      body.estimated_unit_cost === undefined || body.estimated_unit_cost === null
        ? null
        : round4(
            requireNumber(body.estimated_unit_cost, 'estimated_unit_cost', {
              min: 0,
              max: 1_000_000_000,
            })!,
          );

    const plannedStart = optionalDate(body.planned_start, 'planned_start');
    const plannedEnd = optionalDate(body.planned_end, 'planned_end');
    if (
      plannedStart &&
      plannedEnd &&
      plannedStart.getTime() > plannedEnd.getTime()
    ) {
      throw new BadRequestException(
        'planned_start must be on or before planned_end',
      );
    }

    const blueprintId: string | null = body.blueprint_id || null;
    let components = this.parseComponents(body.components);

    if (blueprintId && components.length === 0) {
      const blueprint = await this.blueprintRepo.findOne({
        where: { id: blueprintId, organization_id: orgId },
      });
      if (!blueprint) throw new NotFoundException('Blueprint not found');
      const items = await this.blueprintItemRepo.find({
        where: { blueprint_id: blueprintId },
        order: { sort_order: 'ASC', created_at: 'ASC' },
      });
      if (items.length === 0) {
        throw new BadRequestException(
          'Selected blueprint has no component lines; add components manually',
        );
      }
      const blueprintQuantity = requireNumber(
        body.blueprint_quantity ?? 1,
        'blueprint_quantity',
        { min: 0.001, max: 10_000_000 },
      );
      components = this.explodeBlueprint(
        items,
        quantity,
        blueprintQuantity === undefined ? 1 : blueprintQuantity,
      );
    }

    const workOrderNumber = await this.nextDocumentNumber(
      this.workOrderRepo,
      orgId,
      'WO',
      'work_order_number',
    );

    const saved = await this.dataSource.transaction(async (manager) => {
      const woRepo = manager.getRepository(ProductionWorkOrder);
      const issueRepo = manager.getRepository(ProductionComponentIssue);

      const workOrder = await woRepo.save(
        woRepo.create({
          organization_id: orgId,
          work_order_number: workOrderNumber,
          blueprint_id: blueprintId,
          output_sku: outputSku,
          output_item_name: outputItemName,
          quantity,
          status: 'draft',
          priority,
          planned_start: plannedStart ? plannedStart.toISOString().slice(0, 10) : null,
          planned_end: plannedEnd ? plannedEnd.toISOString().slice(0, 10) : null,
          planned_lot_number: trimmed(body.planned_lot_number, 80),
          warehouse: trimmed(body.warehouse, 120),
          estimated_unit_cost: estimatedUnitCost,
          operator_name: trimmed(body.operator_name, 160),
          notes: String(body.notes || '').trim().slice(0, 2000),
          linked_requisition: trimmed(body.linked_requisition, 80),
          created_by: actor.id || null,
        }),
      );

      if (components.length > 0) {
        await issueRepo.save(
          this.componentRows(components, orgId, workOrder.id),
        );
      }

      return workOrder;
    });

    await this.auditService.log({
      organization_id: orgId,
      actor_user_id: actor.id,
      action: 'production.work_order_create',
      resource_type: 'production_work_order',
      resource_id: saved.id,
      metadata: {
        work_order_number: saved.work_order_number,
        output_sku: saved.output_sku,
        quantity: saved.quantity,
        component_count: components.length,
        blueprint_id: blueprintId,
      },
    });

    await this.webhooks?.dispatchEvent(orgId, 'production.work_order_created', {
      work_order_id: saved.id,
      work_order_number: saved.work_order_number,
      output_sku: saved.output_sku,
      quantity: saved.quantity,
      component_count: components.length,
    });

    return saved;
  }

  private parsePriority(raw: unknown): WorkOrderPriority {
    if (raw === undefined || raw === null || raw === '') return 'normal';
    const priority = requireString(raw, 'priority', { max: 10 }) as WorkOrderPriority;
    if (!(WORK_ORDER_PRIORITIES as readonly string[]).includes(priority)) {
      throw new BadRequestException(
        `priority must be one of: ${WORK_ORDER_PRIORITIES.join(', ')}`,
      );
    }
    return priority;
  }

  async updateWorkOrder(actor: ActorLike, id: string, body: any) {
    const orgId = actor.organization_id;
    const workOrder = await this.workOrderRepo.findOne({
      where: { id, organization_id: orgId },
    });
    if (!workOrder) throw new NotFoundException('Work order not found');
    if (!['draft', 'planned'].includes(workOrder.status)) {
      throw new ConflictException(
        `Work order can only be edited in draft or planned status (current: ${workOrder.status})`,
      );
    }
    if (
      body.version !== undefined &&
      Number(body.version) !== num(workOrder.version)
    ) {
      throw new ConflictException(
        'Work order was updated by another member; refresh and retry',
      );
    }

    // Whitelist: organisation, document number and produced/scrap progress are
    // server-managed and can never be patched by a caller.
    const patch = pickDefined<ProductionWorkOrder>(body, [
      'blueprint_id',
      'output_sku',
      'output_item_name',
      'quantity',
      'planned_start',
      'planned_end',
      'priority',
      'planned_lot_number',
      'warehouse',
      'estimated_unit_cost',
      'operator_name',
      'notes',
      'linked_requisition',
    ]);

    if (patch.output_sku !== undefined) {
      patch.output_sku = requireString(patch.output_sku, 'output_sku', {
        min: 1,
        max: 80,
      })!;
    }
    if (patch.output_item_name !== undefined) {
      patch.output_item_name = requireString(
        patch.output_item_name,
        'output_item_name',
        { min: 1, max: 300 },
      )!;
    }
    if (patch.quantity !== undefined) {
      const nextQuantity = round3(
        requireNumber(patch.quantity, 'quantity', {
          min: 0.001,
          max: 10_000_000,
          required: true,
        })!,
      );
      if (
        nextQuantity <
        round3(num(workOrder.produced_quantity) + num(workOrder.scrap_quantity))
      ) {
        throw new BadRequestException(
          'quantity cannot be lower than the already produced + scrap quantity',
        );
      }
      patch.quantity = nextQuantity;
    }
    if (patch.priority !== undefined) {
      patch.priority = this.parsePriority(patch.priority);
    }
    if (patch.estimated_unit_cost !== undefined) {
      patch.estimated_unit_cost =
        patch.estimated_unit_cost === null
          ? null
          : round4(
              requireNumber(patch.estimated_unit_cost, 'estimated_unit_cost', {
                min: 0,
                max: 1_000_000_000,
              })!,
            );
    }
    if (patch.blueprint_id !== undefined && patch.blueprint_id !== null) {
      optionalUuid(patch.blueprint_id, 'blueprint_id');
      const blueprint = await this.blueprintRepo.findOne({
        where: { id: patch.blueprint_id, organization_id: orgId },
      });
      if (!blueprint) throw new NotFoundException('Blueprint not found');
    }
    if (patch.planned_start !== undefined && patch.planned_start !== null) {
      const date = optionalDate(patch.planned_start, 'planned_start');
      patch.planned_start = date ? date.toISOString().slice(0, 10) : null;
    }
    if (patch.planned_end !== undefined && patch.planned_end !== null) {
      const date = optionalDate(patch.planned_end, 'planned_end');
      patch.planned_end = date ? date.toISOString().slice(0, 10) : null;
    }
    const nextStart = patch.planned_start ?? workOrder.planned_start;
    const nextEnd = patch.planned_end ?? workOrder.planned_end;
    if (nextStart && nextEnd && String(nextStart) > String(nextEnd)) {
      throw new BadRequestException(
        'planned_start must be on or before planned_end',
      );
    }
    if (patch.planned_lot_number !== undefined) {
      patch.planned_lot_number = trimmed(patch.planned_lot_number, 80);
    }
    if (patch.warehouse !== undefined) {
      patch.warehouse = trimmed(patch.warehouse, 120);
    }
    if (patch.operator_name !== undefined) {
      patch.operator_name = trimmed(patch.operator_name, 160);
    }
    if (patch.linked_requisition !== undefined) {
      patch.linked_requisition = trimmed(patch.linked_requisition, 80);
    }
    if (patch.notes !== undefined) {
      patch.notes = String(patch.notes || '').trim().slice(0, 2000);
    }

    // Status stays inside the pre-release half of the state machine.
    let nextStatus: WorkOrderStatus | null = null;
    if (body.status !== undefined && body.status !== null && body.status !== '') {
      nextStatus = requireString(body.status, 'status', {
        max: 20,
      }) as WorkOrderStatus;
      if (!['draft', 'planned'].includes(nextStatus)) {
        throw new BadRequestException(
          'status may only be set to draft or planned through this endpoint',
        );
      }
      this.assertTransition(workOrder.status, nextStatus);
    }

    const components =
      body.components === undefined
        ? null
        : this.parseComponents(body.components);

    const saved = await this.dataSource.transaction(async (manager) => {
      const woRepo = manager.getRepository(ProductionWorkOrder);
      const issueRepo = manager.getRepository(ProductionComponentIssue);

      Object.assign(workOrder, patch);
      if (nextStatus) workOrder.status = nextStatus;
      workOrder.version = num(workOrder.version) + 1;
      const savedWo = await woRepo.save(workOrder);

      if (components) {
        const existing = await this.findComponentIssues(issueRepo, orgId, id);
        if (existing.length > 0) await issueRepo.remove(existing);
        if (components.length > 0) {
          await issueRepo.save(
            this.componentRows(components, orgId, id),
          );
        }
      }

      return savedWo;
    });

    await this.auditService.log({
      organization_id: orgId,
      actor_user_id: actor.id,
      action: 'production.work_order_update',
      resource_type: 'production_work_order',
      resource_id: saved.id,
      metadata: {
        work_order_number: saved.work_order_number,
        status: saved.status,
        version: saved.version,
      },
    });

    await this.webhooks?.dispatchEvent(orgId, 'production.work_order_updated', {
      work_order_id: saved.id,
      work_order_number: saved.work_order_number,
      status: saved.status,
    });

    return saved;
  }

  // ============================================================
  // Lifecycle
  // ============================================================

  async releaseWorkOrder(actor: ActorLike, id: string) {
    const orgId = actor.organization_id;
    const workOrder = await this.workOrderRepo.findOne({
      where: { id, organization_id: orgId },
    });
    if (!workOrder) throw new NotFoundException('Work order not found');
    if (workOrder.status === 'released') {
      throw new ConflictException('Work order is already released');
    }
    this.assertTransition(workOrder.status, 'released');

    const componentIssues = await this.findComponentIssues(
      this.componentIssueRepo,
      orgId,
      id,
    );
    if (componentIssues.length === 0) {
      throw new BadRequestException(
        'Cannot release a work order without component lines',
      );
    }
    if (!workOrder.planned_start || !workOrder.planned_end) {
      throw new BadRequestException(
        'planned_start and planned_end are required before release',
      );
    }
    if (String(workOrder.planned_start) > String(workOrder.planned_end)) {
      throw new BadRequestException(
        'planned_start must be on or before planned_end',
      );
    }

    workOrder.status = 'released';
    workOrder.version = num(workOrder.version) + 1;
    const saved = await this.workOrderRepo.save(workOrder);

    await this.auditService.log({
      organization_id: orgId,
      actor_user_id: actor.id,
      action: 'production.work_order_release',
      resource_type: 'production_work_order',
      resource_id: saved.id,
      metadata: {
        work_order_number: saved.work_order_number,
        component_count: componentIssues.length,
      },
    });

    await this.webhooks?.dispatchEvent(
      orgId,
      'production.work_order_released',
      {
        work_order_id: saved.id,
        work_order_number: saved.work_order_number,
        output_sku: saved.output_sku,
        quantity: saved.quantity,
        component_count: componentIssues.length,
      },
    );

    return saved;
  }

  async startWorkOrder(actor: ActorLike, id: string) {
    const orgId = actor.organization_id;
    const workOrder = await this.workOrderRepo.findOne({
      where: { id, organization_id: orgId },
    });
    if (!workOrder) throw new NotFoundException('Work order not found');
    this.assertTransition(workOrder.status, 'in_progress');

    const componentIssues = await this.findComponentIssues(
      this.componentIssueRepo,
      orgId,
      id,
    );
    // Explicit pre-condition: production cannot start until material has
    // actually left the stores for this order.
    if (!componentIssues.some((issue) => num(issue.issued_quantity) > 0)) {
      throw new BadRequestException(
        'Issue at least one component before starting production',
      );
    }

    workOrder.status = 'in_progress';
    workOrder.actual_start = new Date();
    workOrder.version = num(workOrder.version) + 1;
    const saved = await this.workOrderRepo.save(workOrder);

    await this.auditService.log({
      organization_id: orgId,
      actor_user_id: actor.id,
      action: 'production.work_order_start',
      resource_type: 'production_work_order',
      resource_id: saved.id,
      metadata: { work_order_number: saved.work_order_number },
    });

    await this.webhooks?.dispatchEvent(orgId, 'production.work_order_started', {
      work_order_id: saved.id,
      work_order_number: saved.work_order_number,
      output_sku: saved.output_sku,
      actual_start: saved.actual_start,
    });

    return saved;
  }

  async cancelWorkOrder(actor: ActorLike, id: string, reason?: string) {
    const orgId = actor.organization_id;
    const workOrder = await this.workOrderRepo.findOne({
      where: { id, organization_id: orgId },
    });
    if (!workOrder) throw new NotFoundException('Work order not found');
    this.assertTransition(workOrder.status, 'cancelled');

    const note = reason ? String(reason).trim().slice(0, 500) : '';
    workOrder.status = 'cancelled';
    workOrder.notes = workOrder.notes
      ? `${workOrder.notes}\nCancelled: ${note || 'no reason given'}`
      : `Cancelled: ${note || 'no reason given'}`;
    workOrder.version = num(workOrder.version) + 1;
    const saved = await this.workOrderRepo.save(workOrder);

    await this.auditService.log({
      organization_id: orgId,
      actor_user_id: actor.id,
      action: 'production.work_order_cancel',
      resource_type: 'production_work_order',
      resource_id: saved.id,
      metadata: { work_order_number: saved.work_order_number, reason: note },
    });

    await this.webhooks?.dispatchEvent(
      orgId,
      'production.work_order_cancelled',
      {
        work_order_id: saved.id,
        work_order_number: saved.work_order_number,
        reason: note,
      },
    );

    return saved;
  }

  // ============================================================
  // Component issues
  // ============================================================

  async issueComponents(
    actor: ActorLike,
    id: string,
    body: { issues?: any[] },
  ) {
    const orgId = actor.organization_id;
    requireFields(body, ['issues']);
    if (!Array.isArray(body.issues) || body.issues.length === 0) {
      throw new BadRequestException('issues must be a non-empty array');
    }

    const result = await this.dataSource.transaction(async (manager) => {
      const woRepo = manager.getRepository(ProductionWorkOrder);
      const issueRepo = manager.getRepository(ProductionComponentIssue);

      const workOrder = await this.findWorkOrder(woRepo, orgId, id);
      if (!workOrder) throw new NotFoundException('Work order not found');
      if (!['released', 'in_progress'].includes(workOrder.status)) {
        throw new ConflictException(
          `Components can only be issued to released or in-progress work orders (current: ${workOrder.status})`,
        );
      }

      const issues = await this.findComponentIssues(issueRepo, orgId, id);
      const byId = new Map(issues.map((issue) => [issue.id, issue]));
      const updated: ProductionComponentIssue[] = [];

      body.issues.slice(0, 200).forEach((line: any, index: number) => {
        const issueId = requireString(line?.id, `issues[${index}].id`, {
          min: 1,
          max: 80,
        })!;
        optionalUuid(issueId, `issues[${index}].id`);
        const target = byId.get(issueId);
        if (!target) {
          throw new NotFoundException(
            `Component issue ${issueId} is not part of this work order`,
          );
        }
        const addQuantity = requireNumber(
          line?.issued_quantity,
          `issues[${index}].issued_quantity`,
          { min: 0.001, max: 10_000_000, required: true },
        )!;
        const remaining = round3(
          num(target.required_quantity) - num(target.issued_quantity),
        );
        if (addQuantity > remaining) {
          throw new BadRequestException(
            `Cannot issue ${addQuantity} of ${target.sku}: only ${remaining} of the required ${target.required_quantity} remains unissued`,
          );
        }

        if (line.lot_number !== undefined) {
          target.lot_number = trimmed(line.lot_number, 80);
        }
        if (line.warehouse !== undefined) {
          target.warehouse = trimmed(line.warehouse, 120);
        }
        if (line.unit_cost !== undefined && line.unit_cost !== null) {
          target.unit_cost = round4(
            requireNumber(line.unit_cost, `issues[${index}].unit_cost`, {
              min: 0,
              max: 1_000_000_000,
            })!,
          );
        }
        if (line.notes !== undefined) {
          target.notes = String(line.notes || '').trim().slice(0, 2000);
        }

        target.issued_quantity = round3(
          num(target.issued_quantity) + addQuantity,
        );
        target.issued_at = new Date();
        target.issued_by = actor.id || null;
        updated.push(target);
      });

      // Inventory is optional: fall back to a caller-supplied unit cost, then
      // to a catalog lookup, and leave cost unresolved when neither exists.
      if (this.inventoryService) {
        for (const issue of updated) {
          if (issue.unit_cost !== null && issue.unit_cost !== undefined) continue;
          try {
            const items = await this.inventoryService.getInventoryItems(
              undefined,
              { sku: issue.sku },
              orgId,
            );
            const priced = items.find((item) => num(item.unit_cost) > 0);
            if (priced) issue.unit_cost = round4(num(priced.unit_cost));
          } catch (err: any) {
            this.logger.warn(
              `Inventory cost lookup skipped for ${issue.sku}: ${err?.message || err}`,
            );
          }
        }
      }

      for (const issue of updated) {
        if (issue.unit_cost !== null && issue.unit_cost !== undefined) {
          issue.total_cost = round2(
            num(issue.unit_cost) * num(issue.issued_quantity),
          );
        }
      }

      const savedIssues = await issueRepo.save(updated);
      return { workOrder, savedIssues };
    });

    // Best-effort stock-out movements after commit; never block the issue.
    if (this.inventoryService) {
      for (const issue of result.savedIssues) {
        try {
          const items = await this.inventoryService.getInventoryItems(
            undefined,
            { sku: issue.sku },
            orgId,
          );
          const item = items[0];
          if (!item) continue;
          await this.inventoryService.recordStockMovement(
            {
              itemId: item.id,
              warehouseId: item.warehouse_id,
              movement_type: 'out',
              quantity: num(issue.issued_quantity),
              reference: result.workOrder.work_order_number,
              referenceType: 'production_work_order',
              notes: `Issued to ${result.workOrder.work_order_number} (${issue.component_name})`,
              performed_by: actor.id,
            },
            actor.id,
            orgId,
          );
        } catch (err: any) {
          this.logger.warn(
            `Stock movement skipped for ${issue.sku}: ${err?.message || err}`,
          );
        }
      }
    }

    await this.auditService.log({
      organization_id: orgId,
      actor_user_id: actor.id,
      action: 'production.components_issue',
      resource_type: 'production_work_order',
      resource_id: result.workOrder.id,
      metadata: {
        work_order_number: result.workOrder.work_order_number,
        issued: result.savedIssues.map((issue) => ({
          sku: issue.sku,
          issued_quantity: issue.issued_quantity,
          lot_number: issue.lot_number,
        })),
      },
    });

    await this.webhooks?.dispatchEvent(orgId, 'production.components_issued', {
      work_order_id: result.workOrder.id,
      work_order_number: result.workOrder.work_order_number,
      issues: result.savedIssues.map((issue) => ({
        component_issue_id: issue.id,
        sku: issue.sku,
        issued_quantity: issue.issued_quantity,
        lot_number: issue.lot_number,
        warehouse: issue.warehouse,
        unit_cost: issue.unit_cost,
        total_cost: issue.total_cost,
      })),
    });

    return {
      work_order: result.workOrder,
      component_issues: result.savedIssues,
    };
  }

  async recordProduction(
    actor: ActorLike,
    id: string,
    body: {
      produced_quantity: number;
      scrap_quantity?: number;
      actual_unit_cost?: number;
      lot_number?: string;
    },
  ) {
    const orgId = actor.organization_id;
    requireFields(body, ['produced_quantity']);
    const producedQuantity = round3(
      requireNumber(body.produced_quantity, 'produced_quantity', {
        min: 0,
        max: 10_000_000,
        required: true,
      })!,
    );
    const scrapQuantity = round3(
      requireNumber(body.scrap_quantity ?? 0, 'scrap_quantity', {
        min: 0,
        max: 10_000_000,
      }) ?? 0,
    );
    const suppliedUnitCost =
      body.actual_unit_cost === undefined || body.actual_unit_cost === null
        ? null
        : round4(
            requireNumber(body.actual_unit_cost, 'actual_unit_cost', {
              min: 0,
              max: 1_000_000_000,
            })!,
          );

    const result = await this.dataSource.transaction(async (manager) => {
      const woRepo = manager.getRepository(ProductionWorkOrder);
      const issueRepo = manager.getRepository(ProductionComponentIssue);

      const workOrder = await this.findWorkOrder(woRepo, orgId, id);
      if (!workOrder) throw new NotFoundException('Work order not found');
      if (workOrder.status !== 'in_progress') {
        throw new ConflictException(
          `Production can only be recorded for in-progress work orders (current: ${workOrder.status})`,
        );
      }

      const remaining = round3(
        num(workOrder.quantity) -
          num(workOrder.produced_quantity) -
          num(workOrder.scrap_quantity),
      );
      if (producedQuantity > remaining) {
        throw new BadRequestException(
          `Cannot record ${producedQuantity}: only ${remaining} of the planned ${workOrder.quantity} remains`,
        );
      }

      workOrder.produced_quantity = round3(
        num(workOrder.produced_quantity) + producedQuantity,
      );
      workOrder.scrap_quantity = round3(
        num(workOrder.scrap_quantity) + scrapQuantity,
      );
      if (body.lot_number !== undefined) {
        workOrder.planned_lot_number = trimmed(body.lot_number, 80);
      }

      const issues = await this.findComponentIssues(issueRepo, orgId, id);
      const materialCost = round2(
        issues.reduce((sum, issue) => sum + num(issue.total_cost), 0),
      );
      const producedTotal = num(workOrder.produced_quantity);
      if (suppliedUnitCost !== null) {
        workOrder.actual_unit_cost = suppliedUnitCost;
      } else if (producedTotal > 0) {
        workOrder.actual_unit_cost = round4(materialCost / producedTotal);
      }

      const fullyAccounted =
        round3(producedTotal + num(workOrder.scrap_quantity)) >=
        round3(num(workOrder.quantity));
      if (fullyAccounted) {
        workOrder.status = 'completed';
        workOrder.actual_end = new Date();
      }
      workOrder.version = num(workOrder.version) + 1;

      const savedWorkOrder = await woRepo.save(workOrder);
      return {
        workOrder: savedWorkOrder,
        material_cost: materialCost,
        completed: fullyAccounted,
      };
    });

    // Best-effort finished-goods receipt into inventory after commit.
    if (this.inventoryService && producedQuantity > 0) {
      try {
        const items = await this.inventoryService.getInventoryItems(
          undefined,
          { sku: result.workOrder.output_sku },
          orgId,
        );
        const item = items[0];
        if (item) {
          await this.inventoryService.recordStockMovement(
            {
              itemId: item.id,
              warehouseId: item.warehouse_id,
              movement_type: 'in',
              quantity: producedQuantity,
              reference: result.workOrder.work_order_number,
              referenceType: 'production_work_order',
              notes: `Finished goods from ${result.workOrder.work_order_number}`,
              performed_by: actor.id,
            },
            actor.id,
            orgId,
          );
        }
      } catch (err: any) {
        this.logger.warn(
          `Finished goods movement skipped for ${result.workOrder.output_sku}: ${err?.message || err}`,
        );
      }
    }

    await this.auditService.log({
      organization_id: orgId,
      actor_user_id: actor.id,
      action: result.completed
        ? 'production.work_order_complete'
        : 'production.production_record',
      resource_type: 'production_work_order',
      resource_id: result.workOrder.id,
      metadata: {
        work_order_number: result.workOrder.work_order_number,
        produced_quantity: result.workOrder.produced_quantity,
        scrap_quantity: result.workOrder.scrap_quantity,
        material_cost: result.material_cost,
        actual_unit_cost: result.workOrder.actual_unit_cost,
      },
    });

    if (result.completed) {
      await this.webhooks?.dispatchEvent(
        orgId,
        'production.work_order_completed',
        {
          work_order_id: result.workOrder.id,
          work_order_number: result.workOrder.work_order_number,
          output_sku: result.workOrder.output_sku,
          produced_quantity: result.workOrder.produced_quantity,
          scrap_quantity: result.workOrder.scrap_quantity,
          actual_unit_cost: result.workOrder.actual_unit_cost,
        },
      );
    } else {
      await this.webhooks?.dispatchEvent(
        orgId,
        'production.production_recorded',
        {
          work_order_id: result.workOrder.id,
          work_order_number: result.workOrder.work_order_number,
          produced_quantity: result.workOrder.produced_quantity,
          scrap_quantity: result.workOrder.scrap_quantity,
        },
      );
    }

    return {
      work_order: result.workOrder,
      material_cost: result.material_cost,
      completed: result.completed,
    };
  }

  // ============================================================
  // MRP
  // ============================================================

  async runMrp(actor: ActorLike, body: any = {}) {
    const orgId = actor.organization_id;
    const horizonDays = Math.round(
      requireNumber(body.horizon_days ?? 30, 'horizon_days', {
        min: 1,
        max: 365,
      }) ?? 30,
    );
    const safetyStock = round3(
      requireNumber(body.safety_stock ?? 0, 'safety_stock', {
        min: 0,
        max: 1_000_000,
      }) ?? 0,
    );
    const horizonEnd = new Date(Date.now() + horizonDays * 86_400_000)
      .toISOString()
      .slice(0, 10);

    const [workOrders, blueprints, inboundPlans, products] = await Promise.all([
      this.workOrderRepo.find({ where: { organization_id: orgId } }),
      this.blueprintRepo.find({
        where: { organization_id: orgId },
        order: { created_at: 'DESC' },
      }),
      this.inboundPlanRepo.find({ where: { organization_id: orgId } }),
      this.productRepo.find({ where: { organization_id: orgId } }),
    ]);

    const blueprintItems: BlueprintItem[] = blueprints.length
      ? await this.blueprintItemRepo.find({
          where: { blueprint_id: In(blueprints.map((bp) => bp.id)) },
        })
      : [];
    const productById = new Map(products.map((p) => [p.id, p]));

    // Demand: open work orders whose planned completion falls inside the
    // horizon, net of what has already been produced.
    const demandBySku = new Map<string, DemandEntry>();
    for (const wo of workOrders) {
      if (!OPEN_WORK_ORDER_STATUSES.includes(wo.status)) continue;
      if (wo.planned_end && String(wo.planned_end) > horizonEnd) continue;
      const remaining = round3(
        num(wo.quantity) - num(wo.produced_quantity) - num(wo.scrap_quantity),
      );
      if (remaining <= 0) continue;
      const sku = String(wo.output_sku || '').trim();
      if (!sku) continue;
      const key = sku.toLowerCase();
      const current = demandBySku.get(key) || {
        sku,
        item_name: wo.output_item_name || sku,
        quantity: 0,
      };
      current.quantity = round3(current.quantity + remaining);
      demandBySku.set(key, current);
    }

    // Blueprint membership makes a SKU manufacturable in-house ("produce"): a
    // blueprint either builds that product SKU or lists it as a BOM line of a
    // recipe (a sub-assembly produced from its own components).
    const blueprintBySku = new Map<
      string,
      { item_name: string; count: number; blueprint_id: string }
    >();
    const registerBlueprintSku = (
      rawSku: unknown,
      itemName: unknown,
      blueprintId: string,
    ) => {
      const sku = String(rawSku || '').trim();
      if (!sku) return;
      const key = sku.toLowerCase();
      const current = blueprintBySku.get(key) || {
        item_name: String(itemName || sku),
        count: 0,
        blueprint_id: blueprintId,
      };
      current.count += 1;
      blueprintBySku.set(key, current);
    };
    for (const blueprint of blueprints) {
      const product = blueprint.product_id
        ? productById.get(blueprint.product_id)
        : undefined;
      registerBlueprintSku(product?.sku, product?.name ?? blueprint.name, blueprint.id);
    }
    for (const item of blueprintItems) {
      if (item.status && item.status !== 'active') continue;
      registerBlueprintSku(
        item.component_code || item.component_name,
        item.component_name,
        item.blueprint_id,
      );
    }

    // Inventory on-hand / reserved (per organisation) when the module is wired.
    const inventoryAvailable = Boolean(this.inventoryService);
    const stockBySku = new Map<
      string,
      { on_hand: number; reserved: number; unit_cost: number | null }
    >();
    if (inventoryAvailable) {
      try {
        const items = await this.inventoryService!.getInventoryItems(
          undefined,
          undefined,
          orgId,
        );
        for (const item of items) {
          const key = String(item.sku || '').toLowerCase();
          if (!key) continue;
          const current = stockBySku.get(key) || {
            on_hand: 0,
            reserved: 0,
            unit_cost: null,
          };
          current.on_hand = round3(current.on_hand + num(item.quantity_on_hand));
          current.reserved = round3(
            current.reserved + num(item.quantity_reserved),
          );
          if (current.unit_cost === null && num(item.unit_cost) > 0) {
            current.unit_cost = round4(num(item.unit_cost));
          }
          stockBySku.set(key, current);
        }
      } catch (err: any) {
        this.logger.warn(
          `Inventory lookup skipped for MRP run: ${err?.message || err}`,
        );
      }
    }

    const inboundBySku = new Map<string, number>();
    for (const plan of inboundPlans) {
      if (plan.status !== 'expected' && plan.status !== 'partial') continue;
      const outstanding = round3(
        Math.max(0, num(plan.expected_quantity) - num(plan.accepted_quantity)),
      );
      if (outstanding <= 0) continue;
      const key = String(plan.sku || '').toLowerCase();
      if (!key) continue;
      inboundBySku.set(key, round3((inboundBySku.get(key) || 0) + outstanding));
    }

    const skuKeys = new Set<string>([
      ...demandBySku.keys(),
      ...blueprintBySku.keys(),
    ]);

    const lines: MrpLine[] = [];
    for (const key of Array.from(skuKeys).sort()) {
      const demand = demandBySku.get(key);
      const stock = stockBySku.get(key);
      const blueprint = blueprintBySku.get(key);
      const onHand = stock ? round3(stock.on_hand) : 0;
      const reserved = stock ? round3(stock.reserved) : 0;
      const inbound = round3(inboundBySku.get(key) || 0);
      const demandQuantity = round3(demand?.quantity || 0);
      const netRequirement = round3(
        Math.max(0, demandQuantity + safetyStock - onHand - inbound),
      );
      const action: MrpAction =
        netRequirement <= 0 ? 'none' : blueprint ? 'produce' : 'purchase';
      lines.push({
        sku: demand?.sku || key,
        item_name: demand?.item_name || blueprint?.item_name || key,
        blueprint_count: blueprint?.count || 0,
        demand_quantity: demandQuantity,
        on_hand: onHand,
        inbound_committed: inbound,
        reserved,
        net_requirement: netRequirement,
        suggested_order_quantity: netRequirement > 0 ? netRequirement : 0,
        source: inventoryAvailable ? 'inventory_lookup' : 'inventory_unavailable',
        action,
      });
    }

    const totals: MrpRunTotals = {
      total_lines: lines.length,
      purchase_lines: lines.filter((line) => line.action === 'purchase').length,
      produce_lines: lines.filter((line) => line.action === 'produce').length,
      total_demand_quantity: round3(
        lines.reduce((sum, line) => sum + num(line.demand_quantity), 0),
      ),
      total_net_requirement: round3(
        lines.reduce((sum, line) => sum + num(line.net_requirement), 0),
      ),
    };

    const runNumber = await this.nextDocumentNumber(
      this.mrpRunRepo,
      orgId,
      'MRP',
      'run_number',
    );

    const saved = await this.mrpRunRepo.save(
      this.mrpRunRepo.create({
        organization_id: orgId,
        run_number: runNumber,
        horizon_days: horizonDays,
        safety_stock: safetyStock,
        status: 'generated',
        lines,
        totals,
        created_by: actor.id || null,
      }),
    );

    await this.auditService.log({
      organization_id: orgId,
      actor_user_id: actor.id,
      action: 'production.mrp_run',
      resource_type: 'production_mrp_run',
      resource_id: saved.id,
      metadata: {
        run_number: saved.run_number,
        horizon_days: horizonDays,
        totals,
      },
    });

    await this.webhooks?.dispatchEvent(orgId, 'production.mrp_generated', {
      run_id: saved.id,
      run_number: saved.run_number,
      horizon_days: horizonDays,
      safety_stock: safetyStock,
      totals,
    });

    return saved;
  }

  async listMrpRuns(orgId: string) {
    return this.mrpRunRepo.find({
      where: { organization_id: orgId },
      order: { created_at: 'DESC' },
      take: 100,
    });
  }

  async getMrpRun(orgId: string, id: string) {
    const run = await this.mrpRunRepo.findOne({
      where: { id, organization_id: orgId },
    });
    if (!run) throw new NotFoundException('MRP run not found');
    return run;
  }

  async applyMrpRun(
    actor: ActorLike,
    id: string,
    body: { selected_lines?: string[] },
  ) {
    const orgId = actor.organization_id;
    requireFields(body, ['selected_lines']);
    if (!Array.isArray(body.selected_lines) || body.selected_lines.length === 0) {
      throw new BadRequestException(
        'selected_lines must be a non-empty array of SKUs',
      );
    }

    const run = await this.mrpRunRepo.findOne({
      where: { id, organization_id: orgId },
    });
    if (!run) throw new NotFoundException('MRP run not found');
    if (run.status === 'applied') {
      throw new ConflictException('MRP run has already been applied');
    }

    const selected = new Set(
      body.selected_lines
        .map((sku) => String(sku || '').trim().toLowerCase())
        .filter(Boolean),
    );
    const produceLines = (run.lines || []).filter(
      (line) =>
        line.action === 'produce' &&
        selected.has(String(line.sku || '').trim().toLowerCase()),
    );
    if (produceLines.length === 0) {
      throw new BadRequestException(
        'None of the selected SKUs is a produce line on this run',
      );
    }

    const horizonEnd = new Date(
      Date.now() + (num(run.horizon_days) || 30) * 86_400_000,
    )
      .toISOString()
      .slice(0, 10);

    const created = await this.dataSource.transaction(async (manager) => {
      const woRepo = manager.getRepository(ProductionWorkOrder);
      const issueRepo = manager.getRepository(ProductionComponentIssue);
      const runRepo = manager.getRepository(ProductionMrpRun);
      const blueprintRepo = manager.getRepository(Blueprint);
      const blueprintItemRepo = manager.getRepository(BlueprintItem);
      const productRepo = manager.getRepository(Product);

      // Blueprint BOMs for the selected SKUs, used to pre-fill components.
      const blueprints = await blueprintRepo.find({
        where: { organization_id: orgId },
        order: { created_at: 'DESC' },
      });
      const products = await productRepo.find({
        where: { organization_id: orgId },
      });
      const productById = new Map(products.map((p) => [p.id, p]));
      const items = blueprints.length
        ? await blueprintItemRepo.find({
            where: { blueprint_id: In(blueprints.map((bp) => bp.id)) },
          })
        : [];

      /** Recipe that builds this SKU: its own blueprint wins over any parent recipe. */
      const blueprintForSku = (sku: unknown): string | null => {
        const key = String(sku || '').trim().toLowerCase();
        if (!key) return null;
        const built = blueprints.find((bp) => {
          const product = bp.product_id ? productById.get(bp.product_id) : undefined;
          return (
            product?.sku && String(product.sku).trim().toLowerCase() === key
          );
        });
        if (built) return built.id;
        const listed = items.find(
          (item) =>
            String(item.component_code || item.component_name || '')
              .trim()
              .toLowerCase() === key &&
            (!item.status || item.status === 'active'),
        );
        return listed ? listed.blueprint_id : null;
      };

      const workOrders: ProductionWorkOrder[] = [];
      for (const line of produceLines) {
        const quantity = round3(
          Math.max(
            0.001,
            num(line.suggested_order_quantity) || num(line.net_requirement),
          ),
        );
        const blueprintId = blueprintForSku(line.sku);

        const workOrderNumber = await this.nextDocumentNumber(
          woRepo,
          orgId,
          'WO',
          'work_order_number',
        );
        const workOrder = await woRepo.save(
          woRepo.create({
            organization_id: orgId,
            work_order_number: workOrderNumber,
            blueprint_id: blueprintId,
            output_sku: line.sku,
            output_item_name: line.item_name || line.sku,
            quantity,
            status: 'draft',
            planned_start: todayIso(),
            planned_end: horizonEnd,
            notes: `Draft created from MRP run ${run.run_number}`,
            linked_requisition: run.run_number,
            created_by: actor.id || null,
          }),
        );

        if (blueprintId) {
          const bom = items.filter((item) => item.blueprint_id === blueprintId);
          const components = this.explodeBlueprint(bom, quantity, 1);
          if (components.length > 0) {
            await issueRepo.save(
              this.componentRows(components, orgId, workOrder.id),
            );
          }
        }

        workOrders.push(workOrder);
      }

      run.status = 'applied';
      await runRepo.save(run);
      return workOrders;
    });

    await this.auditService.log({
      organization_id: orgId,
      actor_user_id: actor.id,
      action: 'production.mrp_apply',
      resource_type: 'production_mrp_run',
      resource_id: run.id,
      metadata: {
        run_number: run.run_number,
        selected_lines: produceLines.map((line) => line.sku),
        work_orders: created.map((wo) => wo.work_order_number),
      },
    });

    await this.webhooks?.dispatchEvent(orgId, 'production.mrp_applied', {
      run_id: run.id,
      run_number: run.run_number,
      work_order_ids: created.map((wo) => wo.id),
      work_order_numbers: created.map((wo) => wo.work_order_number),
      selected_lines: produceLines.map((line) => line.sku),
    });

    return {
      run,
      work_orders: created,
    };
  }

  // ============================================================
  // Yield report
  // ============================================================

  async getYieldReport(orgId: string) {
    const [workOrders, componentIssues] = await Promise.all([
      this.workOrderRepo.find({
        where: { organization_id: orgId },
        order: { created_at: 'ASC' },
      }),
      this.componentIssueRepo.find({ where: { organization_id: orgId } }),
    ]);

    const materialCostByWorkOrder = new Map<string, number>();
    for (const issue of componentIssues) {
      materialCostByWorkOrder.set(
        issue.work_order_id,
        round2(
          (materialCostByWorkOrder.get(issue.work_order_id) || 0) +
            num(issue.total_cost),
        ),
      );
    }

    const bySku = new Map<
      string,
      {
        sku: string;
        item_name: string;
        work_orders: number;
        produced_quantity: number;
        scrap_quantity: number;
        material_cost: number;
      }
    >();
    for (const wo of workOrders) {
      const key = String(wo.output_sku || '').trim() || 'unknown';
      const current = bySku.get(key) || {
        sku: key,
        item_name: wo.output_item_name || key,
        work_orders: 0,
        produced_quantity: 0,
        scrap_quantity: 0,
        material_cost: 0,
      };
      current.work_orders += 1;
      current.produced_quantity = round3(
        current.produced_quantity + num(wo.produced_quantity),
      );
      current.scrap_quantity = round3(
        current.scrap_quantity + num(wo.scrap_quantity),
      );
      current.material_cost = round2(
        current.material_cost + (materialCostByWorkOrder.get(wo.id) ?? 0),
      );
      bySku.set(key, current);
    }

    const bySkuRows = Array.from(bySku.values())
      .map((row) => {
        const denom = row.produced_quantity + row.scrap_quantity;
        return {
          ...row,
          yield_pct:
            denom > 0 ? round2((row.produced_quantity / denom) * 100) : 0,
          cost_per_unit:
            row.produced_quantity > 0
              ? round2(row.material_cost / row.produced_quantity)
              : 0,
        };
      })
      .sort((a, b) => b.produced_quantity - a.produced_quantity);

    // Cost-per-unit trend, one point per completed work order — safe to plot.
    const trend = workOrders
      .filter((wo) => num(wo.produced_quantity) > 0 && wo.actual_end)
      .map((wo) => ({
        date: new Date(wo.actual_end as Date).toISOString().slice(0, 10),
        work_order_number: wo.work_order_number,
        sku: wo.output_sku,
        produced_quantity: round3(num(wo.produced_quantity)),
        cost_per_unit: round2(
          num(wo.actual_unit_cost) ||
            round2(
              (materialCostByWorkOrder.get(wo.id) ?? 0) /
                Math.max(0.001, num(wo.produced_quantity)),
            ),
        ),
      }))
      .sort((a, b) => a.date.localeCompare(b.date));

    return { by_sku: bySkuRows, trend };
  }
}
