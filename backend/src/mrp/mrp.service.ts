import {
  BadRequestException,
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, EntityManager, Repository } from 'typeorm';

import {
  MrpBom,
  MrpDemand,
  MrpEvent,
  MrpItem,
  MrpPlannedOrder,
  MrpRequirement,
  MrpRun,
} from './entities';
import {
  CreateBomDto,
  CreateDemandDto,
  RunMrpDto,
  UpdateDemandStatusDto,
  UpsertItemDto,
} from './dto';
import {
  BomLine,
  DemandLine,
  daysUntil,
  explodeBom,
  lateWarning,
  lotSize,
  netRequirement,
  offsetDate,
  round4,
  weekOf,
} from './mrp-math.util';
import { Organization } from '../iam/entities/organization.entity';
import { AuditService } from '../audit/audit.service';
import { NotificationService } from '../notifications/notifications.service';
import { DomainEventsService } from '../events/domain-events.service';
import { ProcurementService } from '../procurement/procurement.service';

const MAX_BOM_DEPTH = 12;

export interface MrpRunSummary {
  run: MrpRun;
  requirements: MrpRequirement[];
  planned_orders: MrpPlannedOrder[];
  warnings: string[];
}

export interface MrpAnalytics {
  totals: {
    runs: number;
    items: number;
    bom_lines: number;
    open_demands: number;
    planned_orders: number;
    released_orders: number;
    planned_value: number;
    released_value: number;
  };
  demand_by_source: Record<string, number>;
  demand_by_status: Record<string, number>;
  lot_rule_mix: Record<string, number>;
  upcoming_due: Array<{
    item_code: string;
    description: string;
    due_date: string;
    qty: number;
    days_remaining: number;
  }>;
  top_shortages: Array<{
    item_code: string;
    description: string;
    net_qty: number;
    safety_stock: number;
    on_hand: number;
    lead_time_days: number;
  }>;
}

@Injectable()
export class MrpService {
  private readonly logger = new Logger(MrpService.name);

  constructor(
    @InjectRepository(MrpItem)
    private readonly itemRepo: Repository<MrpItem>,
    @InjectRepository(MrpBom)
    private readonly bomRepo: Repository<MrpBom>,
    @InjectRepository(MrpDemand)
    private readonly demandRepo: Repository<MrpDemand>,
    @InjectRepository(MrpRun)
    private readonly runRepo: Repository<MrpRun>,
    @InjectRepository(MrpRequirement)
    private readonly requirementRepo: Repository<MrpRequirement>,
    @InjectRepository(MrpPlannedOrder)
    private readonly plannedOrderRepo: Repository<MrpPlannedOrder>,
    @InjectRepository(MrpEvent)
    private readonly eventRepo: Repository<MrpEvent>,
    @InjectRepository(Organization)
    private readonly orgRepo: Repository<Organization>,
    private readonly auditService: AuditService,
    private readonly notificationService: NotificationService,
    private readonly domainEventsService: DomainEventsService,
    private readonly procurementService: ProcurementService,
    private readonly dataSource: DataSource,
  ) {}

  // ==================================================================
  // EVENT LOG
  // ==================================================================

  private async recordEvent(
    organizationId: string,
    runId: string | null,
    action: string,
    actorId: string | null,
    detail?: string,
  ): Promise<void> {
    try {
      await this.eventRepo.save(
        this.eventRepo.create({
          organizationId,
          runId,
          action,
          actorId,
          detail: detail ?? null,
        }),
      );
    } catch (error) {
      this.logger.warn(`MRP event write failed: ${(error as Error)?.message}`);
    }
  }

  private async audit(
    organizationId: string,
    actorUserId: string,
    action: string,
    resourceType: string,
    resourceId: string,
    metadata?: Record<string, unknown>,
  ): Promise<void> {
    try {
      await this.auditService.log({
        organization_id: organizationId,
        actor_user_id: actorUserId,
        action,
        resource_type: resourceType,
        resource_id: resourceId,
        metadata,
      });
    } catch (error) {
      this.logger.warn(`MRP audit write failed: ${(error as Error)?.message}`);
    }
  }

  // ==================================================================
  // ITEM MASTER
  // ==================================================================

