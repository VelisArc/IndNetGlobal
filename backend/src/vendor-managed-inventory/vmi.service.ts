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
  optionalDate,
  optionalUuid,
  parseBoundedInt,
  pickDefined,
  requireEnum,
  requireFields,
  requireNumber,
  requireString,
  requireUuid,
} from '../utils/validation.util';
import { WebhooksService } from '../webhooks/webhooks.service';
import {
  VMI_AGREEMENT_STATUSES,
  VMI_CONSUMPTION_SOURCES,
  VMI_OWNERSHIP_MODELS,
  VMI_SETTLEMENT_STATUSES,
  VMI_SETTLEMENT_TRANSITIONS,
  VMI_SIGNAL_REASONS,
  VMI_SIGNAL_STATUSES,
  VMI_SIGNAL_TRANSITIONS,
  VmiAgreement,
  VmiAgreementStatus,
  VmiConsumptionEvent,
  VmiConsumptionSource,
  VmiReplenishmentSignal,
  VmiSettlement,
  VmiSettlementStatus,
  VmiSignalStatus,
  VmiStockMovement,
  VmiStockPool,
} from './entities';
import {
  consumptionVelocity,
  replenishmentSuggestion,
  round2,
  round4,
  settlementTotals,
  stockHealthBand,
} from './vmi-math.util';

const AGREEMENT_TRANSITIONS: Record<VmiAgreementStatus, VmiAgreementStatus[]> = {
  draft: ['active', 'terminated'],
  active: ['suspended', 'terminated'],
  suspended: ['active', 'terminated'],
  terminated: [],
};

const OPEN_SIGNAL_STATUSES: VmiSignalStatus[] = ['draft', 'sent', 'acknowledged'];
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const CURRENCY_RE = /^[A-Z]{3}$/;
const MAX_ROWS = 500;

export interface VmiActor {
  id: string;
  organization_id: string;
}

type LooseBody = Record<string, any>;

/**
 * Vendor-managed inventory engine: supplier-owned stock at a customer site,
 * consumption-triggered ownership transfer, min/max replenishment signals and
 * period settlement. Every read and write is scoped to the caller's org.
 */
@Injectable()
export class VmiService {
  private readonly logger = new Logger(VmiService.name);

  constructor(
    @InjectRepository(VmiAgreement)
    private readonly agreements: Repository<VmiAgreement>,
    @InjectRepository(VmiStockPool)
    private readonly pools: Repository<VmiStockPool>,
    @InjectRepository(VmiConsumptionEvent)
    private readonly consumption: Repository<VmiConsumptionEvent>,
    @InjectRepository(VmiReplenishmentSignal)
    private readonly signals: Repository<VmiReplenishmentSignal>,
    @InjectRepository(VmiSettlement)
    private readonly settlements: Repository<VmiSettlement>,
    @InjectRepository(VmiStockMovement)
    private readonly movements: Repository<VmiStockMovement>,
    private readonly audit: AuditService,
    private readonly dataSource: DataSource,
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

  private async emit(org: string, topic: string, data: Record<string, unknown>): Promise<void> {
    try {
      await this.webhooks?.dispatchEvent(org, topic, data);
    } catch (error) {
      this.logger.warn(`VMI event ${topic} could not be dispatched: ${String(error)}`);
    }
  }

  private async log(
    actor: VmiActor,
    action: string,
    resourceType: string,
    resourceId: string,
    metadata?: Record<string, unknown>,
  ): Promise<void> {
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
      this.logger.warn(`VMI audit ${action} failed: ${String(error)}`);
    }
  }

  private async getAgreementOrFail(org: string, id: string): Promise<VmiAgreement> {
    requireUuid(id, 'agreement_id');
    const agreement = await this.agreements.findOne({
      where: { id, organization_id: org },
    });
    if (!agreement) throw new NotFoundException('VMI agreement not found');
    return agreement;
  }

  private async getPoolOrFail(org: string, id: string): Promise<VmiStockPool> {
    requireUuid(id, 'pool_id');
    const pool = await this.pools.findOne({ where: { id, organization_id: org } });
    if (!pool) throw new NotFoundException('VMI stock pool not found');
    return pool;
  }

  private validatePeriod(body: LooseBody): { start: string; end: string } {
    const start = requireString(body?.period_start, 'period_start', { required: true }) as string;
    const end = requireString(body?.period_end, 'period_end', { required: true }) as string;
    if (!DATE_RE.test(start) || !DATE_RE.test(end)) {
      throw new BadRequestException('period_start and period_end must be YYYY-MM-DD');
    }
    if (new Date(`${start}T00:00:00Z`).getTime() > new Date(`${end}T00:00:00Z`).getTime()) {
      throw new BadRequestException('period_end must not precede period_start');
    }
    return { start, end };
  }

