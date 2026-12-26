import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import {
  Brackets,
  DataSource,
  EntityManager,
  SelectQueryBuilder,
} from 'typeorm';
import {
  OperationTask,
  OperationTaskEvent,
  ResourceType,
  TaskPriority,
  TaskStatus,
} from './entities/operation-task.entity';
import { CreateTaskDto, BulkUpdateTasksDto, SignalDto, TaskQueryDto, UpdateTaskDto } from './dto';
import { User } from '../iam/entities/user.entity';
import { Organization } from '../iam/entities/organization.entity';
import { PurchaseOrder } from '../procurement/entities/purchase-order.entity';
import { Shipment } from '../shipment/entities/shipment.entity';
import { ShipmentIncident } from '../shipment/entities/shipment-incident.entity';
import { Dispute } from '../dispute/entities/dispute.entity';
import { InventoryItem, InventoryLot } from '../inventory/entities';
import { Product } from '../catalog/entities/product.entity';
import { ProductVariant } from '../catalog/entities/product-variant.entity';
import { VariantStockEvent } from '../catalog/entities/variant-stock-event.entity';
import { Invoice } from '../payment/entities';
import { NotificationService, StagedNotifications } from '../notifications/services/notification.service';
import { Stocktake } from '../stock-control/entities/stocktake.entity';
import { GeoLead, GeoListing } from '../geo/entities';
import { ComplianceChecklist } from '../document/entities';
import { stockQuantity, stockUnits } from '../utils/quantity.util';
import { csvFilename, serializeCsv } from '../utils/csv.util';
import {
  InboundPlan,
  InboundReceipt,
  OPEN_INBOUND_STATUSES,
} from '../inbound/entities/inbound.entity';
import {
  ACTIVE_RETURN_STATUSES,
  InboundReturn,
  OPEN_RETURN_STATUSES,
} from '../inbound/entities/inbound-return.entity';

interface Actor {
  id: string;
  organization_id: string;
  role: string;
  first_name?: string;
  last_name?: string;
}
export interface Signal {
  resource_type: ResourceType;
  resource_id: string;
  title: string;
  description: string;
  priority: TaskPriority;
  due_at: Date;
  href: string;
  task_id?: string;
  task_status?: string;
  source_key?: string;
}
const MANAGERS = new Set([
  'owner',
  'super_admin',
  'workspace_owner',
  'org_admin',
  'procurement_manager',
]);
const TERMINAL = ['done', 'cancelled'];
const ACTIVE_ORDERS = [
  'pending_acknowledgement',
  'acknowledged',
  'in_transit',
  'released',
  'approved',
  'sent',
  'partially_received',
];
const TRANSITIONS: Record<TaskStatus, TaskStatus[]> = {
  todo: ['in_progress', 'blocked', 'done', 'cancelled'],
  in_progress: ['todo', 'blocked', 'done', 'cancelled'],
  blocked: ['todo', 'in_progress', 'done', 'cancelled'],
  done: ['todo'],
  cancelled: ['todo'],
};

@Injectable()
export class OperationsService {
  private readonly logger = new Logger(OperationsService.name);
  constructor(
    private readonly db: DataSource,
    private readonly notifications: NotificationService,
  ) {}