  async upsertItem(organizationId: string, userId: string, dto: UpsertItemDto): Promise<MrpItem> {
    const code = dto.item_code.trim().toUpperCase();
    const existing = await this.itemRepo.findOne({
      where: { organizationId, itemCode: code },
    });
    let item: MrpItem;
    if (existing) {
      existing.description = dto.description;
      existing.leadTimeDays = dto.lead_time_days ?? existing.leadTimeDays;
      existing.safetyStock = dto.safety_stock ?? existing.safetyStock;
      existing.onHandQty = dto.on_hand_qty ?? existing.onHandQty;
      existing.lotRule = (dto.lot_rule as any) ?? existing.lotRule;
      existing.fixedOrderQty = dto.fixed_order_qty ?? existing.fixedOrderQty;
      existing.eoqQty = dto.eoq_qty ?? existing.eoqQty;
      existing.moq = dto.moq ?? existing.moq;
      existing.unitCost = dto.unit_cost ?? existing.unitCost;
      existing.annualDemand = dto.annual_demand ?? existing.annualDemand;
      existing.orderingCost = dto.ordering_cost ?? existing.orderingCost;
      existing.holdingCostPerUnitYear = dto.holding_cost_per_unit_year ?? existing.holdingCostPerUnitYear;
      if (dto.active !== undefined) existing.active = dto.active;
      item = await this.itemRepo.save(existing);
    } else {
      item = await this.itemRepo.save(
        this.itemRepo.create({
          organizationId,
          itemCode: code,
          description: dto.description,
          leadTimeDays: dto.lead_time_days ?? 0,
          safetyStock: dto.safety_stock ?? 0,
          onHandQty: dto.on_hand_qty ?? 0,
          lotRule: (dto.lot_rule as any) ?? 'l4l',
          fixedOrderQty: dto.fixed_order_qty ?? 0,
          eoqQty: dto.eoq_qty ?? 0,
          moq: dto.moq ?? 0,
          unitCost: dto.unit_cost ?? 0,
          annualDemand: dto.annual_demand ?? 0,
          orderingCost: dto.ordering_cost ?? 0,
          holdingCostPerUnitYear: dto.holding_cost_per_unit_year ?? 0,
          active: dto.active ?? true,
        }),
      );
    }
    await this.audit(organizationId, userId, 'mrp.item_upserted', 'mrp_item', item.id, {
      item_code: item.itemCode,
    });
    return item;
  }

  async listItems(
    organizationId: string,
    filters: { search?: string; active?: boolean } = {},
  ): Promise<MrpItem[]> {
    const qb = this.itemRepo
      .createQueryBuilder('i')
      .where('i.organizationId = :organizationId', { organizationId });
    if (filters.active !== undefined) {
      qb.andWhere('i.active = :active', { active: filters.active });
    }
    if (filters.search) {
      qb.andWhere(
        '(UPPER(i.itemCode) LIKE :search OR LOWER(i.description) LIKE :searchLower)',
        { search: `%${filters.search.toUpperCase()}%`, searchLower: `%${filters.search.toLowerCase()}%` },
      );
    }
    return qb.orderBy('i.itemCode', 'ASC').getMany();
  }

  // ==================================================================
  // BILL OF MATERIALS
  // ==================================================================

  /**
   * Add a BOM line. The parent->component edge is checked against the
   * existing graph so a cycle can never be introduced.
   */
  async createBom(organizationId: string, userId: string, dto: CreateBomDto): Promise<MrpBom> {
    const parent = dto.parent_item_code.trim().toUpperCase();
    const component = dto.component_item_code.trim().toUpperCase();
    if (parent === component) {
      throw new BadRequestException('An item cannot be a component of itself');
    }

    const existingLines = await this.bomRepo.find({
      where: { organizationId, active: true },
    });
    const graph = new Map<string, string[]>();
    for (const line of existingLines) {
      const children = graph.get(line.parentItemCode) ?? [];
      children.push(line.componentItemCode);
      graph.set(line.parentItemCode, children);
    }
    if (this.reaches(graph, component, parent)) {
      throw new BadRequestException(
        `Adding ${parent} -> ${component} would create a circular bill of materials`,
      );
    }

    const revision = dto.revision ?? 'A';
    const duplicate = await this.bomRepo.findOne({
      where: { organizationId, parentItemCode: parent, componentItemCode: component, revision },
    });
    if (duplicate) {
      duplicate.qtyPer = dto.qty_per;
      duplicate.scrapPct = dto.scrap_pct ?? duplicate.scrapPct;
      if (dto.active !== undefined) duplicate.active = dto.active;
      const saved = await this.bomRepo.save(duplicate);
      await this.audit(organizationId, userId, 'mrp.bom_upserted', 'mrp_bom', saved.id);
      return saved;
    }

    const line = await this.bomRepo.save(
      this.bomRepo.create({
        organizationId,
        parentItemCode: parent,
        componentItemCode: component,
        qtyPer: dto.qty_per,
        scrapPct: dto.scrap_pct ?? 0,
        revision,
        active: dto.active ?? true,
      }),
    );
    await this.audit(organizationId, userId, 'mrp.bom_created', 'mrp_bom', line.id, {
      parent,
      component,
    });
    return line;
  }