  async listAgreements(
    org: string,
    status?: VmiAgreementStatus,
  ): Promise<VmiAgreement[]> {
    const qb = this.agreements
      .createQueryBuilder('a')
      .where('a.organization_id = :org', { org })
      .orderBy('a.created_at', 'DESC')
      .take(MAX_ROWS);
    if (status) qb.andWhere('a.status = :status', { status });
    return qb.getMany();
  }

  async getAgreement(org: string, id: string): Promise<VmiAgreement> {
    return this.getAgreementOrFail(org, id);
  }

  async createAgreement(actor: VmiActor, body: LooseBody): Promise<VmiAgreement> {
    requireFields(body, ['title', 'supplier_id'], 'agreement');
    const title = requireString(body.title, 'title', { required: true, min: 2, max: 240 }) as string;
    requireUuid(body.supplier_id, 'supplier_id');
    const currency = String(body.currency || 'INR').toUpperCase();
    if (!CURRENCY_RE.test(currency)) {
      throw new BadRequestException('currency must be a 3-letter ISO code');
    }
    const minStockQty = requireNumber(body.min_stock_qty, 'min_stock_qty', {
      required: true,
      min: 0,
    }) as number;
    const maxStockQty = requireNumber(body.max_stock_qty, 'max_stock_qty', {
      required: true,
      min: minStockQty,
    }) as number;
    const agreement = this.agreements.create({
      organization_id: actor.organization_id,
      agreement_code: await this.nextNumber(
        this.agreements,
        actor.organization_id,
        'agreement_code',
        'VMI',
      ),
      title,
      supplier_id: body.supplier_id,
      supplier_name: requireString(body.supplier_name, 'supplier_name', { max: 240 }) || '',
      site_code: requireString(body.site_code, 'site_code', { max: 120 }) || 'MAIN',
      site_name: requireString(body.site_name, 'site_name', { max: 240 }) || '',
      ownership_model: requireEnum(
        body.ownership_model || 'consignment',
        'ownership_model',
        VMI_OWNERSHIP_MODELS,
      ),
      status: 'draft',
      currency,
      min_stock_qty: round4(minStockQty),
      max_stock_qty: round4(maxStockQty),
      lead_time_days: parseBoundedInt(body.lead_time_days, 7, 0, 365),
      review_cycle_days: parseBoundedInt(body.review_cycle_days, 30, 1, 365),
      auto_replenishment: body.auto_replenishment === true,
      tax_rate_pct: round2(
        requireNumber(body.tax_rate_pct, 'tax_rate_pct', { min: 0, max: 100 }) || 0,
      ),
      notes: requireString(body.notes, 'notes', { max: 4000 }) || '',
      created_by: actor.id,
    });
    const saved = await this.agreements.save(agreement);
    await this.log(actor, 'vmi.agreement.created', 'vmi_agreement', saved.id, {
      agreement_code: saved.agreement_code,
    });
    await this.emit(actor.organization_id, 'vmi.agreement.created', {
      agreement_id: saved.id,
      agreement_code: saved.agreement_code,
    });
    return saved;
  }

  async updateAgreement(
    actor: VmiActor,
    id: string,
    body: LooseBody,
  ): Promise<VmiAgreement> {
    const agreement = await this.getAgreementOrFail(actor.organization_id, id);
    if (agreement.status === 'terminated') {
      throw new ConflictException('A terminated VMI agreement cannot be edited');
    }
    const changes = pickDefined<VmiAgreement>(body, [
      'title',
      'supplier_name',
      'site_code',
      'site_name',
      'ownership_model',
      'notes',
      'auto_replenishment',
    ]);
    if (changes.title !== undefined) {
      changes.title = requireString(changes.title, 'title', { min: 2, max: 240 }) as string;
    }
    if (changes.ownership_model !== undefined) {
      changes.ownership_model = requireEnum(
        changes.ownership_model,
        'ownership_model',
        VMI_OWNERSHIP_MODELS,
      );
    }
    if (body.min_stock_qty !== undefined || body.max_stock_qty !== undefined) {
      const minQty = requireNumber(
        body.min_stock_qty ?? agreement.min_stock_qty,
        'min_stock_qty',
        { min: 0 },
      ) as number;
      const maxQty = requireNumber(
        body.max_stock_qty ?? agreement.max_stock_qty,
        'max_stock_qty',
        { min: minQty },
      ) as number;
      agreement.min_stock_qty = round4(minQty);
      agreement.max_stock_qty = round4(maxQty);
    }
    if (body.lead_time_days !== undefined) {
      agreement.lead_time_days = parseBoundedInt(body.lead_time_days, 7, 0, 365);
    }
    if (body.review_cycle_days !== undefined) {
      agreement.review_cycle_days = parseBoundedInt(body.review_cycle_days, 30, 1, 365);
    }
    if (body.tax_rate_pct !== undefined) {
      agreement.tax_rate_pct = round2(
        requireNumber(body.tax_rate_pct, 'tax_rate_pct', { min: 0, max: 100 }) as number,
      );
    }
    Object.assign(agreement, changes);
    const saved = await this.agreements.save(agreement);
    await this.log(actor, 'vmi.agreement.updated', 'vmi_agreement', saved.id, {
      fields: Object.keys(changes),
    });
    return saved;
  }