  private org(actor: Actor) {
    if (!actor.organization_id)
      throw new ForbiddenException('A workspace is required');
    return actor.organization_id;
  }
  private base(actor: Actor, manager: EntityManager = this.db.manager) {
    const query = manager
      .getRepository(OperationTask)
      .createQueryBuilder('task')
      .where('task.organization_id = :org', { org: this.org(actor) });
    if (!MANAGERS.has(actor.role)) {
      query.andWhere('(task.resource_type IS NULL OR task.resource_type NOT IN (:...restricted))',
        { restricted: ['dispute_case', 'dispute_settlement'] });
    }
    return query;
  }
  private filtered(actor: Actor, q: TaskQueryDto) {
    const qb = this.base(actor);
    if (q.status) qb.andWhere('task.status = :status', { status: q.status });
    if (q.priority)
      qb.andWhere('task.priority = :priority', { priority: q.priority });
    if (q.mine === 'true')
      qb.andWhere('task.assignee_id = :me', { me: actor.id });
    else if (q.assignee_id)
      qb.andWhere('task.assignee_id = :assignee', { assignee: q.assignee_id });
    if (q.overdue === 'true')
      qb.andWhere('task.due_at < :now AND task.status NOT IN (:...terminal)', {
        now: new Date(),
        terminal: TERMINAL,
      });
    if (q.q?.trim())
      qb.andWhere(
        new Brackets((b) =>
          b
            .where('LOWER(task.title) LIKE :search')
            .orWhere('LOWER(task.description) LIKE :search'),
        ),
        { search: `%${q.q.trim().toLowerCase()}%` },
      );
    return qb;
  }
  async list(actor: Actor, query: TaskQueryDto) {
    const [items, total] = await this.filtered(actor, query)
      .orderBy('task.created_at', 'DESC')
      .addOrderBy('task.id', 'DESC')
      .skip((query.page - 1) * query.limit)
      .take(query.limit)
      .getManyAndCount();
    return {
      items,
      total,
      page: query.page,
      limit: query.limit,
      pages: Math.ceil(total / query.limit),
    };
  }
  async summary(actor: Actor) {
    const grouped = await this.base(actor)
      .select('task.status', 'status')
      .addSelect('COUNT(*)', 'count')
      .groupBy('task.status')
      .getRawMany();
    const count = async (qb: SelectQueryBuilder<OperationTask>) =>
      qb.getCount();
    const [overdue, mine, dueSoon, critical] = await Promise.all([
      count(
        this.base(actor).andWhere(
          'task.due_at < :now AND task.status NOT IN (:...terminal)',
          { now: new Date(), terminal: TERMINAL },
        ),
      ),
      count(
        this.base(actor).andWhere(
          'task.assignee_id = :me AND task.status NOT IN (:...terminal)',
          { me: actor.id, terminal: TERMINAL },
        ),
      ),
      count(
        this.base(actor).andWhere(
          'task.due_at >= :now AND task.due_at <= :soon AND task.status NOT IN (:...terminal)',
          {
            now: new Date(),
            soon: new Date(Date.now() + 7 * 86400000),
            terminal: TERMINAL,
          },
        ),
      ),
      count(
        this.base(actor).andWhere(
          'task.priority = :priority AND task.status NOT IN (:...terminal)',
          { priority: 'critical', terminal: TERMINAL },
        ),
      ),
    ]);
    return {
      statuses: Object.fromEntries(
        grouped.map((r) => [r.status, Number(r.count)]),
      ),
      overdue,
      mine,
      due_soon: dueSoon,
      critical,
    };
  }
  async members(actor: Actor) {
    return this.db.getRepository(User).find({
      where: { organization_id: this.org(actor), status: 'active' },
      select: ['id', 'first_name', 'last_name', 'role'],
      order: { first_name: 'ASC', id: 'ASC' },
    });
  }
  private async get(actor: Actor, id: string, manager = this.db.manager) {
    const task = await this.base(actor, manager)
      .andWhere('task.id = :id', { id })
      .getOne();
    if (!task) throw new NotFoundException('Task not found');
    return task;
  }
  async detail(actor: Actor, id: string) {
    const task = await this.get(actor, id);
    const variantLink = task.resource_type === 'variant_stock' && task.resource_id
      ? await this.resource(actor, 'variant_stock', task.resource_id)
          .then(variant => `/workspace/products?variantProduct=${(variant as ProductVariant).product_id}&variant=${task.resource_id}`)
          .catch(error => { if (error instanceof NotFoundException) return null; throw error; })
      : null;
    const lotLink = task.resource_type === 'inventory_lot' && task.resource_id
      ? await this.resource(actor, 'inventory_lot', task.resource_id)
          .then((lot) => `/workspace/inventory?lotItem=${(lot as InventoryLot).item_id}&lot=${task.resource_id}`)
          .catch((error) => { if (error instanceof NotFoundException) return null; throw error; })
      : null;
    const dependency = task.blocked_by_id
      ? await this.get(actor, task.blocked_by_id)
      : null;
    const geoLead = task.resource_type === 'geo_lead' && task.resource_id
      ? await this.resource(actor, 'geo_lead', task.resource_id).catch((error) => {
          if (error instanceof NotFoundException) return null;
          throw error;
        }) as GeoLead | null
      : null;
    const disputeLink = ['dispute_case', 'dispute_settlement'].includes(task.resource_type || '') && task.resource_id
      ? await this.resource(actor, task.resource_type!, task.resource_id).then(() => `/workspace/disputes?dispute=${task.resource_id}`)
        .catch(error => { if (error instanceof NotFoundException) return null; throw error; })
      : null;
    return {
      ...task,
      linked_href: variantLink || lotLink || disputeLink || (geoLead ? `/workspace/geo?lead=${geoLead.id}` :
        task.resource_type === 'shipment_incident' && task.resource_id
          ? (await this.resource(actor, 'shipment_incident', task.resource_id).catch((error) => {
              if (error instanceof NotFoundException) return null;
              throw error;
            }) as ShipmentIncident | null)
            ? `/workspace/shipments?incident=${task.resource_id}`
            : null
          : null),
      dependency: dependency
        ? {
            id: dependency.id,
            title: dependency.title,
            status: dependency.status,
          }
        : null,
      can_edit: this.canEdit(actor, task),
    };
  }
  private canEdit(actor: Actor, task: OperationTask) {
    return (
      !['viewer', 'finance_viewer'].includes(actor.role) &&
      (MANAGERS.has(actor.role) ||
        task.creator_id === actor.id ||
        task.assignee_id === actor.id)
    );
  }
  private async lockWorkspace(actor: Actor, manager: EntityManager) {
    const qb = manager
      .getRepository(Organization)
      .createQueryBuilder('org')
      .where('org.id = :id', { id: this.org(actor) });
    // Serialize dependency edits within a workspace so simultaneous A->B and
    // B->A updates cannot create a cycle. SQLite serializes writers itself.
    if (this.db.options.type === 'postgres') qb.setLock('pessimistic_write');
    if (!(await qb.getOne()))
      throw new NotFoundException('Workspace not found');
  }
  private async validateAssignee(
    actor: Actor,
    id: string | null,
    manager: EntityManager,
  ) {
    if (
      id &&
      !(await manager.getRepository(User).findOne({
        where: { id, organization_id: this.org(actor), status: 'active' },
      }))
    )
      throw new BadRequestException(
        'Assignee must be an active member of this workspace',
      );
  }
  private async validateDependency(
    actor: Actor,
    taskId: string | null,
    dependencyId: string | null,
    manager: EntityManager,
  ) {
    let next = dependencyId;
    const seen = new Set<string>();
    if (taskId) seen.add(taskId);
    while (next) {
      if (seen.has(next))
        throw new BadRequestException(
          'Task dependencies cannot contain a cycle',
        );
      if (seen.size >= 100)
        throw new BadRequestException('Dependency chain exceeds 100 tasks');
      seen.add(next);
      next = (await this.get(actor, next, manager)).blocked_by_id;
    }
  }
  private event(
    actor: Actor,
    taskId: string,
    kind: string,
    message: string,
    changes?: Record<string, unknown>,
  ) {
    return {
      organization_id: this.org(actor),
      task_id: taskId,
      actor_id: actor.id,
      actor_name:
        `${actor.first_name || ''} ${actor.last_name || ''}`
          .trim()
          .slice(0, 200) || 'Workspace member',
      kind,
      message,
      changes: changes || null,
    };
  }
  private async resource(
    actor: Actor,
    type: ResourceType,
    id: string,
    manager = this.db.manager,
  ) {
    if (type === 'variant_stock') {
      const variant = await manager.getRepository(ProductVariant).createQueryBuilder('v')
        .innerJoinAndMapOne('v.product', Product, 'p', 'CAST(p.id AS TEXT) = CAST(v.product_id AS TEXT)')
        .where('v.id = :id AND p.organization_id = :org', { id, org: this.org(actor) }).getOne();
      if (!variant) throw new NotFoundException('Catalog variant not found');
      return variant;
    }
    if (type === 'inventory_lot') {
      const lot = await manager.getRepository(InventoryLot)
        .createQueryBuilder('lot')
        .innerJoinAndSelect('lot.item', 'item')
        .innerJoin('item.warehouse', 'warehouse')
        .where('lot.id = :id AND warehouse.organization_id = :org', { id, org: this.org(actor) })
        .getOne();
      if (!lot) throw new NotFoundException('Inventory lot not found');
      return lot;
    }
    if (type === 'dispute_case' || type === 'dispute_settlement') {
      const dispute = await manager.getRepository(Dispute).findOne({
        where: [{ id, buyer_org_id: this.org(actor) }, { id, seller_org_id: this.org(actor) }],
      });
      if (!dispute) throw new NotFoundException('Dispute not found');
      return dispute;
    }
    if (type === 'shipment_incident') {
      const incident = await manager.getRepository(ShipmentIncident)
        .findOne({ where: { id, organization_id: this.org(actor) } });
      if (!incident) throw new NotFoundException('Shipment incident not found');
      return incident;
    }
    if (type === 'compliance_checklist') {
      const checklist = await manager.getRepository(ComplianceChecklist)
        .findOne({ where: { id, organization_id: this.org(actor) } });
      if (!checklist) throw new NotFoundException('Compliance checklist not found');
      return checklist;
    }
    if (type === 'geo_lead') {
      const lead = await manager.getRepository(GeoLead)
        .createQueryBuilder('lead')
        .innerJoin(GeoListing, 'listing', 'CAST(listing.id AS TEXT) = lead.geo_listing_id')
        .where('lead.id = :id AND listing.organization_id = :org', {
          id, org: this.org(actor),
        }).getOne();
      if (!lead) throw new NotFoundException('Geo enquiry not found');
      return lead;
    }
    if (type === 'inventory') {
      const item = await manager
        .getRepository(InventoryItem)
        .createQueryBuilder('item')
        .innerJoin('item.warehouse', 'warehouse')
        .where('item.id = :id AND warehouse.organization_id = :org', {
          id,
          org: this.org(actor),
        })
        .getOne();
      if (!item) throw new NotFoundException('Inventory item not found');
      return item;
    }
    if (type === 'shipment') {
      const shipment = await manager
        .getRepository(Shipment)
        .findOne({ where: { id, organization_id: this.org(actor) } });
      if (!shipment) throw new NotFoundException('Shipment not found');
      return shipment;
    }
    if (type === 'inbound_plan') {
      const plan = await manager
        .getRepository(InboundPlan)
        .findOne({ where: { id, organization_id: this.org(actor) } });
      if (!plan) throw new NotFoundException('Incoming stock plan not found');
      return plan;
    }
    if (type === 'inbound_return') {
      const ret = await manager
        .getRepository(InboundReturn)
        .findOne({ where: { id, organization_id: this.org(actor) } });
      if (!ret) throw new NotFoundException('Supplier return not found');
      return ret;
    }
    if (type === 'invoice') {
      const inv = await manager
        .getRepository(Invoice)
        .findOne({ where: { id, organization_id: this.org(actor) } });
      if (!inv) throw new NotFoundException('Invoice not found');
      return inv;
    }
    if (type === 'stocktake') {
      const count = await manager
        .getRepository(Stocktake)
        .findOne({ where: { id, organization_id: this.org(actor) } });
      if (!count) throw new NotFoundException('Stocktake not found');
      return count;
    }
    const order = await manager
      .getRepository(PurchaseOrder)
      .findOne({ where: { id, organization_id: this.org(actor) } });
    if (!order) throw new NotFoundException('Purchase order not found');
    return order;
  }
  private async notifyAssignment(
    manager: EntityManager,
    actor: Actor,
    task: OperationTask,
    previous?: string,
  ): Promise<StagedNotifications | undefined> {
    if (
      !task.assignee_id ||
      task.assignee_id === actor.id ||
      task.assignee_id === previous
    )
      return;
    return this.notifications.stageWorkspaceNotification(manager, this.org(actor), {
        type: 'operations_task_assigned',
        title: 'New operations task',
        body: task.title,
        priority: task.priority === 'critical' ? 'high' : 'normal',
        metadata: {
          action: `/workspace/operations?task=${task.id}`,
          task_id: task.id,
        },
      }, { userId: task.assignee_id });
  }
  async create(actor: Actor, dto: CreateTaskDto, sourceKey?: string) {
    if (!dto.title?.trim())
      throw new BadRequestException('Task title is required');
    if (!!dto.resource_type !== !!dto.resource_id)
      throw new BadRequestException(
        'Resource type and id must be provided together',
      );
    const staged: StagedNotifications[] = [];
    const task = await this.db.transaction(async (manager) => {
      await this.lockWorkspace(actor, manager);
      if (sourceKey) {
        const existing = await manager.getRepository(OperationTask).findOne({
          where: { organization_id: this.org(actor), source_key: sourceKey },
        });
        if (existing) return existing;
      }
      await this.validateAssignee(actor, dto.assignee_id, manager);
      await this.validateDependency(actor, null, dto.blocked_by_id, manager);
      if (dto.resource_type) {
        if (!MANAGERS.has(actor.role))
          throw new ForbiddenException(
            'Only workspace operations managers may link business records',
          );
        await this.resource(actor, dto.resource_type, dto.resource_id, manager);
      }
      const saved = await manager.getRepository(OperationTask).save(
        manager.getRepository(OperationTask).create({
          organization_id: this.org(actor),
          creator_id: actor.id,
          title: dto.title.trim(),
          description: dto.description || '',
          priority: dto.priority || 'normal',
          assignee_id: dto.assignee_id || null,
          due_at: dto.due_at ? new Date(dto.due_at) : null,
          blocked_by_id: dto.blocked_by_id || null,
          resource_type: dto.resource_type || null,
          resource_id: dto.resource_id || null,
          source_key: sourceKey || null,
          checklist: dto.checklist || [],
        }),
      );
      await manager
        .getRepository(OperationTaskEvent)
        .save(
          this.event(
            actor,
            saved.id,
            'created',
            sourceKey
              ? 'Created from an operational exception'
              : 'Task created',
          ),
        );
      const notification = await this.notifyAssignment(manager, actor, saved);
      if (notification) staged.push(notification);
      return saved;
    });
    if (staged.length) await this.notifications.publishStaged(staged);
    return task;
  }
  async update(actor: Actor, id: string, dto: UpdateTaskDto) {
    const staged: StagedNotifications[] = [];
    let previousAssignee: string;
    let assignmentChanged = false;
    const task = await this.db.transaction(async (manager) => {
      await this.lockWorkspace(actor, manager);
      const current = await this.get(actor, id, manager);
      if (!this.canEdit(actor, current))
        throw new ForbiddenException(
          'Only the creator, assignee or an operations manager may edit this task',
        );
      if (dto.version !== current.version)
        throw new ConflictException(
          'This task changed. Refresh it before saving.',
        );
      if (
        dto.status &&
        dto.status !== current.status &&
        !TRANSITIONS[current.status].includes(dto.status)
      )
        throw new BadRequestException(
          `Cannot transition from ${current.status} to ${dto.status}`,
        );
      if (TERMINAL.includes(current.status) && dto.status !== 'todo')
        throw new BadRequestException(
          'Reopen a completed or cancelled task before editing it',
        );
      // IsOptional also accepts null. Only explicitly nullable fields may clear.
      for (const field of [
        'title',
        'description',
        'priority',
        'status',
        'checklist',
      ])
        if (dto[field] === null)
          throw new BadRequestException(`${field} cannot be null`);
      if (dto.assignee_id !== undefined)
        await this.validateAssignee(actor, dto.assignee_id, manager);
      if (dto.blocked_by_id !== undefined)
        await this.validateDependency(actor, id, dto.blocked_by_id, manager);
      const next = { ...current };
      const changes: Record<string, unknown> = {};
      for (const field of [
        'title',
        'description',
        'priority',
        'assignee_id',
        'blocked_by_id',
        'checklist',
        'status',
      ] as const) {
        if (
          dto[field] !== undefined &&
          JSON.stringify(dto[field]) !== JSON.stringify(current[field])
        ) {
          (next as any)[field] = dto[field];
          changes[field] = { before: current[field], after: dto[field] };
        }
      }
      if (dto.due_at !== undefined) {
        next.due_at = dto.due_at ? new Date(dto.due_at) : null;
        if (next.due_at?.toISOString() !== current.due_at?.toISOString())
          changes.due_at = { before: current.due_at, after: next.due_at };
      }
      if (next.status === 'done') {
        if (next.checklist.some((item) => !item.done))
          throw new BadRequestException(
            'Complete every checklist item before completing the task',
          );
        if (
          next.blocked_by_id &&
          (await this.get(actor, next.blocked_by_id, manager)).status !== 'done'
        )
          throw new BadRequestException(
            'Complete the dependency before completing this task',
          );
      }
      if (!Object.keys(changes).length) return current;
      next.completed_at = next.status === 'done' ? new Date() : null;
      next.version = current.version + 1;
      previousAssignee = current.assignee_id;
      assignmentChanged = next.assignee_id !== current.assignee_id;
      const result = await manager.getRepository(OperationTask).update(
        { id, organization_id: this.org(actor), version: dto.version },
        {
          title: next.title,
          description: next.description,
          priority: next.priority,
          status: next.status,
          assignee_id: next.assignee_id,
          blocked_by_id: next.blocked_by_id,
          due_at: next.due_at,
          completed_at: next.completed_at,
          checklist: next.checklist,
          version: next.version,
          ...('due_at' in changes ||
          'assignee_id' in changes ||
          (TERMINAL.includes(current.status) && next.status === 'todo')
            ? { overdue_notified_at: null }
            : {}),
        },
      );
      if (result.affected !== 1)
        throw new ConflictException(
          'This task changed. Refresh it before saving.',
        );
      await manager
        .getRepository(OperationTaskEvent)
        .save(
          this.event(
            actor,
            id,
            'updated',
            `Updated ${Object.keys(changes).join(', ')}`,
            changes,
          ),
        );
      if (assignmentChanged) {
        const notification = await this.notifyAssignment(manager, actor, next, previousAssignee);
        if (notification) staged.push(notification);
      }
      return this.get(actor, id, manager);
    });
    if (staged.length) await this.notifications.publishStaged(staged);
    return task;
  }
  async events(actor: Actor, id: string, page = 1) {
    await this.get(actor, id);
    const [items, total] = await this.db
      .getRepository(OperationTaskEvent)
      .findAndCount({
        where: { task_id: id, organization_id: this.org(actor) },
        order: { created_at: 'DESC', id: 'DESC' },
        skip: (page - 1) * 30,
        take: 30,
      });
    return { items, total, page, pages: Math.ceil(total / 30) };
  }
  async comment(actor: Actor, id: string, message: string) {
    return this.db.transaction(async (manager) => {
      await this.lockWorkspace(actor, manager);
      await this.get(actor, id, manager);
      return manager
        .getRepository(OperationTaskEvent)
        .save(this.event(actor, id, 'comment', message));
    });
  }