  /** Depth-first search: does `from` reach `target`? */
  private reaches(graph: Map<string, string[]>, from: string, target: string): boolean {
    const stack = [from];
    const seen = new Set<string>();
    while (stack.length) {
      const node = stack.pop() as string;
      if (node === target) return true;
      if (seen.has(node)) continue;
      seen.add(node);
      for (const child of graph.get(node) ?? []) stack.push(child);
    }
    return false;
  }

  async listBom(organizationId: string, parentItemCode?: string): Promise<MrpBom[]> {
    return this.bomRepo.find({
      where: {
        organizationId,
        active: true,
        ...(parentItemCode
          ? { parentItemCode: parentItemCode.trim().toUpperCase() }
          : {}),
      },
      order: { parentItemCode: 'ASC', componentItemCode: 'ASC' },
    });
  }

  async deactivateBom(organizationId: string, userId: string, id: string): Promise<MrpBom> {
    const line = await this.bomRepo.findOne({ where: { id, organizationId } });
    if (!line) throw new NotFoundException('BOM line not found');
    line.active = false;
    const saved = await this.bomRepo.save(line);
    await this.audit(organizationId, userId, 'mrp.bom_deactivated', 'mrp_bom', id);
    return saved;
  }

  // ==================================================================
  // DEMANDS
  // ==================================================================

  async createDemand(
    organizationId: string,
    userId: string,
    dto: CreateDemandDto,
  ): Promise<MrpDemand> {
    const itemCode = dto.item_code.trim().toUpperCase();
    const item = await this.itemRepo.findOne({ where: { organizationId, itemCode } });
    if (!item) {
      throw new BadRequestException(
        `Item ${itemCode} is not in the planning item master; create it before raising demand`,
      );
    }
    if (dto.due_date < new Date().toISOString().slice(0, 10)) {
      throw new BadRequestException('Demand due date cannot be in the past');
    }
    const duplicate = await this.demandRepo.findOne({
      where: { organizationId, refNumber: dto.ref_number, itemCode, status: 'open' },
    });
    if (duplicate) {
      throw new ConflictException(
        `An open demand already exists for ${dto.ref_number} / ${itemCode}`,
      );
    }

    const demand = await this.demandRepo.save(
      this.demandRepo.create({
        organizationId,
        source: dto.source as any,
        refNumber: dto.ref_number,
        itemCode,
        qty: dto.qty,
        dueDate: dto.due_date,
        priority: dto.priority ?? 5,
        status: 'open',
      }),
    );
    await this.recordEvent(organizationId, null, 'demand_created', userId, `${itemCode} x${dto.qty} due ${dto.due_date}`);
    await this.audit(organizationId, userId, 'mrp.demand_created', 'mrp_demand', demand.id, {
      item_code: itemCode,
      qty: dto.qty,
    });
    return demand;
  }

  async listDemands(
    organizationId: string,
    filters: { status?: string; itemCode?: string } = {},
  ): Promise<MrpDemand[]> {
    return this.demandRepo.find({
      where: {
        organizationId,
        ...(filters.status ? { status: filters.status as any } : {}),
        ...(filters.itemCode
          ? { itemCode: filters.itemCode.trim().toUpperCase() }
          : {}),
      },
      order: { dueDate: 'ASC', priority: 'ASC' },
    });
  }

