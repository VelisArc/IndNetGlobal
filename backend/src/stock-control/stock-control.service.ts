import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Brackets, DataSource, EntityManager, In } from 'typeorm';
import { csvFilename, serializeCsv } from '../utils/csv.util';
import {
  Stocktake,
  StocktakeEvent,
  StocktakeLine,
} from './entities/stocktake.entity';
import {
  CreateStocktakeDto,
  DecisionDto,
  PlanQueryDto,
  RebaseDto,
  SaveCountsDto,
  StocktakeQueryDto,
} from './dto';
import {
  InventoryAdjustment,
  InventoryItem,
  InventoryMovement,
  Warehouse,
} from '../inventory/entities';
import { OperationsService } from '../operations/operations.service';
import {
  stockUnits as scaled,
  stockQuantity as quantity,
} from '../utils/quantity.util';

interface Actor {
  id: string;
  organization_id: string;
  role: string;
  first_name?: string;
  last_name?: string;
}
const WRITE = new Set([
  'owner',
  'super_admin',
  'workspace_owner',
  'org_admin',
  'procurement_manager',
]);
const REVIEW = new Set([
  'owner',
  'super_admin',
  'workspace_owner',
  'org_admin',
  'approver',
]);
const ceilQuantity = (value: number) =>
  Math.ceil(value * 10000 - 0.0000001) / 10000;