  private lotExpirySignal(lot: InventoryLot): Signal | null {
    if (!lot.expiry_date || Number(lot.quantity) <= 0 || !lot.item?.is_active) return null;
    const expiry = new Date(lot.expiry_date).toISOString().slice(0, 10);
    const today = new Date().toISOString().slice(0, 10);
    const horizon = new Date(Date.now() + 14 * 86400000).toISOString().slice(0, 10);
    if (expiry > horizon) return null;
    const expired = expiry < today;
    return {
      resource_type: 'inventory_lot', resource_id: lot.id,
      title: `${expired ? 'Review expired' : 'Review expiring'} lot ${lot.lot_number}`.slice(0, 200),
      description: `${lot.item.sku} · ${Number(lot.quantity)} ${lot.item.unit_of_measure || 'units'} remaining; expiry ${expiry}. Review disposition and reservations.`,
      priority: expired ? 'critical' : 'high', due_at: new Date(`${expiry}T00:00:00.000Z`),
      href: `/workspace/inventory?lotItem=${lot.item_id}&lot=${lot.id}`,
      source_key: `inventory_lot:${lot.id}:${expiry}:${expired ? 'expired' : 'expiring'}`,
    };
  }

  private inventorySignal(item: InventoryItem): Signal | null {
    if (
      !item.is_active ||
      Number(item.reorder_point) <= 0 ||
      Number(item.quantity_available) > Number(item.reorder_point)
    )
      return null;
    return {
      resource_type: 'inventory',
      resource_id: item.id,
      title: `Replenish ${item.name}`,
      description: `${item.sku}: ${Number(item.quantity_available)} ${item.unit_of_measure || 'units'} available; reorder point ${Number(item.reorder_point)}. Suggested reorder quantity: ${Number(item.reorder_quantity) || 'review stock demand'}.`,
      priority: Number(item.quantity_available) <= 0 ? 'critical' : 'high',
      due_at: new Date(),
      href: '/workspace/inventory',
    };
  }