  async updateDemandStatus(
    organizationId: string,
    userId: string,
    id: string,
    dto: UpdateDemandStatusDto,
  ): Promise<MrpDemand> {
    const demand = await this.demandRepo.findOne({ where: { id, organizationId } });
    if (!demand) throw new NotFoundException('Demand not found');
    if (demand.status === 'consumed' && dto.status !== 'consumed') {
      throw new BadRequestException('A consumed demand cannot be reopened');
    }
    demand.status = dto.status as any;
    const saved = await this.demandRepo.save(demand);
    await this.recordEvent(organizationId, null, `demand_${dto.status}`, userId, demand.refNumber);
    await this.audit(organizationId, userId, 'mrp.demand_status_updated', 'mrp_demand', id, {
      status: dto.status,
    });
    return saved;
  }

  // ==================================================================
  // MRP RUN ENGINE
  // ==================================================================

  /**
   * Execute a planning run.
   *
   * The engine is deterministic: given the same item master, BOM and open
   * demands it always produces the same requirements, pegging and planned
   * orders. Every number it produces is explainable from those inputs.
   */
  async runMrp(
    organizationId: string,
    userId: string,
    dto: RunMrpDto = {},
  ): Promise<MrpRunSummary> {
    const horizonDays = Math.min(Math.max(dto.horizon_days ?? 90, 7), 730);
    const today = new Date().toISOString().slice(0, 10);
    const horizonEnd = new Date(Date.now() + horizonDays * 86400000)
      .toISOString()
      .slice(0, 10);

    const [items, bomLines, demands, openPlannedOrders] = await Promise.all([
      this.itemRepo.find({ where: { organizationId, active: true } }),
      this.bomRepo.find({ where: { organizationId, active: true } }),
      this.demandRepo.find({
        where: { organizationId, status: 'open' },
        order: { dueDate: 'ASC' },
      }),
      // Open planned orders from earlier runs are *scheduled receipts*. They
      // must offset the new gross requirement, otherwise every additional
      // run re-orders quantity that is already covered.
      this.plannedOrderRepo.find({ where: { organizationId, status: 'planned' } }),
    ]);

    const inHorizon = demands.filter((d) => {
      const due = String(d.dueDate).slice(0, 10);
      return due >= today && due <= horizonEnd;
    });

    if (!inHorizon.length) {
      throw new BadRequestException(
        `No open demands fall inside the ${horizonDays}-day planning horizon`,
      );
    }

    const itemByCode = new Map(items.map((i) => [i.itemCode, i]));

    const bomMap = new Map<string, BomLine[]>();
    for (const line of bomLines) {
      const list = bomMap.get(line.parentItemCode) ?? [];
      list.push({
        parent: line.parentItemCode,
        component: line.componentItemCode,
        qty_per: Number(line.qtyPer),
        scrap_pct: Number(line.scrapPct ?? 0),
      });
      bomMap.set(line.parentItemCode, list);
    }

    const demandLines: DemandLine[] = inHorizon.map((d) => ({
      item: d.itemCode,
      qty: Number(d.qty),
      due_date: String(d.dueDate).slice(0, 10),
      ref: `${d.refNumber}:${d.id}`,
    }));

    const explosion = explodeBom(bomMap, demandLines, MAX_BOM_DEPTH);

    // Scheduled receipts due inside the horizon, per item.
    const scheduledByItem = new Map<string, number>();
    for (const po of openPlannedOrders) {
      const due = String(po.dueDate).slice(0, 10);
      if (due < today || due > horizonEnd) continue;
      scheduledByItem.set(
        po.itemCode,
        round4((scheduledByItem.get(po.itemCode) ?? 0) + Number(po.qty ?? 0)),
      );
    }

    const cycleWarnings = explosion.cycles.map((c) => `BOM cycle: ${c}`);

    // The calculation is one transaction: a failure half-way through must not
    // leave orphan requirements behind, nor consume demands whose planned
    // orders were never written.
    let attempt = 0;
    for (;;) {
      try {
        const persisted = await this.dataSource.transaction(async (manager) => {
          const runRepo = manager.getRepository(MrpRun);
          const requirementRepo = manager.getRepository(MrpRequirement);
          const plannedOrderRepo = manager.getRepository(MrpPlannedOrder);
          const demandRepo = manager.getRepository(MrpDemand);

          const warnings: string[] = [...cycleWarnings];

          const runNumber = await this.nextRunNumber(organizationId, manager, attempt);
          const run = await runRepo.save(
            runRepo.create({
              organizationId,
              runNumber,
              horizonDays,
              status: 'calculated',
              requirementCount: 0,
              plannedOrderCount: 0,
              warningCount: 0,
              bomCycleCount: explosion.cycles.length,
              calculatedAt: new Date(),
            }),
          );

          const requirements: MrpRequirement[] = [];
          const plannedOrders: MrpPlannedOrder[] = [];

          for (const [itemCode, gross] of Object.entries(explosion.totals)) {
            const item = itemByCode.get(itemCode);
            const dueDate = explosion.dueDates[itemCode] ?? today;

            if (!item) {
              warnings.push(
                `${itemCode} has a gross requirement of ${gross} but no planning item master record`,
              );
            }

            const onHand = Number(item?.onHandQty ?? 0);
            const safetyStock = Number(item?.safetyStock ?? 0);
            const scheduled = scheduledByItem.get(itemCode) ?? 0;
            const netting = netRequirement(gross, onHand, scheduled, safetyStock);

            // Scheduled receipts are consumed first (they have a known due
            // date), then on-hand stock; safety stock is added back.
            const appliedScheduled = Math.min(netting.scheduled_receipts, netting.gross);
            const appliedOnHand = Math.min(
              netting.on_hand,
              Math.max(0, netting.gross - appliedScheduled),
            );

            const requirement = await requirementRepo.save(
              requirementRepo.create({
                organizationId,
                runId: run.id,
                itemCode,
                dueDate,
                grossQty: netting.gross,
                onHandApplied: appliedOnHand,
                scheduledReceipts: appliedScheduled,
                netQty: netting.net,
                plannedOrderQty: 0,
                peggedDemand: (explosion.pegs[itemCode] ?? []).join(', ') || null,
                warning: item
                  ? null
                  : 'No item master record — default planning parameters applied',
              }),
            );
            requirements.push(requirement);

            if (netting.net <= 0) {
              if (appliedScheduled > 0) {
                warnings.push(
                  `${itemCode} is fully covered by ${appliedScheduled} of existing scheduled receipt(s) — no new planned order raised`,
                );
              }
              continue;
            }

            const rule = (item?.lotRule ?? 'l4l') as any;
            const quantity = lotSize(
              rule,
              netting.net,
              Number(item?.fixedOrderQty ?? 0),
              Number(item?.eoqQty ?? 0),
              Number(item?.moq ?? 0),
            );
            if (quantity <= 0) continue;

            const leadTime = Number(item?.leadTimeDays ?? 0);
            const orderDate = offsetDate(dueDate, leadTime);
            const late = lateWarning(orderDate, today);
            if (late) warnings.push(`${itemCode}: ${late}`);

            const plannedOrder = await plannedOrderRepo.save(
              plannedOrderRepo.create({
                organizationId,
                runId: run.id,
                requirementId: requirement.id,
                itemCode,
                qty: quantity,
                orderDate,
                dueDate,
                lotRule: rule,
                status: 'planned',
              }),
            );
            plannedOrders.push(plannedOrder);

            requirement.plannedOrderQty = quantity;
            await requirementRepo.save(requirement);
          }

          run.requirementCount = requirements.length;
          run.plannedOrderCount = plannedOrders.length;
          run.warningCount = warnings.length;
          await runRepo.save(run);

          // Demands inside the horizon are consumed by this run.
          for (const demand of inHorizon) {
            demand.status = 'consumed';
            await demandRepo.save(demand);
          }

          return { run, requirements, plannedOrders, warnings };
        });

        const { run, requirements, plannedOrders, warnings } = persisted;

        await this.recordEvent(
          organizationId,
          run.id,
          'run_calculated',
          userId,
          `${requirements.length} requirements, ${plannedOrders.length} planned orders, ${warnings.length} warnings`,
        );
        await this.audit(
          organizationId,
          userId,
          'mrp.run_calculated',
          'mrp_run',
          run.id,
          {
            run_number: run.runNumber,
            requirements: requirements.length,
            planned_orders: plannedOrders.length,
          },
        );

        try {
          await this.domainEventsService.emit({
            organization_id: organizationId,
            event_type: 'mrp.run_completed',
            data: {
              run_id: run.id,
              run_number: run.runNumber,
              requirement_count: requirements.length,
              planned_order_count: plannedOrders.length,
              warning_count: warnings.length,
            },
          });
        } catch (error) {
          this.logger.warn(`MRP domain event failed: ${(error as Error)?.message}`);
        }

        if (warnings.length) {
          await this.notifyPlanningWarnings(organizationId, run, warnings);
        }

        return { run, requirements, planned_orders: plannedOrders, warnings };
      } catch (error) {
        // Two concurrent runs can derive the same run number. The unique
        // index is the source of truth; retry with the next free sequence.
        if (attempt < 3 && this.isUniqueViolation(error)) {
          attempt += 1;
          this.logger.warn(
            `MRP run number collision, retrying with offset ${attempt}`,
          );
          continue;
        }
        throw error;
      }
    }
  }

