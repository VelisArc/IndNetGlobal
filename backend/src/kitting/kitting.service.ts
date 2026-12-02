import {
  BadRequestException,
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, Repository } from 'typeorm';
import { AuditService } from '../audit/audit.service';
import {
  pickDefined,
  requireEnum,
  requireFields,
  requireNumber,
  requireString,
  requireUuid,
} from '../utils/validation.util';
import { WebhooksService } from '../webhooks/webhooks.service';
import {
  AssemblyLine,
  AssemblyOrder,
  ASSEMBLY_STATUSES,
  AssemblyStatus,
  Kit,
  KIT_EVENT_TYPES,
  KitComponent,
  KitEvent,
  KitEventType,
  KIT_PRICING_MODES,
  KitPricingMode,
  KIT_STATUSES,
  KitStatus,
} from './entities';
import { explodeKit, kitPricing, round2 } from './kitting-math.util';

const MAX_ROWS = 500;

export interface KittingActor {
  id: string;
  organization_id: string;
}

type LooseBody = Record<string, any>;

/**
 * Kitting and bundle engine: governed bills of material, wastage-aware
 * feasibility, deterministic bundle pricing and tracked assembly orders.
 */
@Injectable()
export class KittingService {
  private readonly logger = new Logger(KittingService.name);

  constructor(
    @InjectRepository(Kit)
    private readonly kits: Repository<Kit>,
    @InjectRepository(KitComponent)
    private readonly components: Repository<KitComponent>,
    @InjectRepository(AssemblyOrder)
    private readonly assemblies: Repository<AssemblyOrder>,
    @InjectRepository(AssemblyLine)
    private readonly lines: Repository<AssemblyLine>,
    @InjectRepository(KitEvent)
    private readonly events: Repository<KitEvent>,
    private readonly audit: AuditService,
    private readonly dataSource: DataSource,
    @Optional() private readonly webhooks?: WebhooksService,
  ) {}

  private today(): string {
    return new Date().toISOString().slice(0, 10);
  }

  private async nextNumber(
    repo: Repository<any>,
    organizationId: string,
    field: string,
    prefix: string,
  ): Promise<string> {
    const stamp = this.today().replace(/-/g, '');
    const count = await repo
      .createQueryBuilder('e')
      .where('e.organization_id = :organizationId', { organizationId })
      .andWhere(`e.${field} LIKE :pattern`, { pattern: `${prefix}-${stamp}-%` })
      .getCount();
    return `${prefix}-${stamp}-${String(count + 1).padStart(4, '0')}`;
  }

  private async emit(org: string, topic: string, data: Record<string, unknown>) {
    try {
      await this.webhooks?.dispatchEvent(org, topic, data);
    } catch (error) {
      this.logger.warn(`Kitting event ${topic} could not be dispatched: ${String(error)}`);
    }
  }

  private async log(
    actor: KittingActor,
    action: string,
    resourceType: string,
    resourceId: string,
    metadata?: Record<string, unknown>,
  ) {
    try {
      await this.audit.log({
        organization_id: actor.organization_id,
        actor_user_id: actor.id,
        action,
        resource_type: resourceType,
        resource_id: resourceId,
        metadata,
      });
    } catch (error) {
      this.logger.warn(`Kitting audit ${action} failed: ${String(error)}`);
    }
  }

  private async event(
    org: string,
    kitId: string,
    type: KitEventType,
    summary: string,
    detail = '',
    actorId: string | null = null,
  ) {
    if (!KIT_EVENT_TYPES.includes(type)) throw new BadRequestException('Invalid event type');
    await this.events.save(
      this.events.create({
        organization_id: org,
        kit_id: kitId,
        event_type: type,
        summary,
        detail,
        actor_id: actorId,
      }),
    );
  }

  private async kitOrFail(org: string, id: string): Promise<Kit> {
    requireUuid(id, 'kit_id');
    const kit = await this.kits.findOne({ where: { id, organization_id: org } });
    if (!kit) throw new NotFoundException('Kit not found');
    return kit;
  }

  private async assemblyOrFail(org: string, id: string): Promise<AssemblyOrder> {
    requireUuid(id, 'assembly_id');
    const order = await this.assemblies.findOne({
      where: { id, organization_id: org },
    });
    if (!order) throw new NotFoundException('Assembly order not found');
    return order;
  }