  async transitionAgreement(
    actor: VmiActor,
    id: string,
    status: VmiAgreementStatus,
  ): Promise<VmiAgreement> {
    const agreement = await this.getAgreementOrFail(actor.organization_id, id);
    const next = requireEnum(status, 'status', VMI_AGREEMENT_STATUSES);
    if (next === agreement.status) {
      throw new ConflictException(`Agreement is already ${next}`);
    }
    if (!AGREEMENT_TRANSITIONS[agreement.status].includes(next)) {
      throw new ConflictException(
        `Cannot change VMI agreement from ${agreement.status} to ${next}`,
      );
    }
    const previous = agreement.status;
    agreement.status = next;
    const saved = await this.agreements.save(agreement);
    await this.log(actor, 'vmi.agreement.status_changed', 'vmi_agreement', saved.id, {
      from: previous,
      to: next,
    });
    await this.emit(actor.organization_id, 'vmi.agreement.status_changed', {
      agreement_id: saved.id,
      status: next,
    });
    return saved;
  }

  async listPools(org: string, agreementId?: string): Promise<VmiStockPool[]> {
    if (agreementId) optionalUuid(agreementId, 'agreement_id');
    const qb = this.pools
      .createQueryBuilder('p')
      .where('p.organization_id = :org', { org })
      .orderBy('p.created_at', 'DESC')
      .take(MAX_ROWS);
    if (agreementId) qb.andWhere('p.agreement_id = :agreementId', { agreementId });
    return qb.getMany();
  }

  async getPool(org: string, id: string): Promise<VmiStockPool & { health: string }> {
    const pool = await this.getPoolOrFail(org, id);
    const agreement = await this.getAgreementOrFail(org, pool.agreement_id);
    const velocity = await this.recentVelocity(this.pools.manager, org, pool.id);
    const available = round4(Math.max(0, Number(pool.on_hand_qty) - Number(pool.reserved_qty)));
    return {
      ...pool,
      health: stockHealthBand(
        available,
        Number(agreement.min_stock_qty),
        Number(agreement.max_stock_qty),
        velocity > 0 ? round2(available / velocity) : null,
      ),
    };
  }

  private async recentVelocity(
    manager: any,
    org: string,
    poolId: string,
    windowDays = 30,
  ): Promise<number> {
    const cutoff = new Date(Date.now() - windowDays * 86400000)
      .toISOString()
      .slice(0, 10);
    const events = await manager.getRepository(VmiConsumptionEvent).find({
      where: { organization_id: org, pool_id: poolId },
      order: { consumed_on: 'DESC' },
      take: 2000,
    });
    return consumptionVelocity(
      events.map((event) => ({ quantity: Number(event.quantity), consumed_on: event.consumed_on })),
      windowDays,
    ).per_day;
  }