  private async notifyPlanningWarnings(
    organizationId: string,
    run: MrpRun,
    warnings: string[],
  ): Promise<void> {
    try {
      await this.notificationService.broadcast(organizationId, {
        type: 'mrp.warnings',
        title: `MRP run ${run.runNumber} raised ${warnings.length} warning(s)`,
        body: warnings.slice(0, 5).join(' | '),
        priority: 'normal',
        metadata: { run_id: run.id },
      });
    } catch (error) {
      this.logger.warn(`MRP warning notification failed: ${(error as Error)?.message}`);
    }
  }

  /**
   * Derive the next run number for an organization.
   *
   * The sequence is read from the highest existing run number rather than
   * from a row count: a count is wrong as soon as a run is deleted or the
   * year rolls over. `offset` lets the caller step past a number that a
   * concurrent transaction has just taken.
   */
  private async nextRunNumber(
    organizationId: string,
    manager?: EntityManager,
    offset = 0,
  ): Promise<string> {
    const repo = manager ? manager.getRepository(MrpRun) : this.runRepo;
    const year = new Date().getFullYear();
    const prefix = `MRP-${year}-`;
    const latest = await repo.findOne({
      where: { organizationId },
      order: { runNumber: 'DESC' },
    });
    let seq = 1;
    if (latest?.runNumber?.startsWith(prefix)) {
      const parsed = Number.parseInt(latest.runNumber.slice(prefix.length), 10);
      if (Number.isFinite(parsed) && parsed > 0) seq = parsed + 1;
    }
    return `${prefix}${String(seq + offset).padStart(4, '0')}`;
  }

