import {
  BadRequestException,
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { EntityManager, Repository } from 'typeorm';

import {
  BomHeader,
  BomLine,
  KitDefinition,
  AssemblyOrder,
  ComponentConsumption,
  BomEvent,
} from '../entities';
import { AuditService } from '../../audit/audit.service';
import { WebhooksService } from '../../webhooks/webhooks.service';
import {
  assemblyYield,
  explodeBom,
  kitFeasibility,
  recommendedReplenishment,
  round4,
  whereUsed,
  BomDefinition,
} from '../bom-math.util';

const MAX_ROWS = 500;

/** Multi-level bill of materials, kit definitions and assembly execution. */
@Injectable()
export class BomService {
  private readonly logger = new Logger(BomService.name);

  constructor(
    @InjectRepository(BomHeader)
    private readonly boms: Repository<BomHeader>,
    @InjectRepository(BomLine)
    private readonly lines: Repository<BomLine>,
    @InjectRepository(KitDefinition)
    private readonly kits: Repository<KitDefinition>,
    @InjectRepository(AssemblyOrder)
    private readonly orders: Repository<AssemblyOrder>,
    @InjectRepository(ComponentConsumption)
    private readonly consumptions: Repository<ComponentConsumption>,
    @InjectRepository(BomEvent)
    private readonly events: Repository<BomEvent>,
    private readonly audit: AuditService,
    @Optional() private readonly webhooks?: WebhooksService,
  ) {}

  private async nextNumber(
    repo: Repository<any>,
    organizationId: string,
    field: string,
    prefix: string,
  ): Promise<string> {
    const stamp = new Date().toISOString().slice(0, 10).replace(/-/g, '');
    const count = await repo
      .createQueryBuilder('e')
      .where('e.organization_id = :organizationId', { organizationId })
      .andWhere(`e.${field} LIKE :pattern`, { pattern: `${prefix}-${stamp}-%` })
      .getCount();
    return `${prefix}-${stamp}-${String(count + 1).padStart(4, '0')}`;
  }

  private async log(
    actor: string,
    organizationId: string,
    action: string,
    resourceType: string,
    resourceId: string,
    metadata?: Record<string, unknown>,
  ): Promise<void> {
    try {
      await this.audit.log({
        organization_id: organizationId,
        actor_user_id: actor,
        action,
        resource_type: resourceType,
        resource_id: resourceId,
        metadata,
      });
    } catch (error) {
      this.logger.warn(`BOM audit ${action} failed: ${String(error)}`);
    }
  }

  private async emit(
    organizationId: string,
    topic: string,
    data: Record<string, unknown>,
  ): Promise<void> {
    try {
      await this.webhooks?.dispatchEvent(organizationId, topic, data);
    } catch (error) {
      this.logger.warn(`BOM event ${topic} could not be dispatched: ${String(error)}`);
    }
  }

  private async addEvent(
    organizationId: string,
    entityType: string,
    entityId: string,
    eventType: string,
    actorId: string,
    description: string,
    metadata?: Record<string, unknown>,
    manager?: EntityManager,
  ): Promise<void> {
    const repo = manager ? manager.getRepository(BomEvent) : this.events;
    await repo.save(
      repo.create({
        organizationId,
        entityType,
        entityId,
        eventType,
        actorId,
        description,
        metadata: metadata || null,
      }),
    );
  }

  private async definitions(organizationId: string, activeOnly = false): Promise<BomDefinition[]> {
    const qb = this.boms
      .createQueryBuilder('h')
      .where('h.organization_id = :organizationId', { organizationId });
    if (activeOnly) qb.andWhere('h.status = :status', { status: 'active' });
    const headers = await qb.getMany();
    if (!headers.length) return [];
    const allLines = await this.lines
      .createQueryBuilder('l')
      .where('l.organization_id = :organizationId', { organizationId })
      .getMany();
    const grouped = new Map<string, BomLine[]>();
    for (const line of allLines) {
      const list = grouped.get(line.bomId) || [];
      list.push(line);
      grouped.set(line.bomId, list);
    }
    return headers.map((header) => ({
      sku: header.productSku,
      name: header.productName,
      uom: header.uom,
      yield_pct: Number(header.yieldPct) || 100,
      lines: (grouped.get(header.id) || [])
        .sort((a, b) => a.lineNumber - b.lineNumber)
        .map((line) => ({
          component_sku: line.componentSku,
          component_name: line.componentName,
          quantity: Number(line.quantity) || 0,
          wastage_pct: Number(line.wastagePct) || 0,
          unit_cost: Number(line.unitCost) || 0,
          uom: line.uom,
        })),
    }));
  }

  // -------------------------------------------------------------------- BOMs

  async createBom(userId: string, organizationId: string, input: any) {
    if (!Array.isArray(input.lines) || input.lines.length === 0) {
      throw new BadRequestException('A BOM requires at least one component line');
    }
    for (const line of input.lines) {
      if (!line.component_sku || !(Number(line.quantity) > 0)) {
        throw new BadRequestException('Every line needs a component_sku and a positive quantity');
      }
    }
    const bomNumber = await this.nextNumber(this.boms, organizationId, 'bom_number', 'BOM');
    const saved = await this.boms.manager.transaction(async (manager) => {
      const headerRepo = manager.getRepository(BomHeader);
      const lineRepo = manager.getRepository(BomLine);
      const header = headerRepo.create({
        organizationId,
        bomNumber,
        productSku: input.product_sku,
        productName: input.product_name,
        version: input.version || '1.0',
        uom: input.uom || 'EA',
        yieldPct: Number(input.yield_pct) || 100,
        effectiveFrom: input.effective_from || null,
        effectiveTo: input.effective_to || null,
        notes: input.notes || null,
        status: 'draft',
      });
      const bom = await headerRepo.save(header);
      const lines = lineRepo.create(
        input.lines.map((line: any, index: number) => ({
          organizationId,
          bomId: bom.id,
          lineNumber: index + 1,
          componentSku: line.component_sku,
          componentName: line.component_name || line.component_sku,
          quantity: Number(line.quantity),
          uom: line.uom || bom.uom,
          wastagePct: Number(line.wastage_pct) || 0,
          isCritical: Boolean(line.is_critical),
          leadTimeDays: Number(line.lead_time_days) || 0,
          unitCost: Number(line.unit_cost) || 0,
        })),
      );
      await lineRepo.save(lines);
      await this.addEvent(organizationId, 'bom', bom.id, 'bom.created', userId, 'BOM created', {
        line_count: lines.length,
      }, manager);
      return bom;
    });
    await this.log(userId, organizationId, 'bom.created', 'bom_header', saved.id, { bom_number: bomNumber });
    return this.getBom(organizationId, saved.id);
  }

  async listBoms(
    organizationId: string,
    filters: { status?: string; sku?: string; page?: number; limit?: number },
  ) {
    const page = Math.max(1, filters.page || 1);
    const limit = Math.min(MAX_ROWS, Math.max(1, filters.limit || 20));
    const qb = this.boms
      .createQueryBuilder('h')
      .where('h.organization_id = :organizationId', { organizationId });
    if (filters.status && filters.status !== 'all') qb.andWhere('h.status = :status', { status: filters.status });
    if (filters.sku) qb.andWhere('h.product_sku = :sku', { sku: filters.sku });
    const [items, total] = await qb
      .orderBy('h.bom_number', 'DESC')
      .skip((page - 1) * limit)
      .take(limit)
      .getManyAndCount();
    return { items, total, page, limit };
  }

  async getBom(organizationId: string, id: string) {
    const bom = await this.boms.findOne({ where: { id, organizationId } });
    if (!bom) throw new NotFoundException('BOM not found');
    const lines = await this.lines.find({
      where: { organizationId, bomId: id },
      order: { lineNumber: 'ASC' },
    });
    return { ...bom, lines };
  }

  async setBomStatus(userId: string, organizationId: string, id: string, status: string) {
    const bom = await this.boms.findOne({ where: { id, organizationId } });
    if (!bom) throw new NotFoundException('BOM not found');
    if (bom.status === status) return bom;
    if (status === 'active') {
      const lineCount = await this.lines.count({ where: { organizationId, bomId: id } });
      if (lineCount === 0) throw new BadRequestException('An empty BOM cannot be activated');
      const explosion = explodeBom(bom.productSku, 1, await this.definitions(organizationId, true));
      if (explosion.cycles.length) {
        throw new BadRequestException(`Circular BOM reference detected: ${explosion.cycles[0]}`);
      }
    }
    if (bom.status === 'obsolete') {
      throw new BadRequestException('An obsolete BOM cannot be reactivated');
    }
    bom.status = status as any;
    const saved = await this.boms.save(bom);
    await this.addEvent(organizationId, 'bom', id, 'bom.status_changed', userId, 'BOM status changed', { status });
    await this.log(userId, organizationId, 'bom.status_changed', 'bom_header', id, { status });
    await this.emit(organizationId, 'bom.status_changed', { bom_id: id, status });
    return saved;
  }

  async addBomLine(userId: string, organizationId: string, id: string, input: any) {
    const bom = await this.boms.findOne({ where: { id, organizationId } });
    if (!bom) throw new NotFoundException('BOM not found');
    if (bom.status !== 'draft') throw new BadRequestException('Only draft BOMs accept new lines');
    if (!input.component_sku || !(Number(input.quantity) > 0)) {
      throw new BadRequestException('component_sku and a positive quantity are required');
    }
    const existing = await this.lines.count({ where: { organizationId, bomId: id } });
    const line = this.lines.create({
      organizationId,
      bomId: id,
      lineNumber: existing + 1,
      componentSku: input.component_sku,
      componentName: input.component_name || input.component_sku,
      quantity: Number(input.quantity),
      uom: input.uom || bom.uom,
      wastagePct: Number(input.wastage_pct) || 0,
      isCritical: Boolean(input.is_critical),
      leadTimeDays: Number(input.lead_time_days) || 0,
      unitCost: Number(input.unit_cost) || 0,
    });
    const saved = await this.lines.save(line);
    await this.addEvent(organizationId, 'bom', id, 'bom.line_added', userId, 'BOM line added', {
      component_sku: saved.componentSku,
    });
    return saved;
  }

  async getExplosion(organizationId: string, bomId: string, quantity: number) {
    const bom = await this.boms.findOne({ where: { id: bomId, organizationId } });
    if (!bom) throw new NotFoundException('BOM not found');
    const explosion = explodeBom(
      bom.productSku,
      quantity,
      await this.definitions(organizationId, true),
    );
    return { bom_id: bomId, product_sku: bom.productSku, quantity, ...explosion };
  }

  async getWhereUsed(organizationId: string, sku: string) {
    const usages = whereUsed(sku, await this.definitions(organizationId));
    const parents = await Promise.all(
      usages.map(async (usage) => {
        const bom = await this.boms.findOne({
          where: { organizationId, productSku: usage.parent_sku },
        });
        return { ...usage, bom_id: bom?.id || null, status: bom?.status || null };
      }),
    );
    return { component_sku: sku, parents };
  }

  // -------------------------------------------------------------------- Kits

  async createKit(userId: string, organizationId: string, input: any) {
    const duplicate = await this.kits.findOne({
      where: { organizationId, kitCode: input.kit_code },
    });
    if (duplicate) throw new ConflictException('Kit code already exists');
    if (input.bom_id) {
      const bom = await this.boms.findOne({ where: { id: input.bom_id, organizationId } });
      if (!bom) throw new NotFoundException('BOM not found');
    }
    const kit = this.kits.create({
      organizationId,
      kitCode: input.kit_code,
      kitName: input.kit_name,
      packSize: Number(input.pack_size) || 1,
      bomId: input.bom_id || null,
      notes: input.notes || null,
      status: 'draft',
    });
    const saved = await this.kits.save(kit);
    await this.addEvent(organizationId, 'kit', saved.id, 'kit.created', userId, 'Kit defined', {
      kit_code: saved.kitCode,
    });
    await this.log(userId, organizationId, 'bom.kit.created', 'bom_kit', saved.id);
    return saved;
  }

  async listKits(organizationId: string, filters: { status?: string; page?: number; limit?: number }) {
    const page = Math.max(1, filters.page || 1);
    const limit = Math.min(MAX_ROWS, Math.max(1, filters.limit || 20));
    const qb = this.kits
      .createQueryBuilder('k')
      .where('k.organization_id = :organizationId', { organizationId });
    if (filters.status && filters.status !== 'all') qb.andWhere('k.status = :status', { status: filters.status });
    const [items, total] = await qb
      .orderBy('k.kit_code', 'ASC')
      .skip((page - 1) * limit)
      .take(limit)
      .getManyAndCount();
    return { items, total, page, limit };
  }

  async setKitStatus(userId: string, organizationId: string, id: string, status: string) {
    const kit = await this.kits.findOne({ where: { id, organizationId } });
    if (!kit) throw new NotFoundException('Kit not found');
    if (status === 'active' && !kit.bomId) {
      throw new BadRequestException('A kit must reference a BOM before activation');
    }
    kit.status = status as any;
    const saved = await this.kits.save(kit);
    await this.addEvent(organizationId, 'kit', id, 'kit.status_changed', userId, 'Kit status changed', { status });
    await this.log(userId, organizationId, 'bom.kit.status_changed', 'bom_kit', id, { status });
    return saved;
  }

  // ---------------------------------------------------------- Assembly orders

  async createAssemblyOrder(userId: string, organizationId: string, input: any) {
    const bom = await this.boms.findOne({ where: { id: input.bom_id, organizationId } });
    if (!bom) throw new NotFoundException('BOM not found');
    if (bom.status !== 'active') throw new BadRequestException('Only active BOMs can be assembled');
    if (input.kit_id) {
      const kit = await this.kits.findOne({ where: { id: input.kit_id, organizationId } });
      if (!kit) throw new NotFoundException('Kit not found');
    }
    const quantity = Number(input.quantity_to_build) || 0;
    if (quantity <= 0) throw new BadRequestException('quantity_to_build must be positive');
    const explosion = explodeBom(bom.productSku, quantity, await this.definitions(organizationId, true));
    if (explosion.cycles.length || explosion.truncated) {
      throw new BadRequestException('The BOM cannot be exploded safely');
    }
    const requirements = explosion.lines.map((line) => ({ sku: line.sku, required: line.quantity }));
    const feasibility = kitFeasibility(
      requirements,
      input.stock || {},
      input.reserved || {},
    );

    const result = await this.orders.manager.transaction(async (manager) => {
      const orderRepo = manager.getRepository(AssemblyOrder);
      const consumptionRepo = manager.getRepository(ComponentConsumption);
      const order = orderRepo.create({
        organizationId,
        orderNumber: await this.nextNumber(orderRepo as unknown as Repository<any>, organizationId, 'order_number', 'ASM'),
        bomId: bom.id,
        kitId: input.kit_id || null,
        quantityToBuild: quantity,
        unit: input.unit || bom.uom,
        status: 'draft',
        warehouseCode: input.warehouse_code || null,
        scheduledDate: input.scheduled_date || null,
        notes: input.notes || null,
      });
      const savedOrder = await orderRepo.save(order);
      let consumptionRecords: ComponentConsumption[] = [];
      if (feasibility.lines.length) {
        consumptionRecords = consumptionRepo.create(
          feasibility.lines.map((line) => ({
            organizationId,
            assemblyOrderId: savedOrder.id,
            bomLineId: null,
            componentSku: line.sku,
            requiredQuantity: line.required,
            consumedQuantity: 0,
            shortfallQuantity: line.shortfall,
            unitCost: 0,
            status: line.shortfall > 0 ? 'short' : 'planned',
          })),
        );
        await consumptionRepo.save(consumptionRecords);
      }
      await this.addEvent(organizationId, 'assembly_order', savedOrder.id, 'assembly_order.created', userId,
        'Assembly order created', { requirement_count: feasibility.lines.length, missing_count: feasibility.missing_count }, manager);
      return { order: savedOrder, consumptions: consumptionRecords, feasibility };
    });
    await this.log(userId, organizationId, 'bom.assembly_order.created', 'bom_assembly_order', result.order.id, {
      order_number: result.order.orderNumber,
    });
    return result;
  }

  async listOrders(
    organizationId: string,
    filters: { status?: string; bomId?: string; page?: number; limit?: number },
  ) {
    const page = Math.max(1, filters.page || 1);
    const limit = Math.min(MAX_ROWS, Math.max(1, filters.limit || 20));
    const qb = this.orders
      .createQueryBuilder('o')
      .where('o.organization_id = :organizationId', { organizationId });
    if (filters.status && filters.status !== 'all') qb.andWhere('o.status = :status', { status: filters.status });
    if (filters.bomId) qb.andWhere('o.bom_id = :bomId', { bomId: filters.bomId });
    const [items, total] = await qb
      .orderBy('o.created_at', 'DESC')
      .skip((page - 1) * limit)
      .take(limit)
      .getManyAndCount();
    return { items, total, page, limit };
  }

  async getOrder(organizationId: string, id: string) {
    const order = await this.orders.findOne({ where: { id, organizationId } });
    if (!order) throw new NotFoundException('Assembly order not found');
    const consumptions = await this.consumptions.find({
      where: { organizationId, assemblyOrderId: id },
      order: { componentSku: 'ASC' },
    });
    return { ...order, consumptions };
  }

  async releaseOrder(userId: string, organizationId: string, id: string) {
    const order = await this.orders.findOne({ where: { id, organizationId } });
    if (!order) throw new NotFoundException('Assembly order not found');
    if (order.status !== 'draft') throw new BadRequestException('Only draft orders can be released');
    const shorts = await this.consumptions.count({
      where: { organizationId, assemblyOrderId: id, status: 'short' },
    });
    if (shorts > 0) {
      throw new BadRequestException(`${shorts} components are short; replenish before release`);
    }
    order.status = 'released';
    const saved = await this.orders.save(order);
    await this.addEvent(organizationId, 'assembly_order', id, 'assembly_order.released', userId, 'Assembly order released');
    await this.log(userId, organizationId, 'bom.assembly_order.released', 'bom_assembly_order', id);
    await this.emit(organizationId, 'bom.assembly_order.released', { assembly_order_id: id });
    return saved;
  }

  async startOrder(userId: string, organizationId: string, id: string) {
    const order = await this.orders.findOne({ where: { id, organizationId } });
    if (!order) throw new NotFoundException('Assembly order not found');
    if (order.status !== 'released') throw new BadRequestException('Only released orders can start');
    order.status = 'in_progress';
    order.startedAt = new Date();
    const saved = await this.orders.save(order);
    await this.addEvent(organizationId, 'assembly_order', id, 'assembly_order.started', userId, 'Assembly started');
    await this.log(userId, organizationId, 'bom.assembly_order.started', 'bom_assembly_order', id);
    return saved;
  }

  async issueComponents(userId: string, organizationId: string, id: string, lines: any[]) {
    const order = await this.orders.findOne({ where: { id, organizationId } });
    if (!order) throw new NotFoundException('Assembly order not found');
    if (order.status !== 'in_progress') {
      throw new BadRequestException('Components can only be issued to an in-progress order');
    }
    if (!Array.isArray(lines) || !lines.length) {
      throw new BadRequestException('At least one consumption line is required');
    }
    const result = await this.consumptions.manager.transaction(async (manager) => {
      const repo = manager.getRepository(ComponentConsumption);
      const updated: ComponentConsumption[] = [];
      for (const line of lines) {
        const consumption = await repo.findOne({
          where: { id: line.consumption_id, organizationId, assemblyOrderId: id },
        });
        if (!consumption) throw new NotFoundException('Consumption line not found');
        const issued = round4(Math.max(0, Number(line.consumed_quantity) || 0));
        consumption.consumedQuantity = round4(Number(consumption.consumedQuantity) + issued);
        consumption.shortfallQuantity = round4(
          Math.max(0, Number(consumption.requiredQuantity) - consumption.consumedQuantity),
        );
        consumption.status = consumption.shortfallQuantity > 0 ? 'short' : 'issued';
        updated.push(await repo.save(consumption));
      }
      await this.addEvent(organizationId, 'assembly_order', id, 'components.issued', userId,
        'Components issued to assembly', { line_count: updated.length }, manager);
      return updated;
    });
    await this.log(userId, organizationId, 'bom.components.issued', 'bom_assembly_order', id, {
      line_count: result.length,
    });
    return result;
  }

  async completeOrder(userId: string, organizationId: string, id: string, input: any) {
    const order = await this.orders.findOne({ where: { id, organizationId } });
    if (!order) throw new NotFoundException('Assembly order not found');
    if (order.status !== 'in_progress') {
      throw new BadRequestException('Only an in-progress order can be completed');
    }
    const outstanding = await this.consumptions.count({
      where: { organizationId, assemblyOrderId: id, status: 'short' },
    });
    if (outstanding > 0) {
      throw new BadRequestException(`${outstanding} components remain short; issue them first`);
    }
    const bom = await this.boms.findOne({ where: { id: order.bomId, organizationId } });
    const yieldResult = assemblyYield({
      produced: Number(input.produced_quantity) || 0,
      scrapped: Number(input.scrapped_quantity) || 0,
      planned: Number(order.quantityToBuild) || 0,
      expected_yield_pct: Number(bom?.yieldPct) || 95,
    });
    order.producedQuantity = Number(input.produced_quantity) || 0;
    order.scrappedQuantity = Number(input.scrapped_quantity) || 0;
    order.yieldPct = yieldResult.actual_yield_pct;
    order.status = 'completed';
    order.completedAt = new Date();
    if (input.notes) order.notes = input.notes;
    const saved = await this.orders.save(order);
    await this.addEvent(organizationId, 'assembly_order', id, 'assembly_order.completed', userId,
      'Assembly completed', { yield_pct: saved.yieldPct, grade: yieldResult.grade });
    await this.log(userId, organizationId, 'bom.assembly_order.completed', 'bom_assembly_order', id, {
      yield_pct: saved.yieldPct,
    });
    await this.emit(organizationId, 'bom.assembly_order.completed', {
      assembly_order_id: id,
      yield_pct: saved.yieldPct,
    });
    return { order: saved, yield: yieldResult };
  }

  async setOrderStatus(userId: string, organizationId: string, id: string, status: string) {
    const order = await this.orders.findOne({ where: { id, organizationId } });
    if (!order) throw new NotFoundException('Assembly order not found');
    if (['completed', 'scrapped', 'cancelled'].includes(order.status)) {
      throw new BadRequestException('Terminal assembly orders are immutable');
    }
    if (!['scrapped', 'cancelled'].includes(status)) {
      throw new BadRequestException('Only scrapped or cancelled is accepted here');
    }
    order.status = status as any;
    const saved = await this.orders.save(order);
    await this.addEvent(organizationId, 'assembly_order', id, 'assembly_order.closed', userId,
      'Assembly order closed', { status });
    await this.log(userId, organizationId, 'bom.assembly_order.closed', 'bom_assembly_order', id, { status });
    return saved;
  }

  async suggestReplenishment(
    organizationId: string,
    id: string,
    input: { stock?: Record<string, number>; daily_usage?: Record<string, number>; lead_time_days?: number; safety_days?: number },
  ) {
    const order = await this.orders.findOne({ where: { id, organizationId } });
    if (!order) throw new NotFoundException('Assembly order not found');
    const consumptions = await this.consumptions.find({
      where: { organizationId, assemblyOrderId: id },
    });
    const requirements = consumptions.map((consumption) => ({
      sku: consumption.componentSku,
      required: Math.max(
        0,
        Number(consumption.requiredQuantity) - Number(consumption.consumedQuantity),
      ),
    }));
    const suggestions = recommendedReplenishment({
      requirements,
      stock: input.stock || {},
      daily_usage: input.daily_usage || {},
      lead_time_days: Number(input.lead_time_days) || 0,
      safety_days: Number(input.safety_days) || 0,
    });
    return { assembly_order_id: id, suggestions };
  }

  async getDashboardStats(organizationId: string) {
    const [activeBoms, draftBoms, released, inProgress, shortComponents] = await Promise.all([
      this.boms.count({ where: { organizationId, status: 'active' } }),
      this.boms.count({ where: { organizationId, status: 'draft' } }),
      this.orders.count({ where: { organizationId, status: 'released' } }),
      this.orders.count({ where: { organizationId, status: 'in_progress' } }),
      this.consumptions.count({ where: { organizationId, status: 'short' } }),
    ]);
    const completed = await this.orders
      .createQueryBuilder('o')
      .where('o.organization_id = :organizationId', { organizationId })
      .andWhere('o.status = :status', { status: 'completed' })
      .select('COALESCE(AVG(o.yield_pct), 0)', 'average')
      .getRawOne<{ average: string }>();
    return {
      active_boms: activeBoms,
      draft_boms: draftBoms,
      released_orders: released,
      in_progress_orders: inProgress,
      short_components: shortComponents,
      average_yield_pct: round4(Number(completed?.average || 0)),
    };
  }
}