  async registerPool(actor: VmiActor, body: LooseBody): Promise<VmiStockPool> {
    requireFields(body, ['agreement_id', 'product_sku'], 'stock pool');
    const agreement = await this.getAgreementOrFail(actor.organization_id, body.agreement_id);
    if (agreement.status !== 'active') {
      throw new ConflictException('Stock can only be registered on an active agreement');
    }
    const productSku = requireString(body.product_sku, 'product_sku', {
      required: true,
      min: 1,
      max: 120,
    }) as string;
    const siteCode = requireString(body.site_code, 'site_code', { max: 120 }) || agreement.site_code;
    const existing = await this.pools.findOne({
      where: {
        organization_id: actor.organization_id,
        agreement_id: agreement.id,
        product_sku: productSku,
        site_code: siteCode,
      },
    });
    if (existing) throw new ConflictException('A VMI pool already exists for this SKU and site');
    const initialQty = round4(
      requireNumber(body.on_hand_qty, 'on_hand_qty', { min: 0 }) || 0,
    );
    const unitCost = round4(requireNumber(body.unit_cost, 'unit_cost', { min: 0 }) || 0);
    return this.dataSource.transaction(async (manager) => {
      const poolRepo = manager.getRepository(VmiStockPool);
      const pool = poolRepo.create({
        organization_id: actor.organization_id,
        agreement_id: agreement.id,
        product_sku: productSku,
        product_name: requireString(body.product_name, 'product_name', { max: 300 }) || '',
        site_code: siteCode,
        status: 'active',
        on_hand_qty: initialQty,
        reserved_qty: 0,
        consumed_qty: 0,
        unit_cost: unitCost,
        currency: agreement.currency,
      });
      const saved = await poolRepo.save(pool);
      if (initialQty > 0) {
        const moveRepo = manager.getRepository(VmiStockMovement);
        await moveRepo.save(
          moveRepo.create({
            organization_id: actor.organization_id,
            agreement_id: agreement.id,
            pool_id: saved.id,
            movement_number: await this.nextNumber(
              moveRepo,
              actor.organization_id,
              'movement_number',
              'VMM',
            ),
            movement_type: 'stock_in',
            quantity: initialQty,
            unit_cost: unitCost,
            balance_after: initialQty,
            reference: 'initial VMI stock',
            created_by: actor.id,
          }),
        );
      }
      await this.log(actor, 'vmi.pool.registered', 'vmi_stock_pool', saved.id, {
        agreement_id: agreement.id,
        product_sku: productSku,
      });
      await this.emit(actor.organization_id, 'vmi.pool.registered', {
        pool_id: saved.id,
        agreement_id: agreement.id,
      });
      return saved;
    });
  }

  async setPoolStatus(
    actor: VmiActor,
    id: string,
    status: 'active' | 'blocked' | 'closed',
  ): Promise<VmiStockPool> {
    const pool = await this.getPoolOrFail(actor.organization_id, id);
    const next = requireEnum(status, 'status', ['active', 'blocked', 'closed'] as const);
    if (next === pool.status) throw new ConflictException(`Pool is already ${next}`);
    if (pool.status === 'closed') throw new ConflictException('A closed VMI pool cannot be reopened');
    if (next === 'active' && Number(pool.on_hand_qty) <= 0) {
      throw new ConflictException('A pool with no stock cannot be reactivated');
    }
    const previous = pool.status;
    pool.status = next;
    const saved = await this.pools.save(pool);
    await this.log(actor, 'vmi.pool.status_changed', 'vmi_stock_pool', saved.id, {
      from: previous,
      to: next,
    });
    return saved;
  }

  async receiveStock(actor: VmiActor, poolId: string, body: LooseBody): Promise<VmiStockPool> {
    const quantity = round4(
      requireNumber(body?.quantity, 'quantity', { required: true, min: 0 }) as number,
    );
    if (quantity <= 0) throw new BadRequestException('quantity must be greater than zero');
    const unitCost = round4(requireNumber(body?.unit_cost, 'unit_cost', { min: 0 }) || 0);
    const reference = requireString(body?.reference, 'reference', { max: 160 }) || '';
    return this.dataSource.transaction(async (manager) => {
      const poolRepo = manager.getRepository(VmiStockPool);
      const pool = await poolRepo.findOne({
        where: { id: poolId, organization_id: actor.organization_id },
      });
      if (!pool) throw new NotFoundException('VMI stock pool not found');
      if (pool.status !== 'active') throw new ConflictException('Only active VMI pools accept stock');
      const balance = round4(Number(pool.on_hand_qty) + quantity);
      pool.on_hand_qty = balance;
      if (unitCost > 0) pool.unit_cost = unitCost;
      await poolRepo.save(pool);
      const moveRepo = manager.getRepository(VmiStockMovement);
      await moveRepo.save(
        moveRepo.create({
          organization_id: actor.organization_id,
          agreement_id: pool.agreement_id,
          pool_id: pool.id,
          movement_number: await this.nextNumber(
            moveRepo,
            actor.organization_id,
            'movement_number',
            'VMM',
          ),
          movement_type: 'stock_in',
          quantity,
          unit_cost: unitCost,
          balance_after: balance,
          reference,
          created_by: actor.id,
        }),
      );
      await this.log(actor, 'vmi.stock.received', 'vmi_stock_pool', pool.id, { quantity });
      await this.emit(actor.organization_id, 'vmi.stock.received', {
        pool_id: pool.id,
        quantity,
      });
      return pool;
    });
  }