  /** Detect a PostgreSQL unique-constraint violation across driver shapes. */
  private isUniqueViolation(error: unknown): boolean {
    const candidate = error as {
      code?: string;
      driverError?: { code?: string };
      message?: string;
    };
    if (candidate?.code === '23505') return true;
    if (candidate?.driverError?.code === '23505') return true;
    const message = candidate?.message ?? '';
    return /duplicate key|unique constraint|violates unique/i.test(message);
  }

  // ==================================================================
  // RUNS
  // ==================================================================

  async listRuns(organizationId: string, limit = 25): Promise<MrpRun[]> {
    return this.runRepo.find({
      where: { organizationId },
      order: { createdAt: 'DESC' },
      take: Math.min(Math.max(limit, 1), 200),
    });
  }

  async getRun(organizationId: string, id: string): Promise<MrpRunSummary> {
    const run = await this.runRepo.findOne({ where: { id, organizationId } });
    if (!run) throw new NotFoundException('MRP run not found');
    const [requirements, plannedOrders] = await Promise.all([
      this.requirementRepo.find({ where: { organizationId, runId: id }, order: { dueDate: 'ASC' } }),
      this.plannedOrderRepo.find({ where: { organizationId, runId: id }, order: { orderDate: 'ASC' } }),
    ]);
    const warnings = requirements
      .map((r) => r.warning)
      .filter((w): w is string => Boolean(w));
    return { run, requirements, planned_orders: plannedOrders, warnings };
  }