  private async variantStockSignal(variant: ProductVariant): Promise<Signal | null> {
    if (!variant.is_active || !variant.product?.is_active) return null;
    const last = await this.db.getRepository(VariantStockEvent).findOne({
      where: { variant_id: variant.id, product_id: variant.product_id, organization_id: variant.product.organization_id },
      order: { sequence: 'DESC' },
    });
    if (last && Number(last.quantity_after) === Number(variant.stock_quantity)) return null;
    return {
      resource_type: 'variant_stock', resource_id: variant.id,
      title: `Reconcile catalog stock: ${variant.sku}`.slice(0, 200),
      description: `${variant.product.name} · ${variant.name}: current stock ${variant.stock_quantity}; ${last ? `last recorded balance ${last.quantity_after}` : 'no opening balance'}. Verify the physical count and record a reconciliation.`,
      priority: 'high', due_at: new Date(),
      href: `/workspace/products?variantProduct=${variant.product_id}&variant=${variant.id}`,
      source_key: `variant_stock:${variant.id}:${last?.sequence || 0}:${variant.stock_quantity}`,
    };
  }
  private shipmentSignal(item: Shipment): Signal | null {
    if (
      ['delivered', 'returned', 'lost', 'cancelled'].includes(item.status) ||
      !item.estimated_delivery ||
      new Date(item.estimated_delivery).getTime() >= Date.now()
    )
      return null;
    return {
      resource_type: 'shipment',
      resource_id: item.id,
      title: `Follow up delayed shipment ${item.tracking_number}`,
      description: `Carrier: ${item.carrier}. Expected delivery ${new Date(item.estimated_delivery).toISOString()}; current status ${item.status}.`,
      priority: 'high',
      due_at: new Date(),
      href: '/workspace/shipments',
    };
  }
  private orderSignal(item: PurchaseOrder): Signal | null {
    const expected = item.expected_delivery_date || item.delivery_date;
    if (
      !ACTIVE_ORDERS.includes(item.status) ||
      !expected ||
      new Date(expected).toISOString().slice(0, 10) >=
        new Date().toISOString().slice(0, 10)
    )
      return null;
    return {
      resource_type: 'purchase_order',
      resource_id: item.id,
      title: `Expedite purchase order ${item.po_number}`,
      description: `${item.supplier_name || 'Supplier'}: delivery due ${new Date(expected).toISOString().slice(0, 10)}; current status ${item.status}.`,
      priority: 'high',
      due_at: new Date(),
      href: '/workspace/orders',
    };
  }
  private inboundSignal(plan: InboundPlan): Signal | null {
    if (
      !OPEN_INBOUND_STATUSES.includes(plan.status) ||
      plan.expected_date >= new Date().toISOString().slice(0, 10)
    )
      return null;
    return {
      resource_type: 'inbound_plan',
      resource_id: plan.id,
      title: `Expedite incoming stock: ${plan.sku}`,
      description: `${plan.reference}: ${stockQuantity(stockUnits(plan.expected_quantity) - stockUnits(plan.accepted_quantity))} ${plan.unit || 'units'} outstanding from ${plan.supplier_name || 'the supplier'}; expected ${plan.expected_date} at ${plan.warehouse_name}.`,
      priority: 'high',
      due_at: new Date(),
      href: `/workspace/inbound?plan=${plan.id}`,
    };
  }
  private returnSignal(ret: InboundReturn): Signal | null {
    const today = new Date().toISOString().slice(0, 10);
    const overdue =
      Boolean(ret.expected_resolution_date) &&
      ret.expected_resolution_date < today;
    const isOpen = (OPEN_RETURN_STATUSES as readonly string[]).includes(
      ret.status,
    );
    const pendingClaim =
      ret.credit_status === 'pending_claim' && ret.status !== 'cancelled';
    if (!isOpen && !pendingClaim) return null;
    return {
      resource_type: 'inbound_return',
      resource_id: ret.id,
      title: `Resolve return ${ret.return_number} (${ret.sku})`,
      description: `${ret.returned_quantity} ${ret.unit || 'units'} — ${ret.reason_category}. Status: ${ret.status}; credit: ${ret.credit_status}${ret.expected_resolution_date ? `; target ${ret.expected_resolution_date}` : ''}.`,
      priority: overdue || pendingClaim ? 'high' : 'normal',
      due_at: ret.expected_resolution_date
        ? new Date(`${ret.expected_resolution_date}T17:00:00Z`)
        : new Date(),
      href: `/workspace/inbound?tab=returns&return=${ret.id}`,
    };
  }
  private invoiceSignal(inv: Invoice): Signal | null {
    const today = new Date().toISOString().slice(0, 10);
    if (
      !['issued', 'sent', 'partial', 'overdue'].includes(inv.status) ||
      !inv.due_date ||
      inv.due_date >= today ||
      Number(inv.amount_remaining || 0) <= 0
    ) {
      return null;
    }
    return {
      resource_type: 'invoice',
      resource_id: inv.id,
      title: `Follow up overdue invoice ${inv.invoice_number}`,
      description: `${inv.supplier_name || 'Supplier'}: ${inv.currency || 'INR'} ${Number(inv.amount_remaining).toFixed(2)} remaining; due ${inv.due_date}.`,
      priority: 'high',
      due_at: new Date(`${inv.due_date}T17:00:00Z`),
      href: '/workspace/payments',
    };
  }
  private stocktakeSignal(count: Stocktake): Signal | null {
    if (count.status !== 'submitted') return null;
    return {
      resource_type: 'stocktake',
      resource_id: count.id,
      title: `Review submitted stocktake: ${count.title || count.id.slice(0, 8)}`,
      description: `Warehouse: ${count.warehouse_name || count.warehouse_id}. Awaiting independent review and approval.`,
      priority: 'normal',
      due_at: new Date(),
      href: `/workspace/stock-control`,
    };
  }
  private incidentSignal(incident: ShipmentIncident): Signal | null {
    if (!['open', 'investigating'].includes(incident.status)) return null;
    return {
      resource_type: 'shipment_incident', resource_id: incident.id,
      title: `Resolve shipment ${incident.type} incident`,
      description: incident.description,
      priority: ['loss', 'damage'].includes(incident.type) ||
        (incident.due_at && new Date(incident.due_at).getTime() < Date.now()) ? 'high' : 'normal',
      due_at: new Date(incident.due_at || incident.created_at),
      href: `/workspace/shipments?incident=${incident.id}`,
    };
  }