  async adjustStock(actor: VmiActor, poolId: string, body: LooseBody): Promise<VmiStockPool> {
    const delta = round4(
      requireNumber(body?.delta_qty, 'delta_qty', { required: true }) as number,
    );
    if (delta === 0) throw new BadRequestException('delta_qty must not be zero');
    const reason = requireString(body?.reason, 'reason', { required: true, min: 3, max: 160 }) as string;
    return this.dataSource.transaction(async (manager) => {
      const poolRepo = manager.getRepository(VmiStockPool);
      const pool = await poolRepo.findOne({
        where: { id: poolId, organization_id: actor.organization_id },
      });
      if (!pool) throw new NotFoundException('VMI stock pool not found');
      if (pool.status === 'closed') throw new ConflictException('A closed VMI pool cannot be adjusted');
      const balance = round4(Number(pool.on_hand_qty) + delta);
      if (balance < 0) {
        throw new BadRequestException('Adjustment cannot drive VMI stock below zero');
      }
      pool.on_hand_qty = balance;
      await poolRepo.save(pool);
      const moveRepo = manager.getRepository(VmiStockMovement);
      await moveRepo.save(
        moveRepo.create({
          organization_id: actor.organization_id,
          agreement_id: pool.agreement_id,
          pool_id: pool.id,
          movement_number: await this.nextNumber(
            moveRepo,
            actor.organization_id,
            'movement_number',
            'VMM',
          ),
          movement_type: 'adjustment',
          quantity: delta,
          unit_cost: Number(pool.unit_cost),
          balance_after: balance,
          reference: reason,
          created_by: actor.id,
        }),
      );
      await this.log(actor, 'vmi.stock.adjusted', 'vmi_stock_pool', pool.id, { delta, reason });
      return pool;
    });
  }

  async consumeStock(
    actor: VmiActor,
    poolId: string,
    body: LooseBody,
  ): Promise<{ event: VmiConsumptionEvent; signal: VmiReplenishmentSignal | null }> {
    const quantity = round4(
      requireNumber(body?.quantity, 'quantity', { required: true, min: 0 }) as number,
    );
    if (quantity <= 0) throw new BadRequestException('quantity must be greater than zero');
    const sourceType: VmiConsumptionSource = body?.source_type
      ? requireEnum(body.source_type, 'source_type', VMI_CONSUMPTION_SOURCES)
      : 'manual';
    const consumedOn = optionalDate(body?.consumed_on, 'consumed_on')
      ? (body.consumed_on as string)
      : new Date().toISOString().slice(0, 10);
    if (!DATE_RE.test(consumedOn)) {
      throw new BadRequestException('consumed_on must be YYYY-MM-DD');
    }
    const reference = requireString(body?.source_reference, 'source_reference', { max: 160 }) || '';
    const suppliedCost = requireNumber(body?.unit_cost, 'unit_cost', { min: 0 });

    const result = await this.dataSource.transaction(async (manager) => {
      const poolRepo = manager.getRepository(VmiStockPool);
      const pool = await poolRepo.findOne({
        where: { id: poolId, organization_id: actor.organization_id },
      });
      if (!pool) throw new NotFoundException('VMI stock pool not found');
      if (pool.status !== 'active') throw new ConflictException('Only active VMI pools can be consumed');
      const available = round4(Number(pool.on_hand_qty) - Number(pool.reserved_qty));
      if (quantity > available) {
        throw new BadRequestException(
          `Insufficient VMI stock: ${available} available, ${quantity} requested`,
        );
      }
      const agreement = await manager.getRepository(VmiAgreement).findOne({
        where: { id: pool.agreement_id, organization_id: actor.organization_id },
      });
      if (!agreement) throw new NotFoundException('VMI agreement not found');
      const unitCost = suppliedCost ?? Number(pool.unit_cost);
      const lineCost = round2(quantity * unitCost);
      const eventRepo = manager.getRepository(VmiConsumptionEvent);
      const event = eventRepo.create({
        organization_id: actor.organization_id,
        event_number: await this.nextNumber(
          eventRepo,
          actor.organization_id,
          'event_number',
          'VMC',
        ),
        agreement_id: agreement.id,
        pool_id: pool.id,
        product_sku: pool.product_sku,
        quantity,
        unit_cost: round4(unitCost),
        line_cost: lineCost,
        source_type: sourceType,
        source_reference: reference,
        consumed_on: consumedOn,
        settled: false,
        created_by: actor.id,
      });
      const savedEvent = await eventRepo.save(event);

      const balance = round4(Number(pool.on_hand_qty) - quantity);
      pool.on_hand_qty = balance;
      pool.consumed_qty = round4(Number(pool.consumed_qty) + quantity);
      await poolRepo.save(pool);

      const moveRepo = manager.getRepository(VmiStockMovement);
      await moveRepo.save(
        moveRepo.create({
          organization_id: actor.organization_id,
          agreement_id: agreement.id,
          pool_id: pool.id,
          movement_number: await this.nextNumber(
            moveRepo,
            actor.organization_id,
            'movement_number',
            'VMM',
          ),
          movement_type: 'consumption',
          quantity: -quantity,
          unit_cost: round4(unitCost),
          balance_after: balance,
          reference: reference || savedEvent.event_number,
          created_by: actor.id,
        }),
      );

      let signal: VmiReplenishmentSignal | null = null;
      if (agreement.auto_replenishment) {
        signal = await this.createSignalIfNeeded(
          manager,
          actor,
          agreement,
          pool,
          'below_min',
        );
      }
      return { event: savedEvent, signal };
    });
    await this.log(actor, 'vmi.stock.consumed', 'vmi_consumption_event', result.event.id, {
      pool_id: poolId,
      quantity,
      line_cost: Number(result.event.line_cost),
    });
    await this.emit(actor.organization_id, 'vmi.stock.consumed', {
      event_id: result.event.id,
      pool_id: poolId,
      quantity,
    });
    return result;
  }