  // --------------------------------------------------------------- summary

  async summary(org: string) {
    const [kitRows, assemblyRows, componentCount, eventCount] = await Promise.all([
      this.kits
        .createQueryBuilder('k')
        .select('k.status', 'status')
        .addSelect('COUNT(*)', 'count')
        .where('k.organization_id = :org', { org })
        .groupBy('k.status')
        .getRawMany<{ status: KitStatus; count: string }>(),
      this.assemblies
        .createQueryBuilder('a')
        .select('a.status', 'status')
        .addSelect('COUNT(*)', 'count')
        .addSelect('COALESCE(SUM(a.total_cost), 0)', 'value')
        .where('a.organization_id = :org', { org })
        .groupBy('a.status')
        .getRawMany<{ status: AssemblyStatus; count: string; value: string }>(),
      this.components.count({ where: { organization_id: org } }),
      this.events.count({ where: { organization_id: org } }),
    ]);
    const kitCounts: Record<string, number> = {};
    for (const status of KIT_STATUSES) kitCounts[status] = 0;
    for (const row of kitRows) kitCounts[row.status] = Number(row.count) || 0;
    const assemblyCounts: Record<string, number> = {};
    for (const status of ASSEMBLY_STATUSES) assemblyCounts[status] = 0;
    for (const row of assemblyRows) assemblyCounts[row.status] = Number(row.count) || 0;
    return {
      kit_counts: kitCounts,
      assembly_counts: assemblyCounts,
      component_count: componentCount,
      event_count: eventCount,
      assembled_value: round2(
        assemblyRows
          .filter((row) => row.status === 'completed')
          .reduce((sum, row) => sum + Number(row.value || 0), 0),
      ),
    };
  }

  // ------------------------------------------------------------------ kits

  listKits(org: string, status?: KitStatus) {
    return this.kits.find({
      where: status ? { organization_id: org, status } : { organization_id: org },
      order: { created_at: 'DESC' },
      take: MAX_ROWS,
    });
  }

  getKit(org: string, id: string) {
    return this.kitOrFail(org, id);
  }

  async createKit(actor: KittingActor, body: LooseBody) {
    requireFields(body, ['code', 'name']);
    const code = requireString(body.code, 'code', { required: true, max: 40 })!;
    const duplicate = await this.kits.findOne({
      where: { organization_id: actor.organization_id, code },
    });
    if (duplicate) throw new ConflictException('Kit code already exists');
    const mode = body.pricing_mode
      ? requireEnum(body.pricing_mode, 'pricing_mode', KIT_PRICING_MODES)
      : ('sum_components' as KitPricingMode);
    const kit = await this.dataSource.transaction(async (manager) => {
      const created = await manager.save(
        manager.create(Kit, {
          organization_id: actor.organization_id,
          code,
          name: requireString(body.name, 'name', { required: true, max: 200 })!,
          description: requireString(body.description, 'description', { max: 4000 }) ?? '',
          status: 'draft' as KitStatus,
          pricing_mode: mode,
          fixed_price: requireNumber(body.fixed_price, 'fixed_price', { min: 0 }) ?? 0,
          discount_pct: requireNumber(body.discount_pct, 'discount_pct', {
            min: 0,
            max: 100,
          }) ?? 0,
          currency: (requireString(body.currency, 'currency', { max: 3 }) ?? 'INR').toUpperCase(),
          uom: requireString(body.uom, 'uom', { max: 120 }) ?? 'EA',
          created_by: actor.id,
        }),
      );
      await manager.save(
        manager.create(KitEvent, {
          organization_id: actor.organization_id,
          kit_id: created.id,
          event_type: 'created',
          summary: `Kit ${code} created`,
          actor_id: actor.id,
        }),
      );
      return created;
    });
    await this.log(actor, 'kitting.kit.create', 'kit', kit.id, { code });
    await this.emit(actor.organization_id, 'kitting.kit.created', { id: kit.id });
    return kit;
  }