  async listPlannedOrders(
    organizationId: string,
    filters: { status?: string; runId?: string; limit?: number } = {},
  ): Promise<MrpPlannedOrder[]> {
    return this.plannedOrderRepo.find({
      where: {
        organizationId,
        ...(filters.status ? { status: filters.status as any } : {}),
        ...(filters.runId ? { runId: filters.runId } : {}),
      },
      order: { orderDate: 'ASC' },
      take: Math.min(Math.max(filters.limit ?? 100, 1), 500),
    });
  }

  // ==================================================================
  // PLANNED ORDER RELEASE -> PURCHASE ORDER
  // ==================================================================

  /**
   * Release one or more planned orders into real purchase orders.
   *
   * The purchase order is created through the procurement service so the
   * normal approval, supplier and budget controls apply — the planner does
   * not get a side door into procurement.
   */
  async releasePlannedOrders(
    organizationId: string,
    userId: string,
    plannedOrderIds: string[],
    options: { supplierId?: string; supplierName?: string; currency?: string; notes?: string } = {},
  ): Promise<{ released: MrpPlannedOrder[]; purchase_orders: any[] }> {
    if (!plannedOrderIds?.length) {
      throw new BadRequestException('At least one planned order must be selected');
    }
    const orders = await this.plannedOrderRepo.find({
      where: { organizationId, id: plannedOrderIds as any },
    });
    if (orders.length !== plannedOrderIds.length) {
      throw new NotFoundException('One or more planned orders were not found');
    }
    const notPlannable = orders.filter((o) => o.status !== 'planned');
    if (notPlannable.length) {
      throw new BadRequestException(
        `Only planned orders can be released (already handled: ${notPlannable
          .map((o) => o.itemCode)
          .join(', ')})`,
      );
    }

    const items = await this.itemRepo.find({
      where: { organizationId, itemCode: orders.map((o) => o.itemCode) as any },
    });
    const itemByCode = new Map(items.map((i) => [i.itemCode, i]));

    // The procurement replenishment payload is built as a loose object on
    // purpose: the PO service has used both `supplierId` and `supplier_id`
    // across releases, so both spellings are supplied and the PO service
    // picks whichever it reads.
    const replenishmentPayload: any = {
      supplierId: options.supplierId,
      supplier_id: options.supplierId,
      supplier_name: options.supplierName,
      currency: options.currency,
      delivery_date: orders
        .map((o) => String(o.dueDate).slice(0, 10))
        .sort()
        .pop(),
      notes:
        options.notes ||
        `MRP release: ${orders.length} planned order(s) from MRP run planning`,
      items: orders.map((o) => {
        const item = itemByCode.get(o.itemCode);
        return {
          component_name: item?.description ?? o.itemCode,
          sku: o.itemCode,
          quantity: Number(o.qty),
          unit_price: Number(item?.unitCost ?? 0),
        };
      }),
    };

    const po = await this.procurementService.createPoFromReplenishment(
      organizationId,
      replenishmentPayload,
      userId,
    );

    const released: MrpPlannedOrder[] = [];
    for (const order of orders) {
      order.status = 'released';
      order.releasedPoRef = (po as any)?.po_number ?? (po as any)?.id ?? null;
      order.releasedAt = new Date();
      released.push(await this.plannedOrderRepo.save(order));
      await this.recordEvent(
        organizationId,
        order.runId ?? null,
        'planned_order_released',
        userId,
        `${order.itemCode} x${order.qty} -> ${order.releasedPoRef}`,
      );
    }

    await this.audit(organizationId, userId, 'mrp.planned_orders_released', 'mrp_planned_order', released[0]?.id ?? 'bulk', {
      count: released.length,
      purchase_order: (po as any)?.po_number ?? (po as any)?.id,
    });

    try {
      await this.domainEventsService.emit({
        organization_id: organizationId,
        event_type: 'mrp.planned_orders_released',
        data: {
          purchase_order_id: (po as any)?.id,
          purchase_order_number: (po as any)?.po_number,
          planned_order_ids: released.map((r) => r.id),
        },
      });
    } catch (error) {
      this.logger.warn(`MRP release event failed: ${(error as Error)?.message}`);
    }

    return { released, purchase_orders: [po] };
  }