  private disputeSignal(dispute: Dispute, org: string, type: 'dispute_case' | 'dispute_settlement'): Signal | null {
    const seller = dispute.seller_org_id === org, buyer = dispute.buyer_org_id === org;
    const action = type === 'dispute_case'
      ? seller && dispute.status === 'open' ? 'Propose a dispute resolution' :
        buyer && dispute.status === 'seller_responded' ? 'Review the seller proposal' : null
      : seller && dispute.settlement_status === 'pending' ? 'Submit fulfillment evidence' :
        buyer && dispute.settlement_status === 'submitted' ? 'Review resolution fulfillment' : null;
    if (!action) return null;
    const lastSettlement = dispute.settlement_history?.[dispute.settlement_history.length - 1];
    const lastProposal = dispute.proposal_history?.[dispute.proposal_history.length - 1];
    const since = type === 'dispute_settlement' ? lastSettlement?.created_at || dispute.updated_at
      : dispute.status === 'open' ? dispute.created_at : lastProposal?.created_at || dispute.updated_at;
    const due = new Date(new Date(since).getTime() + 2 * 86400000);
    return { resource_type: type, resource_id: dispute.id, title: `${action}: ${dispute.dispute_number}`,
      description: `Order ${dispute.order_number} · ${dispute.product_name}. ${action}.`,
      priority: due.getTime() < Date.now() ? 'high' : 'normal', due_at: due,
      source_key: `${type}:${dispute.id}:${type === 'dispute_case' ? dispute.proposal_revision || 0 : dispute.settlement_revision || 0}`,
      href: `/workspace/disputes?dispute=${dispute.id}` };
  }

  private signalKey(signal: Signal) {
    return signal.source_key || `${signal.resource_type}:${signal.resource_id}`;
  }

  private complianceSignal(checklist: ComplianceChecklist): Signal | null {
    if (checklist.status === 'completed' || !checklist.due_date) return null;
    const due = new Date(checklist.due_date);
    if (!Number.isFinite(due.getTime()) || due.getTime() > Date.now() + 14 * 86400000) return null;
    return {
      resource_type: 'compliance_checklist', resource_id: checklist.id,
      title: `Review compliance checklist: ${checklist.name}`.slice(0, 200),
      description: `Checklist is ${checklist.status.replaceAll('_', ' ')} and due ${due.toISOString().slice(0, 10)}.`,
      priority: checklist.status === 'failed' || due.getTime() < Date.now() ? 'high' : 'normal',
      due_at: due, href: `/workspace/documents?checklist=${checklist.id}`,
    };
  }