  private async createSignalIfNeeded(
    manager: any,
    actor: VmiActor,
    agreement: VmiAgreement,
    pool: VmiStockPool,
    defaultReason: 'below_min' | 'projected_shortage' | 'cycle_review',
  ): Promise<VmiReplenishmentSignal | null> {
    const signalRepo = manager.getRepository(VmiReplenishmentSignal);
    const open = await signalRepo
      .createQueryBuilder('s')
      .where('s.organization_id = :org', { org: actor.organization_id })
      .andWhere('s.pool_id = :poolId', { poolId: pool.id })
      .andWhere('s.status IN (:...statuses)', { statuses: OPEN_SIGNAL_STATUSES })
      .getOne();
    if (open) return null;
    const velocity = await this.recentVelocity(manager, actor.organization_id, pool.id);
    const suggestion = replenishmentSuggestion({
      on_hand_qty: Number(pool.on_hand_qty),
      reserved_qty: Number(pool.reserved_qty),
      min_qty: Number(agreement.min_stock_qty),
      max_qty: Number(agreement.max_stock_qty),
      lead_time_days: Number(agreement.lead_time_days),
      velocity_per_day: velocity,
      safety_days: Math.ceil(Number(agreement.lead_time_days) / 3),
    });
    if (suggestion.suggested_qty <= 0) return null;
    const signal = signalRepo.create({
      organization_id: actor.organization_id,
      signal_number: await this.nextNumber(
        signalRepo,
        actor.organization_id,
        'signal_number',
        'VMS',
      ),
      agreement_id: agreement.id,
      pool_id: pool.id,
      product_sku: pool.product_sku,
      suggested_qty: suggestion.suggested_qty,
      available_qty: suggestion.available_qty,
      target_qty: suggestion.target_qty,
      velocity_per_day: velocity,
      days_of_cover: suggestion.days_of_cover ?? 0,
      reason: suggestion.reason === 'none' ? defaultReason : suggestion.reason,
      status: 'draft',
      notes: '',
      created_by: actor.id,
    });
    const saved = await signalRepo.save(signal);
    pool.last_signal_at = new Date();
    await manager.getRepository(VmiStockPool).save(pool);
    return saved;
  }

  async generateSignals(
    actor: VmiActor,
    agreementId?: string,
  ): Promise<VmiReplenishmentSignal[]> {
    if (agreementId) optionalUuid(agreementId, 'agreement_id');
    const pools = await this.pools
      .createQueryBuilder('p')
      .where('p.organization_id = :org', { org: actor.organization_id })
      .andWhere('p.status = :status', { status: 'active' })
      .andWhere(agreementId ? 'p.agreement_id = :agreementId' : '1=1', { agreementId })
      .orderBy('p.created_at', 'ASC')
      .take(MAX_ROWS)
      .getMany();
    const created: VmiReplenishmentSignal[] = [];
    await this.dataSource.transaction(async (manager) => {
      for (const pool of pools) {
        const agreement = await manager.getRepository(VmiAgreement).findOne({
          where: { id: pool.agreement_id, organization_id: actor.organization_id },
        });
        if (!agreement || agreement.status !== 'active') continue;
        const signal = await this.createSignalIfNeeded(
          manager,
          actor,
          agreement,
          pool,
          'cycle_review',
        );
        if (signal) created.push(signal);
      }
    });
    await this.log(actor, 'vmi.signals.generated', 'vmi_replenishment_signal', actor.id, {
      created: created.length,
      agreement_id: agreementId || null,
    });
    return created;
  }