  async updateKit(actor: KittingActor, id: string, body: LooseBody) {
    const kit = await this.kitOrFail(actor.organization_id, id);
    const whitelist = [
      'name',
      'description',
      'pricing_mode',
      'fixed_price',
      'discount_pct',
      'currency',
      'uom',
    ] as const;
    const patch = pickDefined<Kit>(body, whitelist);
    if (patch.pricing_mode) {
      patch.pricing_mode = requireEnum(patch.pricing_mode, 'pricing_mode', KIT_PRICING_MODES);
    }
    for (const key of ['fixed_price', 'discount_pct'] as const) {
      if ((patch as any)[key] !== undefined) {
        (patch as any)[key] = requireNumber((patch as any)[key], key, {
          min: 0,
          max: key === 'discount_pct' ? 100 : undefined,
        });
      }
    }
    const pricingChanged =
      patch.pricing_mode !== undefined ||
      patch.fixed_price !== undefined ||
      patch.discount_pct !== undefined;
    Object.assign(kit, patch);
    await this.kits.save(kit);
    if (pricingChanged) {
      await this.event(
        actor.organization_id,
        kit.id,
        'pricing_updated',
        'Kit pricing updated',
        `${kit.pricing_mode} / fixed ${kit.fixed_price} / discount ${kit.discount_pct}%`,
        actor.id,
      );
    }
    await this.log(actor, 'kitting.kit.update', 'kit', kit.id);
    return kit;
  }

  async setKitStatus(actor: KittingActor, id: string, status: KitStatus) {
    const kit = await this.kitOrFail(actor.organization_id, id);
    const next = requireEnum(status, 'status', KIT_STATUSES);
    if (next === 'active') {
      const count = await this.components.count({
        where: { organization_id: actor.organization_id, kit_id: id },
      });
      if (count === 0) {
        throw new BadRequestException('Add at least one component before activating a kit');
      }
    }
    if (kit.status === next) return kit;
    kit.status = next;
    await this.kits.save(kit);
    await this.event(
      actor.organization_id,
      kit.id,
      next === 'active' ? 'activated' : 'created',
      `Kit ${next}`,
      '',
      actor.id,
    );
    await this.log(actor, 'kitting.kit.status', 'kit', kit.id, { status: next });
    await this.emit(actor.organization_id, 'kitting.kit.status', {
      id: kit.id,
      status: next,
    });
    return kit;
  }

  // ------------------------------------------------------------ components

  listComponents(org: string, kitId: string) {
    return this.components.find({
      where: { organization_id: org, kit_id: kitId },
      order: { created_at: 'ASC' },
      take: MAX_ROWS,
    });
  }

  async addComponent(actor: KittingActor, kitId: string, body: LooseBody) {
    const kit = await this.kitOrFail(actor.organization_id, kitId);
    requireFields(body, ['component_sku', 'quantity']);
    const sku = requireString(body.component_sku, 'component_sku', {
      required: true,
      max: 120,
    })!;
    const duplicate = await this.components.findOne({
      where: {
        organization_id: actor.organization_id,
        kit_id: kitId,
        component_sku: sku,
      },
    });
    if (duplicate) throw new ConflictException('Component SKU already exists in this kit');
    const component = await this.components.save(
      this.components.create({
        organization_id: actor.organization_id,
        kit_id: kitId,
        component_sku: sku,
        component_name:
          requireString(body.component_name, 'component_name', { max: 240 }) ?? '',
        quantity: requireNumber(body.quantity, 'quantity', { required: true, min: 0.0001 })!,
        wastage_pct:
          requireNumber(body.wastage_pct, 'wastage_pct', { min: 0, max: 100 }) ?? 0,
        optional: Boolean(body.optional),
        unit_cost: requireNumber(body.unit_cost, 'unit_cost', { min: 0 }) ?? 0,
      }),
    );
    await this.event(
      actor.organization_id,
      kit.id,
      'component_added',
      `Component ${sku} added`,
      '',
      actor.id,
    );
    await this.log(actor, 'kitting.component.create', 'kit_component', component.id);
    return component;
  }