  private geoLeadSignal(lead: GeoLead): Signal | null {
    const dueFollowUp = lead.status === 'follow_up' && lead.follow_up_at &&
      new Date(lead.follow_up_at).getTime() <= Date.now();
    const needsReview = lead.status === 'new' &&
      (!lead.qualification_status || lead.qualification_status === 'follow_up');
    if (!dueFollowUp && !needsReview) return null;
    return {
      resource_type: 'geo_lead',
      resource_id: lead.id,
      title: dueFollowUp ? 'Follow up Geo listing enquiry' : 'Review Geo listing enquiry',
      description: dueFollowUp ? 'A scheduled enquiry follow-up is due.' :
        `An enquiry received ${new Date(lead.created_at).toISOString().slice(0, 10)} awaits qualification.`,
      priority: dueFollowUp ? 'high' : 'normal',
      due_at: new Date(dueFollowUp ? lead.follow_up_at : lead.created_at),
      href: `/workspace/geo?lead=${lead.id}`,
    };
  }
  async signals(actor: Actor) {
    const org = this.org(actor);
    const now = new Date();
    const today = now.toISOString().slice(0, 10);
    const variantStockQb = this.db.getRepository(ProductVariant).createQueryBuilder('v')
      .innerJoinAndMapOne('v.product', Product, 'p', 'CAST(p.id AS TEXT) = CAST(v.product_id AS TEXT)')
      .where('p.organization_id = :org AND p.is_active = :active AND v.is_active = :active', { org, active: true })
      .andWhere('COALESCE((SELECT e.quantity_after FROM catalog_variant_stock_events e WHERE e.variant_id = CAST(v.id AS TEXT) ORDER BY e.sequence DESC LIMIT 1), -1) <> v.stock_quantity')
      .orderBy('v.sku', 'ASC').addOrderBy('v.id', 'ASC').take(50);
    const lotsQb = this.db.getRepository(InventoryLot).createQueryBuilder('lot')
      .innerJoinAndSelect('lot.item', 'item')
      .innerJoin('item.warehouse', 'warehouse')
      .where('warehouse.organization_id = :org AND item.is_active = :active', { org, active: true })
      .andWhere('lot.quantity > 0 AND lot.expiry_date IS NOT NULL AND lot.expiry_date < :cutoff', {
        cutoff: new Date(`${new Date(now.getTime() + 14 * 86400000).toISOString().slice(0, 10)}T23:59:59.999Z`),
      })
      .orderBy('lot.expiry_date', 'ASC').addOrderBy('lot.id', 'ASC').take(50);
    const stock = this.db
      .getRepository(InventoryItem)
      .createQueryBuilder('item')
      .innerJoin('item.warehouse', 'warehouse')
      .where('warehouse.organization_id = :org', { org })
      .andWhere('item.is_active = :active', { active: true })
      .andWhere(
        'item.reorder_point > 0 AND item.quantity_available <= item.reorder_point',
      )
      .orderBy('item.quantity_available', 'ASC')
      .addOrderBy('item.id', 'ASC')
      .take(50);
    const shipments = this.db
      .getRepository(Shipment)
      .createQueryBuilder('shipment')
      .where('shipment.organization_id = :org', { org })
      .andWhere('shipment.status NOT IN (:...closed)', {
        closed: ['delivered', 'returned', 'lost', 'cancelled'],
      })
      .andWhere('shipment.estimated_delivery < :now', { now })
      .orderBy('shipment.estimated_delivery', 'ASC')
      .addOrderBy('shipment.id', 'ASC')
      .take(50);
    const orders = this.db
      .getRepository(PurchaseOrder)
      .createQueryBuilder('po')
      .where('po.organization_id = :org', { org })
      .andWhere('po.status IN (:...active)', { active: ACTIVE_ORDERS })
      .andWhere(
        'COALESCE(po.expected_delivery_date, po.delivery_date) < :today',
        { today },
      )
      .orderBy('po.delivery_date', 'ASC')
      .addOrderBy('po.id', 'ASC')
      .take(50);
    const inbound = this.db
      .getRepository(InboundPlan)
      .createQueryBuilder('plan')
      .where(
        'plan.organization_id = :org AND plan.status IN (:...open) AND plan.expected_date < :today',
        { org, open: OPEN_INBOUND_STATUSES, today },
      )
      .orderBy('plan.expected_date', 'ASC')
      .addOrderBy('plan.id', 'ASC')
      .take(50);
    const returnsQb = this.db
      .getRepository(InboundReturn)
      .createQueryBuilder('ret')
      .where(
        'ret.organization_id = :org AND (ret.status IN (:...openRet) OR (ret.credit_status = :pendingClaim AND ret.status <> :cancelled))',
        {
          org,
          openRet: OPEN_RETURN_STATUSES,
          pendingClaim: 'pending_claim',
          cancelled: 'cancelled',
        },
      )
      .orderBy('ret.created_at', 'ASC')
      .take(50);
    const invoicesQb = this.db
      .getRepository(Invoice)
      .createQueryBuilder('inv')
      .where(
        'inv.organization_id = :org AND inv.status IN (:...invStatuses) AND inv.due_date < :today AND inv.amount_remaining > 0',
        {
          org,
          invStatuses: ['issued', 'sent', 'partial', 'overdue'],
          today,
        },
      )
      .orderBy('inv.due_date', 'ASC')
      .take(50);
    const stocktakesQb = this.db
      .getRepository(Stocktake)
      .createQueryBuilder('st')
      .where('st.organization_id = :org AND st.status = :submitted', {
        org,
        submitted: 'submitted',
      })
      .orderBy('st.updated_at', 'ASC')
      .take(50);
    const geoLeadsQb = this.db.getRepository(GeoLead)
      .createQueryBuilder('lead')
      .innerJoin(GeoListing, 'listing', 'CAST(listing.id AS TEXT) = lead.geo_listing_id')
      .where('listing.organization_id = :org', { org })
      .andWhere(`((lead.status = :newStatus AND
        (lead.qualification_status IS NULL OR lead.qualification_status = :followUp)) OR
        (lead.status = :followUp AND lead.follow_up_at <= :now))`, {
        newStatus: 'new', followUp: 'follow_up', now,
      })
      .orderBy('lead.created_at', 'ASC')
      .addOrderBy('lead.id', 'ASC')
      .take(50);
    const complianceQb = this.db.getRepository(ComplianceChecklist)
      .createQueryBuilder('c')
      .where('c.organization_id = :org AND c.status <> :completed AND c.due_date <= :horizon', {
        org, completed: 'completed', horizon: new Date(now.getTime() + 14 * 86400000),
      })
      .orderBy('c.due_date', 'ASC').addOrderBy('c.id', 'ASC').take(50);
    const incidentsQb = this.db.getRepository(ShipmentIncident)
      .createQueryBuilder('incident')
      .where('incident.organization_id = :org AND incident.status IN (:...active)', {
        org, active: ['open', 'investigating'],
      })
      .orderBy('incident.created_at', 'ASC').addOrderBy('incident.id', 'ASC').take(50);
    const disputesQb = this.db.getRepository(Dispute).createQueryBuilder('d')
      .where('(d.seller_org_id = :org AND (d.status = :open OR d.settlement_status = :pending)) OR ' +
        '(d.buyer_org_id = :org AND (d.status = :proposed OR d.settlement_status = :submitted))',
      { org, open: 'open', proposed: 'seller_responded', pending: 'pending', submitted: 'submitted' })
      .orderBy('d.updated_at', 'ASC').addOrderBy('d.id', 'ASC').take(50);
    const [
      [variantItems, variantTotal],
      [lotItems, lotTotal],
      [inventoryItems, stockTotal],
      [shipmentItems, shipmentTotal],
      [orderItems, orderTotal],
      [incomingItems, incomingTotal],
      [returnItems, returnTotal],
      [invoiceItems, invoiceTotal],
      [stocktakeItems, stocktakeTotal],
      [geoLeadItems, geoLeadTotal],
      [complianceItems, complianceTotal],
      [incidentItems, incidentTotal],
      [disputeItems, disputeTotal],
    ] = await Promise.all([
      variantStockQb.getManyAndCount(),
      lotsQb.getManyAndCount(),
      stock.getManyAndCount(),
      shipments.getManyAndCount(),
      orders.getManyAndCount(),
      inbound.getManyAndCount(),
      returnsQb.getManyAndCount(),
      invoicesQb.getManyAndCount(),
      stocktakesQb.getManyAndCount(),
      geoLeadsQb.getManyAndCount(),
      complianceQb.getManyAndCount(),
      incidentsQb.getManyAndCount(),
      disputesQb.getManyAndCount(),
    ]);
    const items = [
      ...await Promise.all(variantItems.map(item => this.variantStockSignal(item))),
      ...lotItems.map((item) => this.lotExpirySignal(item)),
      ...inventoryItems.map((item) => this.inventorySignal(item)),
      ...shipmentItems.map((item) => this.shipmentSignal(item)),
      ...orderItems.map((item) => this.orderSignal(item)),
      ...incomingItems.map((item) => this.inboundSignal(item)),
      ...returnItems.map((item) => this.returnSignal(item)),
      ...invoiceItems.map((item) => this.invoiceSignal(item)),
      ...stocktakeItems.map((item) => this.stocktakeSignal(item)),
      ...geoLeadItems.map((item) => this.geoLeadSignal(item)),
      ...complianceItems.map((item) => this.complianceSignal(item)),
      ...incidentItems.map((item) => this.incidentSignal(item)),
      ...disputeItems.map(item => this.disputeSignal(item, org, 'dispute_case')),
      ...disputeItems.map(item => this.disputeSignal(item, org, 'dispute_settlement')),
    ].filter((s): s is Signal => !!s);
    if (items.length) {
      const tasks = await this.base(actor)
        .andWhere('task.source_key IN (:...keys)', {
          keys: items.map(s => this.signalKey(s)),
        })
        .getMany();
      const byKey = new Map(tasks.map((task) => [task.source_key, task]));
      for (const item of items) {
        const task = byKey.get(this.signalKey(item));
        if (task) {
          item.task_id = task.id;
          item.task_status = task.status;
        }
      }
    }
    return {
      items,
      totals: {
        variant_stock: variantTotal,
        inventory_lot: lotTotal,
        inventory: stockTotal,
        shipment: shipmentTotal,
        purchase_order: orderTotal,
        inbound_plan: incomingTotal,
        inbound_return: returnTotal,
        invoice: invoiceTotal,
        stocktake: stocktakeTotal,
        geo_lead: geoLeadTotal,
        compliance_checklist: complianceTotal,
        shipment_incident: incidentTotal,
        dispute_cases_and_settlements: disputeTotal,
      },
      limit_per_category: 50,
      evaluated_at: now.toISOString(),
    };
  }
  async triage(actor: Actor, dto: SignalDto) {
    const item = await this.resource(actor, dto.resource_type, dto.resource_id);
    const signal =
      dto.resource_type === 'variant_stock'
        ? await this.variantStockSignal(item as ProductVariant)
      : dto.resource_type === 'dispute_case' || dto.resource_type === 'dispute_settlement'
        ? this.disputeSignal(item as Dispute, this.org(actor), dto.resource_type)
      : dto.resource_type === 'inventory_lot'
        ? this.lotExpirySignal(item as InventoryLot)
      : dto.resource_type === 'shipment_incident'
        ? this.incidentSignal(item as ShipmentIncident)
        : dto.resource_type === 'compliance_checklist'
        ? this.complianceSignal(item as ComplianceChecklist)
        : dto.resource_type === 'geo_lead'
        ? this.geoLeadSignal(item as GeoLead)
        : dto.resource_type === 'inventory'
        ? this.inventorySignal(item as InventoryItem)
        : dto.resource_type === 'shipment'
          ? this.shipmentSignal(item as Shipment)
          : dto.resource_type === 'inbound_plan'
            ? this.inboundSignal(item as InboundPlan)
            : dto.resource_type === 'inbound_return'
              ? this.returnSignal(item as InboundReturn)
              : dto.resource_type === 'invoice'
                ? this.invoiceSignal(item as Invoice)
                : dto.resource_type === 'stocktake'
                  ? this.stocktakeSignal(item as Stocktake)
                  : this.orderSignal(item as PurchaseOrder);
    if (!signal)
      throw new ConflictException(
        'This record no longer has an active exception. Refresh the exceptions list.',
      );
    return this.create(
      actor,
      {
        title: signal.title,
        description: signal.description,
        priority: signal.priority,
        due_at: signal.due_at.toISOString(),
        resource_type: signal.resource_type,
        resource_id: signal.resource_id,
      },
      this.signalKey(signal),
    );
  }
  async scorecards(actor: Actor, since?: string) {
    const from =
      since || new Date(Date.now() - 180 * 86400000).toISOString().slice(0, 10);
    const today = new Date().toISOString().slice(0, 10);
    if (from > today)
      throw new BadRequestException('Start date cannot be in the future');
    // Aggregate in SQL. Amounts remain grouped by currency; different currencies
    // are never silently summed into one spend figure.
    const rows = await this.db
      .getRepository(PurchaseOrder)
      .createQueryBuilder('po')
      .select('po.supplier_id', 'supplier_id')
      .addSelect('MAX(po.supplier_name)', 'supplier_name')
      .addSelect('po.currency', 'currency')
      .addSelect('COUNT(*)', 'orders')
      .addSelect(
        "SUM(CASE WHEN po.status = 'received' OR (po.status = 'closed' AND po.actual_delivery_date IS NOT NULL) THEN 1 ELSE 0 END)",
        'received',
      )
      .addSelect(
        "SUM(CASE WHEN po.status IN ('cancelled','rejected') THEN 1 ELSE 0 END)",
        'cancelled',
      )
      .addSelect(
        "SUM(CASE WHEN po.status NOT IN ('draft','pending_approval','cancelled','rejected') THEN po.total_amount ELSE 0 END)",
        'committed_amount',
      )
      .addSelect(
        'SUM(CASE WHEN po.actual_delivery_date IS NOT NULL AND COALESCE(po.expected_delivery_date, po.delivery_date) IS NOT NULL THEN 1 ELSE 0 END)',
        'delivery_samples',
      )
      .addSelect(
        'SUM(CASE WHEN po.actual_delivery_date <= COALESCE(po.expected_delivery_date, po.delivery_date) THEN 1 ELSE 0 END)',
        'on_time',
      )
      .addSelect(
        'SUM(CASE WHEN po.status IN (:...active) AND COALESCE(po.expected_delivery_date, po.delivery_date) < :today THEN 1 ELSE 0 END)',
        'overdue',
      )
      .setParameter('active', ACTIVE_ORDERS)
      .where(
        'po.organization_id = :org AND po.created_at >= :from AND po.supplier_id IS NOT NULL',
        { org: this.org(actor), from, today },
      )
      .groupBy('po.supplier_id')
      .addGroupBy('po.currency')
      .orderBy('COUNT(*)', 'DESC')
      .addOrderBy('po.supplier_id', 'ASC')
      .getRawMany();
    const qualityRows = await this.db
      .getRepository(InboundReceipt)
      .createQueryBuilder('receipt')
      .innerJoin(InboundPlan, 'incoming', 'incoming.id = receipt.plan_id')
      .innerJoin(
        PurchaseOrder,
        'quality_po',
        'quality_po.id = incoming.purchase_order_id',
      )
      .select('quality_po.supplier_id', 'supplier_id')
      .addSelect('quality_po.currency', 'currency')
      .addSelect('COUNT(receipt.id)', 'receipt_samples')
      .addSelect(
        'SUM(CASE WHEN receipt.rejected_quantity > 0 THEN 1 ELSE 0 END)',
        'rejected_deliveries',
      )
      .where(
        'CAST(quality_po.organization_id AS text) = :qualityOrg AND CAST(receipt.organization_id AS text) = :qualityOrg AND quality_po.created_at >= :qualityFrom AND quality_po.supplier_id IS NOT NULL',
        { qualityOrg: this.org(actor), qualityFrom: from },
      )
      .groupBy('quality_po.supplier_id')
      .addGroupBy('quality_po.currency')
      .getRawMany();
    const quality = new Map(
      qualityRows.map((row) => [
        JSON.stringify([row.supplier_id, row.currency]),
        {
          receipt_samples: Number(row.receipt_samples),
          rejected_deliveries: Number(row.rejected_deliveries),
        },
      ]),
    );
    const returnRows = await this.db
      .getRepository(InboundReturn)
      .createQueryBuilder('ret')
      .innerJoin(
        PurchaseOrder,
        'ret_po',
        'ret_po.id = ret.purchase_order_id',
      )
      .select('ret_po.supplier_id', 'supplier_id')
      .addSelect('ret_po.currency', 'currency')
      .addSelect('COUNT(ret.id)', 'return_count')
      .addSelect(
        "SUM(CASE WHEN ret.credit_status = 'pending_claim' THEN 1 ELSE 0 END)",
        'pending_return_claims',
      )
      .where(
        'CAST(ret_po.organization_id AS text) = :retOrg AND CAST(ret.organization_id AS text) = :retOrg AND ret_po.created_at >= :retFrom AND ret_po.supplier_id IS NOT NULL AND ret.status IN (:...activeRet)',
        {
          retOrg: this.org(actor),
          retFrom: from,
          activeRet: ACTIVE_RETURN_STATUSES,
        },
      )
      .groupBy('ret_po.supplier_id')
      .addGroupBy('ret_po.currency')
      .getRawMany();
    const returnsMap = new Map(
      returnRows.map((row) => [
        JSON.stringify([row.supplier_id, row.currency]),
        {
          return_count: Number(row.return_count),
          pending_return_claims: Number(row.pending_return_claims),
        },
      ]),
    );
    return {
      since: from,
      evaluated_at: new Date().toISOString(),
      items: rows.map((row) => ({
        ...row,
        ...(quality.get(JSON.stringify([row.supplier_id, row.currency])) || {
          receipt_samples: 0,
          rejected_deliveries: 0,
        }),
        ...(returnsMap.get(JSON.stringify([row.supplier_id, row.currency])) || {
          return_count: 0,
          pending_return_claims: 0,
        }),
        orders: Number(row.orders),
        received: Number(row.received),
        cancelled: Number(row.cancelled),
        overdue: Number(row.overdue),
        delivery_samples: Number(row.delivery_samples),
        on_time: Number(row.on_time),
        on_time_percent: Number(row.delivery_samples)
          ? Math.round(
              (Number(row.on_time) / Number(row.delivery_samples)) * 100,
            )
          : null,
      })),
    };
  }