  async listSignals(
    org: string,
    filters: { status?: VmiSignalStatus; poolId?: string } = {},
  ): Promise<VmiReplenishmentSignal[]> {
    const qb = this.signals
      .createQueryBuilder('s')
      .where('s.organization_id = :org', { org })
      .orderBy('s.created_at', 'DESC')
      .take(MAX_ROWS);
    if (filters.status) qb.andWhere('s.status = :status', { status: filters.status });
    if (filters.poolId) qb.andWhere('s.pool_id = :poolId', { poolId: filters.poolId });
    return qb.getMany();
  }

  async transitionSignal(
    actor: VmiActor,
    id: string,
    status: VmiSignalStatus,
    body: LooseBody = {},
  ): Promise<VmiReplenishmentSignal> {
    const signal = await this.signals.findOne({
      where: { id, organization_id: actor.organization_id },
    });
    if (!signal) throw new NotFoundException('VMI replenishment signal not found');
    requireUuid(id, 'id');
    const next = requireEnum(status, 'status', VMI_SIGNAL_STATUSES);
    if (!VMI_SIGNAL_TRANSITIONS[signal.status].includes(next)) {
      throw new ConflictException(`Cannot change VMI signal from ${signal.status} to ${next}`);
    }
    if (next === 'fulfilled' && !body.po_reference && !signal.po_reference) {
      throw new BadRequestException('po_reference is required when fulfilling a signal');
    }
    const previous = signal.status;
    signal.status = next;
    if (next === 'sent') signal.sent_at = new Date();
    if (next === 'fulfilled') signal.fulfilled_at = new Date();
    if (body.po_reference !== undefined) {
      signal.po_reference = requireString(body.po_reference, 'po_reference', { max: 160 }) || '';
    }
    const saved = await this.signals.save(signal);
    await this.log(actor, 'vmi.signal.status_changed', 'vmi_replenishment_signal', saved.id, {
      from: previous,
      to: next,
      po_reference: saved.po_reference,
    });
    await this.emit(actor.organization_id, 'vmi.signal.status_changed', {
      signal_id: saved.id,
      status: next,
    });
    return saved;
  }

  async listConsumption(
    org: string,
    poolId?: string,
  ): Promise<VmiConsumptionEvent[]> {
    const qb = this.consumption
      .createQueryBuilder('c')
      .where('c.organization_id = :org', { org })
      .orderBy('c.consumed_on', 'DESC')
      .take(MAX_ROWS);
    if (poolId) qb.andWhere('c.pool_id = :poolId', { poolId });
    return qb.getMany();
  }

  async listSettlements(
    org: string,
    status?: VmiSettlementStatus,
  ): Promise<VmiSettlement[]> {
    const qb = this.settlements
      .createQueryBuilder('s')
      .where('s.organization_id = :org', { org })
      .orderBy('s.period_start', 'DESC')
      .take(MAX_ROWS);
    if (status) qb.andWhere('s.status = :status', { status });
    return qb.getMany();
  }

  async createSettlement(actor: VmiActor, body: LooseBody): Promise<VmiSettlement> {
    requireFields(body, ['agreement_id'], 'settlement');
    const agreement = await this.getAgreementOrFail(actor.organization_id, body.agreement_id);
    const { start, end } = this.validatePeriod({
      period_start: body.period_start || new Date(Date.now() - 30 * 86400000).toISOString().slice(0, 10),
      period_end: body.period_end || new Date().toISOString().slice(0, 10),
    });
    const duplicate = await this.settlements.findOne({
      where: {
        organization_id: actor.organization_id,
        agreement_id: agreement.id,
        period_start: start,
      },
    });
    if (duplicate) throw new ConflictException('A settlement already exists for this period start');
    const events = await this.consumption
      .createQueryBuilder('c')
      .where('c.organization_id = :org', { org: actor.organization_id })
      .andWhere('c.agreement_id = :agreementId', { agreementId: agreement.id })
      .andWhere('c.settled = :settled', { settled: false })
      .andWhere('c.consumed_on >= :start', { start })
      .andWhere('c.consumed_on <= :end', { end })
      .orderBy('c.consumed_on', 'ASC')
      .take(10000)
      .getMany();
    const totals = settlementTotals(
      events.map((event) => ({
        id: event.id,
        quantity: Number(event.quantity),
        unit_cost: Number(event.unit_cost),
        consumed_on: event.consumed_on,
      })),
      start,
      end,
      Number(agreement.tax_rate_pct),
    );
    if (totals.line_count === 0) {
      throw new BadRequestException('No unsettled consumption exists in this period');
    }
    const saved = await this.dataSource.transaction(async (manager) => {
      const settlementRepo = manager.getRepository(VmiSettlement);
      const settlement = settlementRepo.create({
        organization_id: actor.organization_id,
        settlement_number: await this.nextNumber(
          settlementRepo,
          actor.organization_id,
          'settlement_number',
          'VMSL',
        ),
        agreement_id: agreement.id,
        period_start: start,
        period_end: end,
        consumed_qty: totals.consumed_qty,
        gross_amount: totals.gross_amount,
        tax_amount: totals.tax_amount,
        total_amount: totals.total_amount,
        currency: agreement.currency,
        status: 'draft',
        notes: requireString(body.notes, 'notes', { max: 4000 }) || '',
      });
      const persisted = await settlementRepo.save(settlement);
      const eventRepo = manager.getRepository(VmiConsumptionEvent);
      for (const event of events) {
        event.settled = true;
        event.settlement_id = persisted.id;
        await eventRepo.save(event);
      }
      return persisted;
    });
    await this.log(actor, 'vmi.settlement.created', 'vmi_settlement', saved.id, {
      agreement_id: agreement.id,
      total_amount: Number(saved.total_amount),
      lines: totals.line_count,
    });
    await this.emit(actor.organization_id, 'vmi.settlement.created', {
      settlement_id: saved.id,
      total_amount: Number(saved.total_amount),
    });
    return saved;
  }