  async removeComponent(actor: KittingActor, kitId: string, componentId: string) {
    const kit = await this.kitOrFail(actor.organization_id, kitId);
    requireUuid(componentId, 'component_id');
    const component = await this.components.findOne({
      where: {
        id: componentId,
        organization_id: actor.organization_id,
        kit_id: kitId,
      },
    });
    if (!component) throw new NotFoundException('Kit component not found');
    await this.components.remove(component);
    await this.event(
      actor.organization_id,
      kit.id,
      'component_removed',
      `Component ${component.component_sku} removed`,
      '',
      actor.id,
    );
    await this.log(actor, 'kitting.component.remove', 'kit_component', component.id);
    return { removed: true };
  }

  // ---------------------------------------------------------- feasibility

  /**
   * Stock is declared by the caller; this engine deliberately does not claim
   * to post or reserve inventory. The result is deterministic and auditable.
   */
  async availability(org: string, kitId: string, body: LooseBody = {}) {
    const kit = await this.kitOrFail(org, kitId);
    const components = await this.listComponents(org, kitId);
    const buildQty = requireNumber(body.build_qty, 'build_qty', {
      required: true,
      min: 0.0001,
    })!;
    const stock: Record<string, number> = {};
    if (Array.isArray(body.stock)) {
      for (const row of body.stock) {
        if (row && typeof row.sku === 'string') {
          stock[row.sku] = Math.max(0, Number(row.available_qty) || 0);
        }
      }
    } else if (body.stock && typeof body.stock === 'object') {
      for (const [sku, value] of Object.entries(body.stock)) {
        stock[sku] = Math.max(0, Number(value) || 0);
      }
    }
    const explosion = explodeKit(components, buildQty, stock);
    const pricing = kitPricing({
      mode: kit.pricing_mode,
      component_cost: explosion.component_cost,
      fixed_price: Number(kit.fixed_price),
      discount_pct: Number(kit.discount_pct),
    });
    return { kit_id: kit.id, build_qty: buildQty, ...explosion, pricing };
  }

  // ------------------------------------------------------------ assemblies

  listAssemblies(org: string, status?: AssemblyStatus, kitId?: string) {
    const query = this.assemblies
      .createQueryBuilder('a')
      .where('a.organization_id = :org', { org });
    if (status) query.andWhere('a.status = :status', { status });
    if (kitId) query.andWhere('a.kit_id = :kitId', { kitId });
    return query.orderBy('a.created_at', 'DESC').take(MAX_ROWS).getMany();
  }

  async getAssembly(org: string, id: string) {
    const order = await this.assemblyOrFail(org, id);
    const lines = await this.lines.find({
      where: { organization_id: org, order_id: id },
      order: { created_at: 'ASC' },
    });
    return { ...order, lines };
  }

  listLines(org: string, orderId: string) {
    return this.lines.find({
      where: { organization_id: org, order_id: orderId },
      order: { created_at: 'ASC' },
    });
  }

  async createAssembly(actor: KittingActor, kitId: string, body: LooseBody) {
    const kit = await this.kitOrFail(actor.organization_id, kitId);
    requireFields(body, ['quantity']);
    const quantity = requireNumber(body.quantity, 'quantity', {
      required: true,
      min: 0.0001,
    })!;
    const components = await this.listComponents(actor.organization_id, kitId);
    if (components.length === 0) {
      throw new BadRequestException('Cannot assemble a kit without components');
    }
    const stock: Record<string, number> = {};
    if (Array.isArray(body.stock)) {
      for (const row of body.stock) {
        if (row && typeof row.sku === 'string') {
          stock[row.sku] = Math.max(0, Number(row.available_qty) || 0);
        }
      }
    } else if (body.stock && typeof body.stock === 'object') {
      for (const [sku, value] of Object.entries(body.stock)) {
        stock[sku] = Math.max(0, Number(value) || 0);
      }
    }
    const explosion = explodeKit(components, quantity, stock);
    const unitCost = quantity > 0 ? round2(explosion.component_cost / quantity) : 0;
    const shortfall = Math.max(
      0,
      round2(quantity - explosion.feasible_qty),
    );
    const order = await this.dataSource.transaction(async (manager) => {
      const created = await manager.save(
        manager.create(AssemblyOrder, {
          organization_id: actor.organization_id,
          order_number: await this.nextNumber(
            this.assemblies,
            actor.organization_id,
            'order_number',
            'ASM',
          ),
          kit_id: kit.id,
          kit_code: kit.code,
          quantity,
          feasible_qty: explosion.feasible_qty,
          shortfall_qty: explosion.shortfall_count > 0 ? shortfall : 0,
          unit_cost: unitCost,
          total_cost: explosion.component_cost,
          currency: kit.currency,
          status: 'draft' as AssemblyStatus,
          created_by: actor.id,
        }),
      );
      for (const line of explosion.lines) {
        await manager.save(
          manager.create(AssemblyLine, {
            organization_id: actor.organization_id,
            order_id: created.id,
            component_sku: line.component_sku,
            component_name: line.component_name,
            required_qty: line.required_qty,
            available_qty: line.available_qty,
            shortfall_qty: line.shortfall_qty,
            unit_cost: line.unit_cost,
            line_cost: line.line_cost,
            optional: line.optional,
          }),
        );
      }
      await manager.save(
        manager.create(KitEvent, {
          organization_id: actor.organization_id,
          kit_id: kit.id,
          event_type: 'assembly_created',
          summary: `Assembly order for ${quantity} ${kit.code}`,
          detail: `Feasible ${explosion.feasible_qty}; shortfall lines ${explosion.shortfall_count}`,
          actor_id: actor.id,
        }),
      );
      return created;
    });
    await this.log(actor, 'kitting.assembly.create', 'assembly_order', order.id);
    await this.emit(actor.organization_id, 'kitting.assembly.created', {
      id: order.id,
      kit_id: kit.id,
    });
    return order;
  }