  async bulkUpdate(actor: Actor, dto: BulkUpdateTasksDto) {
    if (!MANAGERS.has(actor.role)) {
      throw new ForbiddenException(
        'Only workspace operations managers may run bulk task updates',
      );
    }
    if (!dto.task_ids?.length) {
      throw new BadRequestException('Select at least one task');
    }
    if (
      dto.status === undefined &&
      dto.priority === undefined &&
      dto.assignee_id === undefined
    ) {
      throw new BadRequestException(
        'Provide status, priority or assignee_id to update',
      );
    }
    const updated: string[] = [];
    const skipped: Array<{ id: string; reason: string }> = [];
    const staged: StagedNotifications[] = [];
    await this.db.transaction(async (manager) => {
      await this.lockWorkspace(actor, manager);
      if (dto.assignee_id !== undefined) {
        await this.validateAssignee(actor, dto.assignee_id, manager);
      }
      for (const taskId of dto.task_ids) {
        const current = await this.base(actor, manager)
          .andWhere('task.id = :id', { id: taskId })
          .getOne();
        if (!current) {
          skipped.push({ id: taskId, reason: 'Not found in workspace' });
          continue;
        }
        if (
          TERMINAL.includes(current.status) &&
          dto.status !== 'todo'
        ) {
          skipped.push({ id: taskId, reason: `Task is already ${current.status}` });
          continue;
        }
        if (
          dto.status &&
          dto.status !== current.status &&
          !TRANSITIONS[current.status].includes(dto.status)
        ) {
          skipped.push({
            id: taskId,
            reason: `Cannot transition from ${current.status} to ${dto.status}`,
          });
          continue;
        }
        if (dto.status === 'done') {
          if (current.checklist?.some((item) => !item.done)) {
            skipped.push({
              id: taskId,
              reason: 'Checklist items remain incomplete',
            });
            continue;
          }
          if (current.blocked_by_id) {
            const dep = await this.base(actor, manager)
              .andWhere('task.id = :depId', { depId: current.blocked_by_id })
              .getOne();
            if (dep && dep.status !== 'done') {
              skipped.push({ id: taskId, reason: 'Prerequisite task incomplete' });
              continue;
            }
          }
        }
        const changes: Record<string, unknown> = {};
        if (dto.status !== undefined && dto.status !== current.status) {
          changes.status = { before: current.status, after: dto.status };
        }
        if (dto.priority !== undefined && dto.priority !== current.priority) {
          changes.priority = { before: current.priority, after: dto.priority };
        }
        if (
          dto.assignee_id !== undefined &&
          dto.assignee_id !== current.assignee_id
        ) {
          changes.assignee_id = {
            before: current.assignee_id,
            after: dto.assignee_id,
          };
        }
        if (!Object.keys(changes).length) {
          skipped.push({ id: taskId, reason: 'No changes needed' });
          continue;
        }
        await manager.getRepository(OperationTask).update(
          { id: current.id, organization_id: this.org(actor), version: current.version },
          {
            ...(dto.status !== undefined ? { status: dto.status } : {}),
            ...(dto.priority !== undefined ? { priority: dto.priority } : {}),
            ...(dto.assignee_id !== undefined
              ? { assignee_id: dto.assignee_id, overdue_notified_at: null }
              : {}),
            ...(dto.status === 'done'
              ? { completed_at: new Date() }
              : dto.status !== undefined
                ? { completed_at: null }
                : {}),
            version: current.version + 1,
          },
        );
        await manager
          .getRepository(OperationTaskEvent)
          .save(
            this.event(
              actor,
              current.id,
              'updated',
              `Bulk updated ${Object.keys(changes).join(', ')}`,
              changes,
            ),
          );
        if ('assignee_id' in changes && dto.assignee_id) {
          const notification = await this.notifyAssignment(manager, actor,
            { ...current, assignee_id: dto.assignee_id }, current.assignee_id);
          if (notification) staged.push(notification);
        }
        updated.push(current.id);
      }
    });
    if (staged.length) await this.notifications.publishStaged(staged);
    return { updated_count: updated.length, updated, skipped };
  }