@Injectable()
export class StockControlService {
  constructor(
    private readonly db: DataSource,
    private readonly operations: OperationsService,
  ) {}
  private org(actor: Actor) {
    if (!actor.organization_id)
      throw new ForbiddenException('Workspace required');
    return actor.organization_id;
  }
  private async warehouse(actor: Actor, id: string, manager = this.db.manager) {
    const warehouse = await manager
      .getRepository(Warehouse)
      .findOne({ where: { id, organization_id: this.org(actor) } });
    if (!warehouse) throw new NotFoundException('Warehouse not found');
    return warehouse;
  }
  private async session(
    actor: Actor,
    id: string,
    manager = this.db.manager,
    lock = false,
  ) {
    const query = manager
      .getRepository(Stocktake)
      .createQueryBuilder('session')
      .where('session.id = :id AND session.organization_id = :org', {
        id,
        org: this.org(actor),
      });
    if (lock && this.db.options.type === 'postgres')
      query.setLock('pessimistic_write');
    const session = await query.getOne();
    if (!session) throw new NotFoundException('Stocktake not found');
    return session;
  }
  private lines(session: Stocktake, manager = this.db.manager) {
    return manager.getRepository(StocktakeLine).find({
      where: {
        stocktake_id: session.id,
        organization_id: session.organization_id,
      },
      order: { sku: 'ASC', id: 'ASC' },
    });
  }
  private event(
    actor: Actor,
    session: Stocktake,
    kind: string,
    message: string,
    metadata?: Record<string, unknown>,
  ) {
    return {
      organization_id: this.org(actor),
      stocktake_id: session.id,
      actor_id: actor.id,
      actor_name:
        `${actor.first_name || ''} ${actor.last_name || ''}`
          .trim()
          .slice(0, 200) || 'Workspace member',
      kind,
      message,
      metadata: metadata || null,
    };
  }
  private checkVersion(session: Stocktake, version: number) {
    if (session.version !== version)
      throw new ConflictException(
        'This stocktake changed. Refresh it before saving.',
      );
  }
  private async currentItems(
    session: Stocktake,
    lines: StocktakeLine[],
    manager = this.db.manager,
    lock = false,
  ) {
    const query = manager
      .getRepository(InventoryItem)
      .createQueryBuilder('item')
      .where('item.id IN (:...ids) AND item.warehouse_id = :warehouse', {
        ids: lines.map((line) => line.item_id),
        warehouse: session.warehouse_id,
      })
      .orderBy('item.id', 'ASC');
    if (lock && this.db.options.type === 'postgres')
      query.setLock('pessimistic_write');
    const items = await query.getMany();
    return new Map(items.map((item) => [item.id, item]));
  }
  private changed(lines: StocktakeLine[], items: Map<string, InventoryItem>) {
    return lines
      .filter(
        (line) =>
          !items.get(line.item_id)?.is_active ||
          Number(items.get(line.item_id)?.version) !== line.baseline_version,
      )
      .map((line) => line.id);
  }
  private requireStable(
    lines: StocktakeLine[],
    items: Map<string, InventoryItem>,
  ) {
    const changed = this.changed(lines, items);
    if (changed.length)
      throw new ConflictException({
        message:
          'Stock changed after the snapshot. Return to counting, refresh the affected snapshots and recount those items.',
        changed_line_ids: changed,
      });
  }
  private async advance(
    manager: EntityManager,
    session: Stocktake,
    fields: Partial<Stocktake>,
    actor: Actor,
    kind: string,
    message: string,
    metadata?: Record<string, unknown>,
  ) {
    const result = await manager.getRepository(Stocktake).update(
      {
        id: session.id,
        organization_id: session.organization_id,
        version: session.version,
      },
      { ...fields, version: session.version + 1 },
    );
    if (result.affected !== 1)
      throw new ConflictException(
        'This stocktake changed. Refresh it before saving.',
      );
    await manager
      .getRepository(StocktakeEvent)
      .save(this.event(actor, session, kind, message, metadata));
  }
  async list(actor: Actor, q: StocktakeQueryDto) {
    const query = this.db
      .getRepository(Stocktake)
      .createQueryBuilder('session')
      .where('session.organization_id = :org', { org: this.org(actor) });
    if (q.status)
      query.andWhere('session.status = :status', { status: q.status });
    if (q.warehouse_id)
      query.andWhere('session.warehouse_id = :warehouse', {
        warehouse: q.warehouse_id,
      });
    const [items, total] = await query
      .orderBy('session.created_at', 'DESC')
      .addOrderBy('session.id', 'DESC')
      .skip((q.page - 1) * q.limit)
      .take(q.limit)
      .getManyAndCount();
    return { items, total, page: q.page, pages: Math.ceil(total / q.limit) };
  }
  async summary(actor: Actor) {
    const rows = await this.db
      .getRepository(Stocktake)
      .createQueryBuilder('session')
      .select('session.status', 'status')
      .addSelect('COUNT(*)', 'count')
      .where('session.organization_id = :org', { org: this.org(actor) })
      .groupBy('session.status')
      .getRawMany();
    return Object.fromEntries(
      rows.map((row) => [row.status, Number(row.count)]),
    );
  }
  async warehouses(actor: Actor) {
    return this.db.getRepository(Warehouse).find({
      where: { organization_id: this.org(actor), status: 'active' },
      select: ['id', 'name', 'code'],
      order: { name: 'ASC' },
    });
  }
  async create(actor: Actor, dto: CreateStocktakeDto) {
    const result = await this.db.transaction(async (manager) => {
      const warehouse = await this.warehouse(actor, dto.warehouse_id, manager);
      const query = manager
        .getRepository(InventoryItem)
        .createQueryBuilder('item')
        .where('item.warehouse_id = :id AND item.is_active = :active', {
          id: warehouse.id,
          active: true,
        })
        .orderBy('item.id', 'ASC');
      if (dto.item_ids)
        query.andWhere('item.id IN (:...ids)', { ids: dto.item_ids });
      const total = await query.getCount();
      if (total === 0)
        throw new BadRequestException(
          'Select a warehouse with active inventory items',
        );
      if (total > 500)
        throw new BadRequestException(
          'A stocktake supports at most 500 items. Use item_ids to select a smaller scope.',
        );
      if (dto.item_ids && total !== dto.item_ids.length)
        throw new BadRequestException(
          'Every selected item must be active and belong to this warehouse',
        );
      if (this.db.options.type === 'postgres')
        query.setLock('pessimistic_read');
      const items = await query.getMany();
      const repo = manager.getRepository(Stocktake);
      const session = await repo.save(
        repo.create({
          organization_id: this.org(actor),
          warehouse_id: warehouse.id,
          warehouse_name: warehouse.name,
          title: dto.title,
          notes: dto.notes || '',
          created_by: actor.id,
        }),
      );
      await manager.getRepository(StocktakeLine).save(
        items.map((item) => ({
          organization_id: session.organization_id,
          stocktake_id: session.id,
          item_id: item.id,
          sku: item.sku,
          name: item.name,
          unit: item.unit_of_measure,
          baseline_quantity: item.quantity_on_hand,
          baseline_version: Number(item.version),
        })),
      );
      await manager
        .getRepository(StocktakeEvent)
        .save(
          this.event(
            actor,
            session,
            'created',
            `Created a blind stocktake for ${items.length} inventory items`,
          ),
        );
      return session;
    });
    return this.detail(actor, result.id);
  }
  async detail(actor: Actor, id: string) {
    const session = await this.session(actor, id);
    const lines = await this.lines(session);
    const live = ['counting', 'submitted'].includes(session.status)
      ? await this.currentItems(session, lines)
      : null;
    const changed = new Set(live ? this.changed(lines, live) : []);
    const blind = session.status === 'counting';
    const varianceItems = lines.filter(
      (line) =>
        line.counted_quantity !== null &&
        scaled(line.counted_quantity) !== scaled(line.baseline_quantity),
    );
    return {
      ...session,
      blind,
      can_count: WRITE.has(actor.role) && session.status === 'counting',
      can_review:
        REVIEW.has(actor.role) &&
        session.status === 'submitted' &&
        session.submitted_by !== actor.id &&
        !lines.some((line) => line.counted_by === actor.id),
      can_reopen: WRITE.has(actor.role) && session.status === 'rejected',
      can_cancel:
        WRITE.has(actor.role) &&
        ['counting', 'submitted'].includes(session.status) &&
        (session.created_by === actor.id || REVIEW.has(actor.role)),
      summary: {
        total: lines.length,
        counted: lines.filter((line) => line.counted_quantity !== null).length,
        changed: changed.size,
        variance_items: blind ? null : varianceItems.length,
      },
      lines: lines.map((line) => {
        const { baseline_quantity, baseline_version, ...visible } = line;
        return {
          ...visible,
          stock_changed: changed.has(line.id),
          ...(!blind
            ? {
                baseline_quantity,
                variance:
                  line.counted_quantity === null
                    ? null
                    : quantity(
                        scaled(line.counted_quantity) -
                          scaled(baseline_quantity),
                      ),
              }
            : {}),
        };
      }),
    };
  }
  async saveCounts(actor: Actor, id: string, dto: SaveCountsDto) {
    await this.db.transaction(async (manager) => {
      const session = await this.session(actor, id, manager, true);
      this.checkVersion(session, dto.version);
      if (session.status !== 'counting')
        throw new ConflictException('Counts can only be edited while counting');
      const lines = await this.lines(session, manager);
      const byId = new Map(lines.map((line) => [line.id, line]));
      for (const update of dto.lines) {
        const line = byId.get(update.id);
        if (!line) throw new NotFoundException('Count line not found');
        await manager.getRepository(StocktakeLine).update(line.id, {
          counted_quantity: update.counted_quantity,
          counted_by: actor.id,
          counted_at: new Date(),
          notes: update.notes ?? line.notes,
        });
      }
      await this.advance(
        manager,
        session,
        {},
        actor,
        'counted',
        `Recorded ${dto.lines.length} physical counts`,
        { line_ids: dto.lines.map((line) => line.id) },
      );
    });
    return this.detail(actor, id);
  }
  async rebase(actor: Actor, id: string, dto: RebaseDto) {
    await this.db.transaction(async (manager) => {
      const session = await this.session(actor, id, manager, true);
      this.checkVersion(session, dto.version);
      if (session.status !== 'counting')
        throw new ConflictException(
          'Return to counting before refreshing a snapshot',
        );
      const lines = (await this.lines(session, manager)).filter((line) =>
        dto.line_ids.includes(line.id),
      );
      if (lines.length !== dto.line_ids.length)
        throw new NotFoundException('Count line not found');
      const current = await this.currentItems(session, lines, manager, true);
      for (const line of lines) {
        const item = current.get(line.item_id);
        if (!item?.is_active)
          throw new ConflictException(
            'A scoped item was removed or deactivated. Cancel this session and create a new scope.',
          );
        await manager.getRepository(StocktakeLine).update(line.id, {
          baseline_quantity: item.quantity_on_hand,
          baseline_version: item.version,
          counted_quantity: null,
          counted_by: null,
          counted_at: null,
          notes: '',
        });
      }
      await this.advance(
        manager,
        session,
        {},
        actor,
        'rebased',
        `Refreshed ${lines.length} snapshots; those items require a new physical count`,
        { line_ids: dto.line_ids },
      );
    });
    return this.detail(actor, id);
  }
  async submit(actor: Actor, id: string, version: number) {
    await this.db.transaction(async (manager) => {
      const session = await this.session(actor, id, manager, true);
      this.checkVersion(session, version);
      if (session.status !== 'counting')
        throw new ConflictException('Only a counting session can be submitted');
      const lines = await this.lines(session, manager);
      if (lines.some((line) => line.counted_quantity === null))
        throw new BadRequestException(
          'Every scoped item needs a physical count',
        );
      this.requireStable(
        lines,
        await this.currentItems(session, lines, manager, true),
      );
      await this.advance(
        manager,
        session,
        {
          status: 'submitted',
          submitted_by: actor.id,
          submitted_at: new Date(),
          review_notes: null,
          reviewed_by: null,
          reviewed_at: null,
        },
        actor,
        'submitted',
        'Submitted counts for independent review',
      );
    });
    return this.detail(actor, id);
  }
  async decide(actor: Actor, id: string, dto: DecisionDto, apply: boolean) {
    if (!REVIEW.has(actor.role))
      throw new ForbiddenException('Stocktake reviewer role required');
    await this.db.transaction(async (manager) => {
      const session = await this.session(actor, id, manager, true);
      if (apply && session.status === 'applied') return; // Idempotent replay.
      this.checkVersion(session, dto.version);
      if (session.status !== 'submitted')
        throw new ConflictException('Only submitted counts can be reviewed');
      const lines = await this.lines(session, manager);
      if (
        session.submitted_by === actor.id ||
        lines.some((line) => line.counted_by === actor.id)
      )
        throw new ForbiddenException(
          'An independent reviewer who did not enter or submit counts must review this stocktake',
        );
      let adjustmentId: string = null;
      if (apply) {
        const items = await this.currentItems(session, lines, manager, true);
        this.requireStable(lines, items);
        const changes: Array<{
          item_id: string;
          quantity_change: number;
          reason: string;
        }> = [];
        for (const line of lines) {
          if (line.counted_quantity === null)
            throw new BadRequestException('A physical count is missing');
          const item = items.get(line.item_id);
          if (scaled(line.counted_quantity) < scaled(item.quantity_reserved))
            throw new ConflictException(
              `Count for ${line.sku} is below reserved stock. Resolve reservations before applying the count.`,
            );
          const delta = quantity(
            scaled(line.counted_quantity) - scaled(line.baseline_quantity),
          );
          if (delta === 0) continue;
          const available = quantity(
            scaled(line.counted_quantity) - scaled(item.quantity_reserved),
          );
          const update = await manager.getRepository(InventoryItem).update(
            {
              id: item.id,
              warehouse_id: session.warehouse_id,
              version: line.baseline_version,
            },
            {
              quantity_on_hand: Number(line.counted_quantity),
              quantity_available: available,
              status:
                Number(line.counted_quantity) <= 0
                  ? 'out_of_stock'
                  : available <= Number(item.reorder_point)
                    ? 'low_stock'
                    : 'in_stock',
            },
          );
          if (update.affected !== 1)
            throw new ConflictException(
              'Stock changed during reconciliation. No changes were applied.',
            );
          changes.push({
            item_id: item.id,
            quantity_change: delta,
            reason: dto.reason,
          });
          await manager.getRepository(InventoryMovement).save({
            item_id: item.id,
            warehouse_id: session.warehouse_id,
            movement_type: 'adjustment',
            quantity: delta,
            reference: session.id,
            reference_type: 'stocktake',
            notes: dto.reason,
            performed_by: actor.id,
            status: 'completed',
          });
        }
        if (changes.length) {
          const adjustment = await manager
            .getRepository(InventoryAdjustment)
            .save({
              warehouse_id: session.warehouse_id,
              adjustments: changes,
              reason: `Stocktake: ${session.title}`.slice(0, 200),
              adjustment_type: 'cycle_count',
              performed_by: actor.id,
              status: 'applied',
              notes: dto.reason,
            });
          adjustmentId = adjustment.id;
        }
      }
      await this.advance(
        manager,
        session,
        {
          status: apply ? 'applied' : 'rejected',
          reviewed_by: actor.id,
          reviewed_at: new Date(),
          review_notes: dto.reason,
          adjustment_id: adjustmentId,
        },
        actor,
        apply ? 'applied' : 'rejected',
        apply
          ? 'Approved and atomically reconciled physical stock'
          : 'Returned counts for correction',
        { reason: dto.reason, adjustment_id: adjustmentId },
      );
    });
    return this.detail(actor, id);
  }
  async reopen(actor: Actor, id: string, version: number) {
    await this.db.transaction(async (manager) => {
      const session = await this.session(actor, id, manager, true);
      this.checkVersion(session, version);
      if (session.status !== 'rejected')
        throw new ConflictException('Only rejected sessions may be reopened');
      await this.advance(
        manager,
        session,
        { status: 'counting', submitted_by: null, submitted_at: null },
        actor,
        'reopened',
        'Reopened for corrections and recounting',
      );
    });
    return this.detail(actor, id);
  }
  async cancel(actor: Actor, id: string, dto: DecisionDto) {
    await this.db.transaction(async (manager) => {
      const session = await this.session(actor, id, manager, true);
      this.checkVersion(session, dto.version);
      if (!['counting', 'submitted'].includes(session.status))
        throw new ConflictException('This stocktake cannot be cancelled');
      if (session.created_by !== actor.id && !REVIEW.has(actor.role))
        throw new ForbiddenException(
          'Only the creator or an administrator may cancel this session',
        );
      await this.advance(
        manager,
        session,
        { status: 'cancelled', review_notes: dto.reason },
        actor,
        'cancelled',
        'Stocktake cancelled without changing stock',
        { reason: dto.reason },
      );
    });
    return this.detail(actor, id);
  }
  async events(actor: Actor, id: string, page = 1) {
    const session = await this.session(actor, id);
    const [items, total] = await this.db
      .getRepository(StocktakeEvent)
      .findAndCount({
        where: { stocktake_id: id, organization_id: session.organization_id },
        order: { created_at: 'DESC', id: 'DESC' },
        skip: (page - 1) * 30,
        take: 30,
      });
    return { items, total, page, pages: Math.ceil(total / 30) };
  }
  async followUp(actor: Actor, id: string) {
    const session = await this.session(actor, id);
    if (!['submitted', 'rejected', 'applied'].includes(session.status))
      throw new ConflictException(
        'Submit counts before creating a variance follow-up',
      );
    const variances = (await this.lines(session)).filter(
      (line) =>
        line.counted_quantity !== null &&
        scaled(line.counted_quantity) !== scaled(line.baseline_quantity),
    );
    if (!variances.length)
      throw new BadRequestException('This stocktake has no recorded variances');
    return this.operations.create(
      actor,
      {
        title: `Investigate stocktake variances: ${session.title}`.slice(
          0,
          200,
        ),
        description: `${variances.length} item(s) differed from the snapshot in ${session.warehouse_name}. Review the count report and investigate causes before changing procedures.`,
        priority: 'high',
        resource_type: 'stocktake',
        resource_id: session.id,
      },
      `stocktake:${session.id}`,
    );
  }
  async plan(actor: Actor, q: PlanQueryDto, itemId?: string) {
    if (q.target_days < q.lead_days + q.safety_days)
      throw new BadRequestException(
        'Target coverage must be at least lead time plus safety days',
      );
    const warehouseIds = q.warehouse_id
      ? [(await this.warehouse(actor, q.warehouse_id)).id]
      : (await this.warehouses(actor)).map((warehouse) => warehouse.id);
    const now = new Date();
    const from = new Date(now.getTime() - q.history_days * 86400000);
    if (!warehouseIds.length)
      return {
        items: [],
        total: 0,
        pages: 0,
        page: q.page,
        history_from: from.toISOString(),
        evaluated_at: now.toISOString(),
      };
    const query = this.db
      .getRepository(InventoryItem)
      .createQueryBuilder('item')
      .where(
        'item.warehouse_id IN (:...warehouseIds) AND item.is_active = :active',
        { warehouseIds, active: true },
      );
    if (itemId) query.andWhere('item.id = :itemId', { itemId });
    if (q.q?.trim())
      query.andWhere(
        new Brackets((b) =>
          b
            .where('LOWER(item.sku) LIKE :q')
            .orWhere('LOWER(item.name) LIKE :q'),
        ),
        { q: `%${q.q.trim().toLowerCase()}%` },
      );
    const [items, total] = await query
      .orderBy('item.sku', 'ASC')
      .addOrderBy('item.id', 'ASC')
      .skip(itemId ? 0 : (q.page - 1) * q.limit)
      .take(itemId ? 1 : q.limit)
      .getManyAndCount();
    const demandRows = items.length
      ? await this.db
          .getRepository(InventoryMovement)
          .createQueryBuilder('movement')
          .select('movement.item_id', 'item_id')
          .addSelect('SUM(movement.quantity)', 'issued')
          .addSelect('COUNT(*)', 'samples')
          .where(
            'movement.item_id IN (:...itemIds) AND movement.warehouse_id IN (:...warehouseIds)',
            { itemIds: items.map((item) => item.id), warehouseIds },
          )
          .andWhere(
            'movement.movement_type = :type AND movement.status = :status AND movement.created_at >= :from AND movement.created_at <= :now',
            { type: 'out', status: 'completed', from, now },
          )
          .groupBy('movement.item_id')
          .getRawMany()
      : [];
    const demand = new Map(demandRows.map((row) => [String(row.item_id), row]));
    return {
      total,
      page: q.page,
      pages: Math.ceil(total / q.limit),
      history_from: from.toISOString(),
      evaluated_at: now.toISOString(),
      assumptions: {
        history_days: q.history_days,
        lead_days: q.lead_days,
        safety_days: q.safety_days,
        target_days: q.target_days,
      },
      items: items.map((item) => {
        const observed = demand.get(item.id);
        const daily = Number(observed?.issued || 0) / q.history_days;
        const available = Number(item.quantity_available);
        const onOrder = Number(item.quantity_on_order);
        const position = available + onOrder;
        const threshold = Math.max(
          Number(item.reorder_point),
          daily * (q.lead_days + q.safety_days),
        );
        const target = Math.max(threshold, daily * q.target_days);
        const suggested =
          position <= threshold
            ? ceilQuantity(
                Math.max(Number(item.reorder_quantity), target - position, 0),
              )
            : 0;
        return {
          id: item.id,
          warehouse_id: item.warehouse_id,
          sku: item.sku,
          name: item.name,
          unit: item.unit_of_measure,
          available,
          on_order: onOrder,
          inventory_position: position,
          issued_in_window: Number(observed?.issued || 0),
          movement_samples: Number(observed?.samples || 0),
          average_daily_issue: ceilQuantity(daily),
          coverage_days:
            daily > 0
              ? Math.max(0, Math.round((available / daily) * 10) / 10)
              : null,
          reorder_threshold: ceilQuantity(threshold),
          target_quantity: ceilQuantity(target),
          suggested_quantity: suggested,
          needs_reorder: suggested > 0,
          coverage_below_lead_time:
            daily > 0 && available / daily < q.lead_days,
          no_demand_history: daily === 0,
        };
      }),
    };
  }
  /** Export the filtered planner in bounded batches using the same calculations as the UI. */
  async exportPlan(actor: Actor, q: PlanQueryDto) {
    const limit = 100;
    const cap = 10_000;
    const rows: Record<string, unknown>[] = [];
    let total = 0;
    let evaluatedAt = '';
    for (let page = 1; page <= cap / limit; page++) {
      const result = await this.plan(actor, { ...q, page, limit });
      if (page === 1) evaluatedAt = result.evaluated_at;
      total = Math.max(total, result.total);
      rows.push(...result.items.map((row) => ({
        ...row, history_days: q.history_days, lead_days: q.lead_days,
        safety_days: q.safety_days, target_days: q.target_days, evaluated_at: result.evaluated_at,
      })));
      if (result.items.length < limit || page * limit >= result.total) break;
    }
    const columns = [
      ['Warehouse ID', 'warehouse_id'], ['SKU', 'sku'], ['Item', 'name'], ['Unit', 'unit'],
      ['Available', 'available'], ['On order', 'on_order'], ['Inventory position', 'inventory_position'],
      ['Window issues', 'issued_in_window'], ['Issue movements', 'movement_samples'],
      ['Daily issues', 'average_daily_issue'], ['Coverage days', 'coverage_days'],
      ['Reorder threshold', 'reorder_threshold'], ['Target quantity', 'target_quantity'],
      ['Suggested quantity', 'suggested_quantity'], ['History days', 'history_days'],
      ['Lead days', 'lead_days'], ['Safety days', 'safety_days'], ['Target days', 'target_days'],
      ['Evaluated at', 'evaluated_at'],
    ].map(([header, key]) => ({ header, key }));
    return {
      filename: csvFilename('replenishment-plan'), content: serializeCsv(columns, rows),
      count: rows.length, truncated: total > cap, evaluated_at: evaluatedAt,
    };
  }

  async replenishFollowUp(actor: Actor, id: string, q: PlanQueryDto) {
    const row = (await this.plan(actor, q, id)).items[0];
    if (!row) throw new NotFoundException('Inventory item not found');
    if (!row.needs_reorder)
      throw new ConflictException(
        'This item no longer needs replenishment under the selected assumptions',
      );
    return this.operations.create(
      actor,
      {
        title: `Plan replenishment: ${row.sku}`.slice(0, 200),
        description: `${row.name}: suggested ${row.suggested_quantity} ${row.unit || 'units'}. Available ${row.available}; recorded on order ${row.on_order}; ${q.history_days}-day observed issue ${row.issued_in_window}. Assumptions: lead time ${q.lead_days} days, safety ${q.safety_days} days, target coverage ${q.target_days} days. Validate supplier availability and incoming delivery dates before ordering.`,
        priority: row.coverage_below_lead_time ? 'high' : 'normal',
        resource_type: 'inventory',
        resource_id: id,
      },
      `replenishment:${id}`,
    );
  }
}