  async transitionSettlement(
    actor: VmiActor,
    id: string,
    status: VmiSettlementStatus,
  ): Promise<VmiSettlement> {
    requireUuid(id, 'id');
    const settlement = await this.settlements.findOne({
      where: { id, organization_id: actor.organization_id },
    });
    if (!settlement) throw new NotFoundException('VMI settlement not found');
    const next = requireEnum(status, 'status', VMI_SETTLEMENT_STATUSES);
    if (!VMI_SETTLEMENT_TRANSITIONS[settlement.status].includes(next)) {
      throw new ConflictException(
        `Cannot change VMI settlement from ${settlement.status} to ${next}`,
      );
    }
    settlement.status = next;
    if (next === 'approved') {
      settlement.approved_by = actor.id;
      settlement.approved_at = new Date();
    }
    if (next === 'paid') settlement.paid_at = new Date();
    const saved = await this.settlements.save(settlement);
    await this.log(actor, 'vmi.settlement.status_changed', 'vmi_settlement', saved.id, {
      to: next,
      total_amount: Number(saved.total_amount),
    });
    await this.emit(actor.organization_id, 'vmi.settlement.status_changed', {
      settlement_id: saved.id,
      status: next,
    });
    return saved;
  }

  async listMovements(org: string, poolId: string): Promise<VmiStockMovement[]> {
    optionalUuid(poolId, 'pool_id');
    return this.movements
      .createQueryBuilder('m')
      .where('m.organization_id = :org', { org })
      .andWhere('m.pool_id = :poolId', { poolId })
      .orderBy('m.created_at', 'DESC')
      .take(MAX_ROWS)
      .getMany();
  }

  async summary(org: string): Promise<Record<string, number>> {
    const [agreements, activePools, unsettledEvents, openSignals, draftSettlements, stockRow, valueRow] =
      await Promise.all([
        this.agreements.count({ where: { organization_id: org } }),
        this.pools.count({ where: { organization_id: org, status: 'active' } }),
        this.consumption.count({ where: { organization_id: org, settled: false } }),
        this.signals
          .createQueryBuilder('s')
          .where('s.organization_id = :org', { org })
          .andWhere('s.status IN (:...statuses)', { statuses: OPEN_SIGNAL_STATUSES })
          .getCount(),
        this.settlements.count({ where: { organization_id: org, status: 'draft' } }),
        this.pools
          .createQueryBuilder('p')
          .select('COALESCE(SUM(p.on_hand_qty), 0)', 'total')
          .where('p.organization_id = :org', { org })
          .getRawOne<{ total: string }>(),
        this.consumption
          .createQueryBuilder('c')
          .select('COALESCE(SUM(c.line_cost), 0)', 'total')
          .where('c.organization_id = :org', { org })
          .andWhere('c.settled = :settled', { settled: false })
          .getRawOne<{ total: string }>(),
      ]);
    return {
      agreements,
      active_pools: activePools,
      unsettled_consumption: unsettledEvents,
      open_signals: openSignals,
      draft_settlements: draftSettlements,
      on_hand_qty: round4(Number(stockRow?.total || 0)),
      unsettled_value: round2(Number(valueRow?.total || 0)),
    };
  }
}