  async exportTasksCsv(actor: Actor, query: TaskQueryDto) {
    const limit = 10_000;
    const rows = await this.filtered(actor, query)
      .orderBy('task.created_at', 'DESC')
      .addOrderBy('task.id', 'DESC')
      .take(limit + 1)
      .getMany();
    const truncated = rows.length > limit;
    const data = rows.slice(0, limit);
    const content = serializeCsv(
      [
        { header: 'Title', key: 'title' },
        { header: 'Status', key: 'status' },
        { header: 'Priority', key: 'priority' },
        { header: 'Assignee ID', key: 'assignee_id' },
        { header: 'Resource Type', key: 'resource_type' },
        { header: 'Resource ID', key: 'resource_id' },
        { header: 'Due At', key: 'due_at' },
        { header: 'Completed At', key: 'completed_at' },
        {
          header: 'Checklist Done',
          key: (t) => {
            const list = Array.isArray(t.checklist) ? t.checklist : [];
            return `${list.filter((c: any) => c?.done).length}/${list.length}`;
          },
        },
        { header: 'Description', key: 'description' },
        { header: 'Created At', key: 'created_at' },
      ],
      data as unknown as Record<string, unknown>[],
    );
    return {
      filename: csvFilename('operations-tasks'),
      content,
      count: data.length,
      truncated,
    };
  }
}