  async startAssembly(actor: KittingActor, id: string) {
    const order = await this.assemblyOrFail(actor.organization_id, id);
    if (order.status !== 'draft') {
      throw new BadRequestException(`Cannot start a ${order.status} assembly`);
    }
    const mandatory = await this.lines
      .createQueryBuilder('l')
      .where('l.organization_id = :org', { org: actor.organization_id })
      .andWhere('l.order_id = :id', { id })
      .andWhere('l.optional = false')
      .andWhere('l.shortfall_qty > 0')
      .getCount();
    if (mandatory > 0) {
      throw new BadRequestException(
        `${mandatory} mandatory component(s) are short; start is blocked`,
      );
    }
    order.status = 'in_progress';
    await this.assemblies.save(order);
    await this.event(
      actor.organization_id,
      order.kit_id,
      'assembly_started',
      `Assembly ${order.order_number} started`,
      '',
      actor.id,
    );
    await this.log(actor, 'kitting.assembly.start', 'assembly_order', order.id);
    await this.emit(actor.organization_id, 'kitting.assembly.started', { id: order.id });
    return order;
  }

  async completeAssembly(actor: KittingActor, id: string) {
    const order = await this.assemblyOrFail(actor.organization_id, id);
    if (order.status !== 'in_progress') {
      throw new BadRequestException(`Cannot complete a ${order.status} assembly`);
    }
    order.status = 'completed';
    order.completed_at = this.today();
    await this.assemblies.save(order);
    await this.event(
      actor.organization_id,
      order.kit_id,
      'assembly_completed',
      `Assembly ${order.order_number} completed`,
      `Quantity ${order.quantity}; cost ${order.total_cost}`,
      actor.id,
    );
    await this.log(actor, 'kitting.assembly.complete', 'assembly_order', order.id);
    await this.emit(actor.organization_id, 'kitting.assembly.completed', { id: order.id });
    return order;
  }

  async cancelAssembly(actor: KittingActor, id: string) {
    const order = await this.assemblyOrFail(actor.organization_id, id);
    if (!['draft', 'in_progress'].includes(order.status)) {
      throw new BadRequestException(`Cannot cancel a ${order.status} assembly`);
    }
    order.status = 'cancelled';
    await this.assemblies.save(order);
    await this.event(
      actor.organization_id,
      order.kit_id,
      'assembly_cancelled',
      `Assembly ${order.order_number} cancelled`,
      '',
      actor.id,
    );
    await this.log(actor, 'kitting.assembly.cancel', 'assembly_order', order.id);
    return order;
  }

  listEvents(org: string, kitId?: string) {
    return this.events.find({
      where: kitId ? { organization_id: org, kit_id: kitId } : { organization_id: org },
      order: { created_at: 'DESC' },
      take: MAX_ROWS,
    });
  }
}