  async cancelPlannedOrder(
    organizationId: string,
    userId: string,
    id: string,
    reason: string,
  ): Promise<MrpPlannedOrder> {
    const order = await this.plannedOrderRepo.findOne({ where: { id, organizationId } });
    if (!order) throw new NotFoundException('Planned order not found');
    if (order.status === 'released') {
      throw new BadRequestException('A released planned order cannot be cancelled here');
    }
    order.status = 'cancelled';
    await this.plannedOrderRepo.save(order);
    await this.recordEvent(organizationId, order.runId ?? null, 'planned_order_cancelled', userId, reason);
    await this.audit(organizationId, userId, 'mrp.planned_order_cancelled', 'mrp_planned_order', id, { reason });
    return order;
  }

  // ==================================================================
  // ANALYTICS
  // ==================================================================

  async analytics(organizationId: string): Promise<MrpAnalytics> {
    const today = new Date().toISOString().slice(0, 10);
    const [items, bomLines, demands, runs, plannedOrders, requirements] = await Promise.all([
      this.itemRepo.find({ where: { organizationId } }),
      this.bomRepo.find({ where: { organizationId, active: true } }),
      this.demandRepo.find({ where: { organizationId } }),
      this.runRepo.find({ where: { organizationId } }),
      this.plannedOrderRepo.find({ where: { organizationId } }),
      this.requirementRepo.find({ where: { organizationId } }),
    ]);

    const itemByCode = new Map(items.map((i) => [i.itemCode, i]));

    const demandBySource: Record<string, number> = {};
    const demandByStatus: Record<string, number> = {};
    for (const d of demands) {
      demandBySource[d.source] = (demandBySource[d.source] ?? 0) + 1;
      demandByStatus[d.status] = (demandByStatus[d.status] ?? 0) + 1;
    }

    const lotRuleMix: Record<string, number> = {};
    let plannedValue = 0;
    let releasedValue = 0;
    for (const order of plannedOrders) {
      lotRuleMix[order.lotRule] = (lotRuleMix[order.lotRule] ?? 0) + 1;
      const cost = Number(itemByCode.get(order.itemCode)?.unitCost ?? 0) * Number(order.qty);
      if (order.status === 'released') releasedValue += cost;
      else if (order.status === 'planned') plannedValue += cost;
    }

    const upcomingDue = demands
      .filter((d) => d.status === 'open')
      .map((d) => ({
        item_code: d.itemCode,
        description: itemByCode.get(d.itemCode)?.description ?? '',
        due_date: String(d.dueDate).slice(0, 10),
        qty: Number(d.qty),
        days_remaining: daysUntil(String(d.dueDate).slice(0, 10), today),
        week: weekOf(String(d.dueDate).slice(0, 10)),
      }))
      .sort((a, b) => a.days_remaining - b.days_remaining)
      .slice(0, 12);

    const latestRunId = runs.length
      ? [...runs].sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())[0].id
      : null;
    const latestRequirements = latestRunId
      ? requirements.filter((r) => r.runId === latestRunId && Number(r.netQty) > 0)
      : [];

    const topShortages = latestRequirements
      .map((r) => {
        const item = itemByCode.get(r.itemCode);
        return {
          item_code: r.itemCode,
          description: item?.description ?? '',
          net_qty: Number(r.netQty),
          safety_stock: Number(item?.safetyStock ?? 0),
          on_hand: Number(item?.onHandQty ?? 0),
          lead_time_days: Number(item?.leadTimeDays ?? 0),
        };
      })
      .sort((a, b) => b.net_qty - a.net_qty)
      .slice(0, 10);

    return {
      totals: {
        runs: runs.length,
        items: items.length,
        bom_lines: bomLines.length,
        open_demands: demands.filter((d) => d.status === 'open').length,
        planned_orders: plannedOrders.filter((o) => o.status === 'planned').length,
        released_orders: plannedOrders.filter((o) => o.status === 'released').length,
        planned_value: round4(plannedValue),
        released_value: round4(releasedValue),
      },
      demand_by_source: demandBySource,
      demand_by_status: demandByStatus,
      lot_rule_mix: lotRuleMix,
      upcoming_due: upcomingDue,
      top_shortages: topShortages,
    };
  }

  async listEvents(organizationId: string, runId?: string, limit = 100): Promise<MrpEvent[]> {
    return this.eventRepo.find({
      where: { organizationId, ...(runId ? { runId } : {}) },
      order: { createdAt: 'DESC' },
      take: Math.min(Math.max(limit, 1), 500),
    });
  }
}
