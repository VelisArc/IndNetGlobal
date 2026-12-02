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
import { Role } from '../auth/dto/login.dto';
import { WebhooksService } from '../webhooks/webhooks.service';
import {
  parseBoundedInt,
  requireEnum,
  requireFields,
  requireNumber,
  requireString,
  requireUuid,
} from '../utils/validation.util';
import {
  IC_AGREEMENT_STATUSES,
  IC_ELIMINATION_TYPES,
  IC_EVENT_TYPES,
  IC_PRICING_METHODS,
  IC_SETTLEMENT_STATUSES,
  IC_TRANSACTION_STATUSES,
  IcAgreement,
  IcAgreementStatus,
  IcElimination,
  IcEliminationType,
  IcEvent,
  IcEventType,
  IcPriceRule,
  IcPricingMethod,
  IcSettlement,
  IcSettlementStatus,
  IcTransaction,
  IcTransactionStatus,
} from './entities';
import {
  computeTransferPrice,
  eliminationAmount,
  intercompanySummary,
  isValidPeriod,
  isWithinAgreement,
  matchIntercompany,
  periodWindow,
  profitElimination,
  round2,
  settlementTotals,
} from './ic-math.util';

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const MAX_ROWS = 500;

export const IC_TRANSITIONS: Record<IcTransactionStatus, IcTransactionStatus[]> = {
  draft: ['confirmed', 'cancelled'],
  confirmed: ['settled', 'disputed', 'cancelled'],
  settled: [],
  eliminated: [],
  disputed: ['confirmed', 'cancelled'],
  cancelled: [],
};

export const IC_SETTLEMENT_TRANSITIONS: Record<
  IcSettlementStatus,
  IcSettlementStatus[]
> = {
  draft: ['confirmed', 'cancelled'],
  confirmed: ['paid', 'disputed'],
  paid: [],
  disputed: ['confirmed', 'cancelled'],
  cancelled: [],
};

export interface IcActor {
  id: string;
  organization_id: string;
}

type LooseBody = Record<string, any>;

/**
 * Intercompany billing: transfer-pricing agreements, mirrored transactions
 * between legal entities, period settlements that freeze totals, and
 * consolidation eliminations for profit still held in inventory. Every read
 * and write is scoped to the caller's organisation.
 */
@Injectable()
export class IcService {
  private readonly logger = new Logger(IcService.name);

  constructor(
    @InjectRepository(IcAgreement)
    private readonly agreements: Repository<IcAgreement>,
    @InjectRepository(IcPriceRule)
    private readonly priceRules: Repository<IcPriceRule>,
    @InjectRepository(IcTransaction)
    private readonly transactions: Repository<IcTransaction>,
    @InjectRepository(IcSettlement)
    private readonly settlements: Repository<IcSettlement>,
    @InjectRepository(IcElimination)
    private readonly eliminations: Repository<IcElimination>,
    @InjectRepository(IcEvent)
    private readonly events: Repository<IcEvent>,
    private readonly audit: AuditService,
    private readonly dataSource: DataSource,
    @Optional() private readonly webhooks?: WebhooksService,
  ) {}

  // ------------------------------------------------------------- internals

  private today(): string {
    return new Date().toISOString().slice(0, 10);
  }

  private async emit(
    org: string,
    topic: string,
    data: Record<string, unknown>,
  ): Promise<void> {
    try {
      await this.webhooks?.dispatchEvent(org, topic, data);
    } catch (error) {
      this.logger.warn(
        `Intercompany event ${topic} could not be dispatched: ${String(error)}`,
      );
    }
  }

  private async log(
    actor: IcActor,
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
      this.logger.warn(`Intercompany audit ${action} failed: ${String(error)}`);
    }
  }

  private async event(
    org: string,
    type: IcEventType,
    summary: string,
    detail = '',
    refs: {
      agreement_id?: string | null;
      transaction_id?: string | null;
      settlement_id?: string | null;
    } = {},
    actorId: string | null = null,
  ): Promise<void> {
    await this.events.save(
      this.events.create({
        organization_id: org,
        agreement_id: refs.agreement_id ?? null,
        transaction_id: refs.transaction_id ?? null,
        settlement_id: refs.settlement_id ?? null,
        event_type: type,
        summary,
        detail,
        actor_id: actorId,
      }),
    );
  }

  private requireDateString(value: unknown, field: string): string {
    if (typeof value !== 'string' || !DATE_RE.test(value.trim())) {
      throw new BadRequestException(`${field} must be YYYY-MM-DD`);
    }
    const time = new Date(`${value.trim()}T00:00:00Z`).getTime();
    if (!Number.isFinite(time)) {
      throw new BadRequestException(`${field} must be a valid date`);
    }
    return value.trim();
  }

  private async agreementOrFail(
    org: string,
    id: string,
  ): Promise<IcAgreement> {
    requireUuid(id, 'agreement_id');
    const row = await this.agreements.findOne({
      where: { id, organization_id: org },
    });
    if (!row) throw new NotFoundException('Intercompany agreement not found');
    return row;
  }

  private async transactionOrFail(
    org: string,
    id: string,
  ): Promise<IcTransaction> {
    requireUuid(id, 'transaction_id');
    const row = await this.transactions.findOne({
      where: { id, organization_id: org },
    });
    if (!row) throw new NotFoundException('Intercompany transaction not found');
    return row;
  }

  private async settlementOrFail(
    org: string,
    id: string,
  ): Promise<IcSettlement> {
    requireUuid(id, 'settlement_id');
    const row = await this.settlements.findOne({
      where: { id, organization_id: org },
    });
    if (!row) throw new NotFoundException('Intercompany settlement not found');
    return row;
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
      .andWhere(`e.${field} LIKE :pattern`, {
        pattern: `${prefix}-${stamp}-%`,
      })
      .getCount();
    return `${prefix}-${stamp}-${String(count + 1).padStart(4, '0')}`;
  }

  /** Resolve a price override from the SKU rule, falling back to the agreement. */
  private async resolveRule(
    org: string,
    agreementId: string,
    sku: string,
  ): Promise<IcPriceRule | null> {
    return this.priceRules.findOne({
      where: { organization_id: org, agreement_id: agreementId, sku },
    });
  }

  // ------------------------------------------------------------- read APIs

  async summary(actor: IcActor) {
    const org = actor.organization_id;
    const agreements = await this.agreements.find({
      where: { organization_id: org },
    });
    const transactions = await this.transactions.find({
      where: { organization_id: org },
    });
    const base = intercompanySummary({
      agreements: agreements.map((row) => ({ status: row.status })),
      transactions: transactions.map((row) => ({
        status: row.status,
        transfer_price: Number(row.transfer_price),
        cost_amount: Number(row.cost_amount),
        settlement_id: row.settlement_id,
      })),
    });

    const byStatus: Record<string, number> = {};
    for (const status of IC_TRANSACTION_STATUSES) byStatus[status] = 0;
    for (const row of transactions) byStatus[row.status] = (byStatus[row.status] || 0) + 1;

    const eliminated = await this.eliminations
      .createQueryBuilder('e')
      .select('COALESCE(SUM(e.amount), 0)', 'total')
      .where('e.organization_id = :org', { org })
      .getRawOne<{ total: string }>();

    return {
      ...base,
      by_status: byStatus,
      eliminated_total: round2(Number(eliminated?.total) || 0),
      settlements: await this.settlements.count({
        where: { organization_id: org },
      }),
    };
  }

  async listAgreements(actor: IcActor, query: LooseBody = {}) {
    const org = actor.organization_id;
    const qb = this.agreements
      .createQueryBuilder('a')
      .where('a.organization_id = :org', { org });
    if (query.status) {
      qb.andWhere('a.status = :status', {
        status: requireEnum(query.status, 'status', IC_AGREEMENT_STATUSES),
      });
    }
    const search = requireString(query.q, 'q', { max: 120 });
    if (search) {
      qb.andWhere('(a.code ILIKE :q OR a.name ILIKE :q)', {
        q: `%${search}%`,
      });
    }
    qb.orderBy('a.created_at', 'DESC').take(
      parseBoundedInt(query.limit, 100, 1, MAX_ROWS),
    );
    return qb.getMany();
  }

  async listTransactions(actor: IcActor, query: LooseBody = {}) {
    const org = actor.organization_id;
    const qb = this.transactions
      .createQueryBuilder('t')
      .where('t.organization_id = :org', { org });
    if (query.agreement_id) {
      qb.andWhere('t.agreement_id = :agreementId', {
        agreementId: query.agreement_id,
      });
    }
    if (query.status) {
      qb.andWhere('t.status = :status', {
        status: requireEnum(query.status, 'status', IC_TRANSACTION_STATUSES),
      });
    }
    if (query.from) {
      qb.andWhere('t.transaction_date >= :from', {
        from: this.requireDateString(query.from, 'from'),
      });
    }
    if (query.to) {
      qb.andWhere('t.transaction_date <= :to', {
        to: this.requireDateString(query.to, 'to'),
      });
    }
    qb.orderBy('t.transaction_date', 'DESC').take(
      parseBoundedInt(query.limit, 100, 1, MAX_ROWS),
    );
    return qb.getMany();
  }

  async listSettlements(actor: IcActor, query: LooseBody = {}) {
    const org = actor.organization_id;
    const qb = this.settlements
      .createQueryBuilder('s')
      .where('s.organization_id = :org', { org });
    if (query.status) {
      qb.andWhere('s.status = :status', {
        status: requireEnum(query.status, 'status', IC_SETTLEMENT_STATUSES),
      });
    }
    if (query.period) {
      qb.andWhere('s.period = :period', { period: query.period });
    }
    qb.orderBy('s.period', 'DESC').take(
      parseBoundedInt(query.limit, 100, 1, MAX_ROWS),
    );
    return qb.getMany();
  }

  async listEliminations(actor: IcActor, query: LooseBody = {}) {
    const org = actor.organization_id;
    const qb = this.eliminations
      .createQueryBuilder('e')
      .where('e.organization_id = :org', { org });
    if (query.period) qb.andWhere('e.period = :period', { period: query.period });
    qb.orderBy('e.created_at', 'DESC').take(
      parseBoundedInt(query.limit, 100, 1, MAX_ROWS),
    );
    return qb.getMany();
  }

  async listEvents(actor: IcActor, query: LooseBody = {}) {
    const org = actor.organization_id;
    const qb = this.events
      .createQueryBuilder('e')
      .where('e.organization_id = :org', { org });
    if (query.agreement_id) {
      qb.andWhere('e.agreement_id = :agreementId', {
        agreementId: query.agreement_id,
      });
    }
    if (query.transaction_id) {
      qb.andWhere('e.transaction_id = :transactionId', {
        transactionId: query.transaction_id,
      });
    }
    qb.orderBy('e.created_at', 'DESC').take(
      parseBoundedInt(query.limit, 100, 1, MAX_ROWS),
    );
    return qb.getMany();
  }

  async listPriceRules(actor: IcActor, query: LooseBody = {}) {
    const org = actor.organization_id;
    const qb = this.priceRules
      .createQueryBuilder('r')
      .where('r.organization_id = :org', { org });
    if (query.agreement_id) {
      qb.andWhere('r.agreement_id = :agreementId', {
        agreementId: query.agreement_id,
      });
    }
    qb.orderBy('r.sku', 'ASC').take(
      parseBoundedInt(query.limit, 200, 1, MAX_ROWS),
    );
    return qb.getMany();
  }

  // ------------------------------------------------------------- agreements

  async createAgreement(actor: IcActor, body: LooseBody) {
    requireFields(body, ['code', 'name', 'seller_entity', 'buyer_entity']);
    const org = actor.organization_id;
    const seller = requireString(body.seller_entity, 'seller_entity', {
      required: true,
      max: 120,
    })!;
    const buyer = requireString(body.buyer_entity, 'buyer_entity', {
      required: true,
      max: 120,
    })!;
    if (seller.trim().toLowerCase() === buyer.trim().toLowerCase()) {
      throw new BadRequestException(
        'seller_entity and buyer_entity must differ',
      );
    }
    const duplicate = await this.agreements.findOne({
      where: { organization_id: org, code: body.code.trim() },
    });
    if (duplicate) {
      throw new ConflictException('That agreement code already exists');
    }

    const effectiveFrom = body.effective_from
      ? this.requireDateString(body.effective_from, 'effective_from')
      : null;
    const effectiveTo = body.effective_to
      ? this.requireDateString(body.effective_to, 'effective_to')
      : null;
    if (
      effectiveFrom &&
      effectiveTo &&
      new Date(`${effectiveTo}T00:00:00Z`).getTime() <
        new Date(`${effectiveFrom}T00:00:00Z`).getTime()
    ) {
      throw new BadRequestException('effective_to must be after effective_from');
    }

    const row = this.agreements.create({
      organization_id: org,
      code: body.code.trim(),
      name: requireString(body.name, 'name', { required: true, max: 200 })!,
      seller_entity: seller,
      buyer_entity: buyer,
      pricing_method:
        requireEnum<IcPricingMethod>(
          body.pricing_method,
          'pricing_method',
          IC_PRICING_METHODS,
        ) ?? 'cost_plus',
      markup_pct:
        requireNumber(body.markup_pct, 'markup_pct', { min: 0, max: 500 }) ?? 0,
      currency: requireString(body.currency, 'currency', { max: 8 }) ?? 'INR',
      tax_pct:
        requireNumber(body.tax_pct, 'tax_pct', { min: 0, max: 100 }) ?? 0,
      status: 'draft',
      effective_from: effectiveFrom,
      effective_to: effectiveTo,
      notes: requireString(body.notes, 'notes', { max: 2000 }) ?? '',
      created_by: actor.id,
    });
    const saved = await this.agreements.save(row);
    await this.event(
      org,
      'agreement_created',
      `Intercompany agreement ${saved.code} created`,
      `${seller} -> ${buyer}`,
      { agreement_id: saved.id },
      actor.id,
    );
    await this.log(actor, 'ic_agreement_created', 'ic_agreement', saved.id, {
      code: saved.code,
    });
    await this.emit(org, 'ic.agreement.created', { agreement_id: saved.id });
    return saved;
  }

  async transitionAgreement(
    actor: IcActor,
    id: string,
    body: LooseBody,
  ) {
    const org = actor.organization_id;
    const next = requireEnum<IcAgreementStatus>(
      body.status,
      'status',
      IC_AGREEMENT_STATUSES,
    );
    const row = await this.agreementOrFail(org, id);
    const from = row.status;
    if (from === next) return row;
    if (from === 'terminated' || (from === 'draft' && next === 'suspended')) {
      throw new ConflictException(
        `Cannot move a ${from} agreement to ${next}`,
      );
    }
    // `from === 'terminated'` already threw above, so only the destination
    // needs the open-transaction guard here.
    if (next === 'terminated') {
      const openTxns = await this.transactions.count({
        where: { organization_id: org, agreement_id: id, status: 'confirmed' },
      });
      if (next === 'terminated' && openTxns > 0) {
        throw new ConflictException(
          `${openTxns} confirmed transaction(s) must be settled or disputed before termination`,
        );
      }
    }
    row.status = next;
    const saved = await this.agreements.save(row);
    const type: IcEventType =
      next === 'active'
        ? 'agreement_activated'
        : next === 'suspended'
          ? 'agreement_suspended'
          : next === 'terminated'
            ? 'agreement_terminated'
            : 'agreement_created';
    await this.event(
      org,
      type,
      `Agreement ${saved.code} moved ${from} -> ${next}`,
      '',
      { agreement_id: saved.id },
      actor.id,
    );
    await this.log(actor, 'ic_agreement_status', 'ic_agreement', saved.id, {
      from,
      to: next,
    });
    return saved;
  }

  // ------------------------------------------------------------ price rules

  async createPriceRule(actor: IcActor, body: LooseBody) {
    requireFields(body, ['agreement_id', 'sku']);
    const org = actor.organization_id;
    const agreement = await this.agreementOrFail(org, body.agreement_id);
    const sku = requireString(body.sku, 'sku', { required: true, max: 80 })!;
    const duplicate = await this.priceRules.findOne({
      where: { organization_id: org, agreement_id: agreement.id, sku },
    });
    if (duplicate) {
      throw new ConflictException(
        'A price rule for that SKU already exists on this agreement',
      );
    }
    const listPrice =
      requireNumber(body.list_price, 'list_price', { min: 0 }) ?? 0;
    const floorPrice =
      requireNumber(body.floor_price, 'floor_price', { min: 0 }) ?? 0;
    if (floorPrice > listPrice) {
      throw new BadRequestException('floor_price cannot exceed list_price');
    }
    const row = this.priceRules.create({
      organization_id: org,
      agreement_id: agreement.id,
      sku,
      description:
        requireString(body.description, 'description', { max: 240 }) ?? '',
      standard_cost:
        requireNumber(body.standard_cost, 'standard_cost', { min: 0 }) ?? 0,
      list_price: listPrice,
      floor_price: floorPrice,
      currency:
        requireString(body.currency, 'currency', { max: 8 }) ??
        agreement.currency,
      active: body.active !== false,
    });
    const saved = await this.priceRules.save(row);
    await this.event(
      org,
      'price_rule_created',
      `Price rule ${sku} created on ${agreement.code}`,
      '',
      { agreement_id: agreement.id },
      actor.id,
    );
    await this.log(actor, 'ic_price_rule_created', 'ic_price_rule', saved.id, {
      sku,
    });
    return saved;
  }

  async updatePriceRule(
    actor: IcActor,
    id: string,
    body: LooseBody,
  ) {
    const org = actor.organization_id;
    const row = await this.priceRules.findOne({
      where: { id, organization_id: org },
    });
    if (!row) throw new NotFoundException('Price rule not found');
    const listPrice =
      requireNumber(body.list_price, 'list_price', { min: 0 }) ?? row.list_price;
    const floorPrice =
      requireNumber(body.floor_price, 'floor_price', { min: 0 }) ?? row.floor_price;
    if (floorPrice > listPrice) {
      throw new BadRequestException('floor_price cannot exceed list_price');
    }
    row.standard_cost =
      requireNumber(body.standard_cost, 'standard_cost', { min: 0 }) ??
      row.standard_cost;
    row.list_price = listPrice;
    row.floor_price = floorPrice;
    row.description =
      requireString(body.description, 'description', { max: 240 }) ??
      row.description;
    if (body.active !== undefined) row.active = body.active !== false;
    const saved = await this.priceRules.save(row);
    await this.event(
      org,
      'price_rule_updated',
      `Price rule ${saved.sku} updated`,
      '',
      { agreement_id: saved.agreement_id },
      actor.id,
    );
    await this.log(actor, 'ic_price_rule_updated', 'ic_price_rule', saved.id, {
      sku: saved.sku,
    });
    return saved;
  }

  // ------------------------------------------------------------ transactions

  /**
   * Dry-run transfer price evaluation. Nothing is persisted, so a requester
   * can see the price, margin and floor check before committing a transaction.
   */
  async quoteTransaction(actor: IcActor, body: LooseBody) {
    requireFields(body, ['agreement_id', 'sku', 'quantity', 'unit_cost']);
    const org = actor.organization_id;
    const agreement = await this.agreementOrFail(org, body.agreement_id);
    if (agreement.status !== 'active') {
      throw new ConflictException(
        `Only an active agreement can be quoted (this one is ${agreement.status})`,
      );
    }
    const rule = await this.resolveRule(org, agreement.id, body.sku.trim());
    const quantity = requireNumber(body.quantity, 'quantity', {
      required: true,
      min: 0,
    })!;
    if (quantity <= 0) {
      throw new BadRequestException('quantity must be greater than 0');
    }
    const unitCost = requireNumber(body.unit_cost, 'unit_cost', {
      required: true,
      min: 0,
    })!;
    const method =
      requireEnum<IcPricingMethod>(
        body.pricing_method,
        'pricing_method',
        IC_PRICING_METHODS,
      ) ?? agreement.pricing_method;
    const priced = computeTransferPrice({
      quantity,
      unit_cost: unitCost,
      unit_market:
        requireNumber(body.unit_market, 'unit_market', { min: 0 }) ??
        (rule ? Number(rule.list_price) : 0),
      method,
      markup_pct:
        requireNumber(body.markup_pct, 'markup_pct', { min: 0, max: 500 }) ??
        Number(agreement.markup_pct),
      resale_margin_pct: requireNumber(body.resale_margin_pct, 'resale_margin_pct', {
        min: 0,
        max: 100,
      }),
      tax_pct:
        requireNumber(body.tax_pct, 'tax_pct', { min: 0, max: 100 }) ??
        Number(agreement.tax_pct),
      floor_price: rule ? Number(rule.floor_price) : 0,
    });
    return {
      agreement_code: agreement.code,
      sku: body.sku.trim(),
      method,
      pricing: priced,
      price_rule_found: Boolean(rule),
      currency: agreement.currency,
    };
  }

  async createTransaction(actor: IcActor, body: LooseBody) {
    requireFields(body, [
      'agreement_id',
      'sku',
      'quantity',
      'unit_cost',
      'transaction_date',
    ]);
    const org = actor.organization_id;
    const agreement = await this.agreementOrFail(org, body.agreement_id);
    if (agreement.status !== 'active') {
      throw new ConflictException(
        `Only an active agreement can raise transactions (this one is ${agreement.status})`,
      );
    }
    const rule = await this.resolveRule(org, agreement.id, body.sku.trim());
    const transactionDate = this.requireDateString(
      body.transaction_date,
      'transaction_date',
    );
    if (
      !isWithinAgreement(
        agreement.effective_from,
        agreement.effective_to,
        transactionDate,
      )
    ) {
      throw new BadRequestException(
        'transaction_date falls outside the agreement effectivity window',
      );
    }

    const quantity = requireNumber(body.quantity, 'quantity', {
      required: true,
      min: 0,
    })!;
    if (quantity <= 0) {
      throw new BadRequestException('quantity must be greater than 0');
    }
    const unitCost = requireNumber(body.unit_cost, 'unit_cost', {
      required: true,
      min: 0,
    })!;
    const unitMarket =
      requireNumber(body.unit_market, 'unit_market', { min: 0 }) ??
      (rule ? Number(rule.list_price) : 0);
    const method =
      requireEnum<IcPricingMethod>(
        body.pricing_method,
        'pricing_method',
        IC_PRICING_METHODS,
      ) ?? agreement.pricing_method;
    const markupPct =
      requireNumber(body.markup_pct, 'markup_pct', { min: 0, max: 500 }) ??
      Number(agreement.markup_pct);

    const priced = computeTransferPrice({
      quantity,
      unit_cost: unitCost,
      unit_market: unitMarket,
      method,
      markup_pct: markupPct,
      resale_margin_pct: requireNumber(
        body.resale_margin_pct,
        'resale_margin_pct',
        { min: 0, max: 100 },
      ),
      tax_pct:
        requireNumber(body.tax_pct, 'tax_pct', { min: 0, max: 100 }) ??
        Number(agreement.tax_pct),
      floor_price: rule ? Number(rule.floor_price) : 0,
    });

    if (rule && !rule.active) {
      throw new ConflictException(
        'The price rule for this SKU is inactive on this agreement',
      );
    }
    if (priced.below_floor) {
      throw new ConflictException(
        `Transfer price ${priced.unit_price} is below the configured floor ${rule?.floor_price}`,
      );
    }

    const transactionNumber = await this.nextNumber(
      this.transactions,
      org,
      'transaction_number',
      'IC',
    );

    const result = await this.dataSource.transaction(async (manager) => {
      const transaction = manager.create(IcTransaction, {
        organization_id: org,
        transaction_number: transactionNumber,
        agreement_id: agreement.id,
        price_rule_id: rule?.id ?? null,
        seller_entity: agreement.seller_entity,
        buyer_entity: agreement.buyer_entity,
        sku: body.sku.trim(),
        description:
          requireString(body.description, 'description', { max: 240 }) ??
          rule?.description ??
          '',
        quantity,
        unit: requireString(body.unit, 'unit', { max: 40 }) ?? 'EA',
        cost_amount: priced.line_cost,
        transfer_price: priced.line_price,
        tax_amount: priced.tax_amount,
        total_amount: priced.line_total,
        currency: agreement.currency,
        pricing_method: method,
        markup_pct: markupPct,
        margin_amount: priced.margin_amount,
        transaction_date: transactionDate,
        status: 'draft',
        settlement_id: null,
        notes: requireString(body.notes, 'notes', { max: 2000 }) ?? '',
        created_by: actor.id,
      });
      const saved = await manager.save(transaction);
      return saved;
    });

    await this.event(
      org,
      'transaction_created',
      `Intercompany transaction ${transactionNumber} created for ${body.sku.trim()}`,
      `Transfer price ${priced.line_price} (${method})`,
      { agreement_id: agreement.id, transaction_id: result.id },
      actor.id,
    );
    await this.log(
      actor,
      'ic_transaction_created',
      'ic_transaction',
      result.id,
      {
        transaction_number: transactionNumber,
        transfer_price: priced.line_price,
        method,
      },
    );
    await this.emit(org, 'ic.transaction.created', {
      transaction_id: result.id,
      transaction_number: transactionNumber,
    });
    return { transaction: result, pricing: priced };
  }

  async transitionTransaction(
    actor: IcActor,
    id: string,
    body: LooseBody,
  ) {
    const org = actor.organization_id;
    const next = requireEnum<IcTransactionStatus>(
      body.status,
      'status',
      IC_TRANSACTION_STATUSES,
    );
    const row = await this.transactionOrFail(org, id);
    const allowed = IC_TRANSITIONS[row.status] || [];
    if (!allowed.includes(next)) {
      throw new ConflictException(
        `Cannot move a ${row.status} transaction to ${next}; allowed: ${allowed.join(', ') || 'none'}`,
      );
    }
    if (next === 'settled' && row.settlement_id) {
      throw new ConflictException(
        'This transaction is already attached to a settlement',
      );
    }
    const from = row.status;
    row.status = next;
    const saved = await this.transactions.save(row);
    const type: IcEventType =
      next === 'confirmed'
        ? 'transaction_confirmed'
        : next === 'disputed'
          ? 'transaction_disputed'
          : next === 'cancelled'
            ? 'transaction_cancelled'
            : 'transaction_confirmed';
    await this.event(
      org,
      type,
      `Transaction ${saved.transaction_number} moved ${from} -> ${next}`,
      '',
      { agreement_id: saved.agreement_id, transaction_id: saved.id },
      actor.id,
    );
    await this.log(actor, 'ic_transaction_status', 'ic_transaction', saved.id, {
      from,
      to: next,
    });
    await this.emit(org, `ic.transaction.${next}`, {
      transaction_id: saved.id,
      transaction_number: saved.transaction_number,
    });
    return saved;
  }

  /** Match a confirmed transaction against the buyer's bookkeeping reference. */
  async matchTransaction(actor: IcActor, id: string, body: LooseBody) {
    const org = actor.organization_id;
    const row = await this.transactionOrFail(org, id);
    requireFields(body, ['buyer_reference', 'buyer_total']);
    const match = matchIntercompany({
      seller_transaction_number: row.transaction_number,
      buyer_reference: String(body.buyer_reference),
      transfer_total: Number(row.total_amount),
      buyer_total: requireNumber(body.buyer_total, 'buyer_total', {
        required: true,
        min: 0,
      })!,
      tolerance:
        requireNumber(body.tolerance, 'tolerance', { min: 0 }) ?? 0.01,
    });
    if (match.matched) {
      row.status = 'confirmed';
      await this.transactions.save(row);
    } else {
      row.status = 'disputed';
      row.notes = `${row.notes}${row.notes ? ' | ' : ''}${match.reason} (variance ${match.variance})`;
      await this.transactions.save(row);
    }
    await this.log(actor, 'ic_transaction_matched', 'ic_transaction', row.id, {
      match_reason: match.reason,
      variance: match.variance,
    });
    return { transaction: row, match };
  }

  // -------------------------------------------------------------- settlements

  async createSettlement(actor: IcActor, body: LooseBody) {
    requireFields(body, ['period']);
    const org = actor.organization_id;
    const period = requireString(body.period, 'period', {
      required: true,
      max: 7,
    })!;
    if (!isValidPeriod(period)) {
      throw new BadRequestException('period must be YYYY-MM');
    }
    const window = periodWindow(period);

    const qb = this.transactions
      .createQueryBuilder('t')
      .where('t.organization_id = :org', { org })
      .andWhere('t.status = :status', { status: 'confirmed' })
      .andWhere('t.settlement_id IS NULL')
      .andWhere('t.transaction_date >= :from', { from: window.start })
      .andWhere('t.transaction_date <= :to', { to: window.end });
    if (body.agreement_id) {
      qb.andWhere('t.agreement_id = :agreementId', {
        agreementId: body.agreement_id,
      });
    }
    const rows = await qb.getMany();
    if (rows.length === 0) {
      throw new BadRequestException(
        `No unsettled confirmed transactions fall in ${period}`,
      );
    }

    const totals = settlementTotals(rows);
    const settlementNumber = await this.nextNumber(
      this.settlements,
      org,
      'settlement_number',
      'ICS',
    );

    const result = await this.dataSource.transaction(async (manager) => {
      const settlement = manager.create(IcSettlement, {
        organization_id: org,
        settlement_number: settlementNumber,
        agreement_id: body.agreement_id ?? null,
        period,
        period_start: window.start,
        period_end: window.end,
        seller_entity: rows[0].seller_entity,
        buyer_entity: rows[0].buyer_entity,
        currency: rows[0].currency,
        ...totals,
        status: 'draft',
        notes: requireString(body.notes, 'notes', { max: 2000 }) ?? '',
        created_by: actor.id,
      });
      const saved = await manager.save(settlement);
      for (const row of rows) {
        row.settlement_id = saved.id;
        row.status = 'settled';
        await manager.save(IcTransaction, row);
      }
      return saved;
    });

    await this.event(
      org,
      'settlement_created',
      `Settlement ${settlementNumber} raised for ${period}`,
      `${totals.transaction_count} transactions, ${totals.total_amount}`,
      { settlement_id: result.id },
      actor.id,
    );
    await this.log(actor, 'ic_settlement_created', 'ic_settlement', result.id, {
      settlement_number: settlementNumber,
      period,
      total_amount: totals.total_amount,
    });
    await this.emit(org, 'ic.settlement.created', {
      settlement_id: result.id,
      settlement_number: settlementNumber,
    });
    return result;
  }

  async transitionSettlement(
    actor: IcActor,
    id: string,
    body: LooseBody,
  ) {
    const org = actor.organization_id;
    const next = requireEnum<IcSettlementStatus>(
      body.status,
      'status',
      IC_SETTLEMENT_STATUSES,
    );
    const row = await this.settlementOrFail(org, id);
    const allowed = IC_SETTLEMENT_TRANSITIONS[row.status] || [];
    if (!allowed.includes(next)) {
      throw new ConflictException(
        `Cannot move a ${row.status} settlement to ${next}; allowed: ${allowed.join(', ') || 'none'}`,
      );
    }
    if (next === 'paid') {
      const openDisputes = await this.transactions.count({
        where: { organization_id: org, settlement_id: id, status: 'disputed' },
      });
      if (openDisputes > 0) {
        throw new ConflictException(
          `${openDisputes} transaction(s) inside this settlement are still disputed`,
        );
      }
    }
    const from = row.status;
    row.status = next;
    const saved = await this.settlements.save(row);
    const type: IcEventType =
      next === 'confirmed'
        ? 'settlement_confirmed'
        : next === 'paid'
          ? 'settlement_paid'
          : 'settlement_created';
    await this.event(
      org,
      type,
      `Settlement ${saved.settlement_number} moved ${from} -> ${next}`,
      '',
      { settlement_id: saved.id },
      actor.id,
    );
    await this.log(actor, 'ic_settlement_status', 'ic_settlement', saved.id, {
      from,
      to: next,
    });
    return saved;
  }

  /**
   * Post a consolidation elimination against a settled transaction: the share
   * of intercompany profit still held in inventory is reversed.
   */
  async postElimination(
    actor: IcActor,
    id: string,
    body: LooseBody,
  ) {
    const org = actor.organization_id;
    const transaction = await this.transactionOrFail(org, id);
    if (transaction.status !== 'settled') {
      throw new ConflictException(
        'Only settled transactions can carry a consolidation elimination',
      );
    }
    const unrealisedPct = requireNumber(
      body.unrealised_pct,
      'unrealised_pct',
      { required: true, min: 0, max: 100 },
    )!;
    const eliminationType =
      requireEnum<IcEliminationType>(
        body.elimination_type,
        'elimination_type',
        IC_ELIMINATION_TYPES,
      ) ?? 'profit_in_inventory';
    const amount =
      eliminationType === 'profit_in_inventory'
        ? profitElimination({
            margin_amount: Number(transaction.margin_amount),
            unrealised_pct:unrealisedPct,
          })
        : eliminationAmount(Number(transaction.total_amount), unrealisedPct);

    const saved = await this.eliminations.save(
      this.eliminations.create({
        organization_id: org,
        settlement_id: transaction.settlement_id,
        transaction_id: transaction.id,
        transaction_number: transaction.transaction_number,
        elimination_type: eliminationType,
        currency: transaction.currency,
        amount,
        unrealised_pct: unrealisedPct,
        notes:
          requireString(body.notes, 'notes', { max: 1000 }) ??
          `Elimination on ${transaction.transaction_number}`,
        created_by: actor.id,
      }),
    );
    await this.event(
      org,
      'elimination_posted',
      `Elimination ${saved.amount} posted on ${transaction.transaction_number}`,
      `${eliminationType} at ${unrealisedPct}% unrealised`,
      {
        agreement_id: transaction.agreement_id,
        transaction_id: transaction.id,
        settlement_id: transaction.settlement_id,
      },
      actor.id,
    );
    await this.log(actor, 'ic_elimination_posted', 'ic_elimination', saved.id, {
      transaction_id: transaction.id,
      amount,
    });
    await this.emit(org, 'ic.elimination.posted', {
      elimination_id: saved.id,
      transaction_id: transaction.id,
      amount,
    });
    return saved;
  }

  // ---------------------------------------------------------------- exports

  async exportSettlements(
    actor: IcActor,
    query: LooseBody = {},
  ): Promise<string> {
    const rows = await this.listSettlements(actor, {
      ...query,
      limit: 1000,
    });
    return this.settlementsCsv(rows);
  }

  settlementsCsv(rows: IcSettlement[]): string {
    const header = [
      'settlement_number',
      'period',
      'seller_entity',
      'buyer_entity',
      'transaction_count',
      'transfer_total',
      'cost_total',
      'margin_total',
      'tax_total',
      'total_amount',
      'currency',
      'status',
    ];
    const escape = (value: unknown) => {
      const text = value === null || value === undefined ? '' : String(value);
      return /[",\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
    };
    const lines = [header.join(',')];
    for (const row of rows) {
      lines.push(
        [
          escape(row.settlement_number),
          escape(row.period),
          escape(row.seller_entity),
          escape(row.buyer_entity),
          escape(row.transaction_count),
          escape(round2(Number(row.transfer_total))),
          escape(round2(Number(row.cost_total))),
          escape(round2(Number(row.margin_total))),
          escape(round2(Number(row.tax_total))),
          escape(round2(Number(row.total_amount))),
          escape(row.currency),
          escape(row.status),
        ].join(','),
      );
    }
    return lines.join('\n');
  }
}

export const IC_WRITE_ROLES = [
  Role.OWNER,
  Role.WORKSPACE_OWNER,
  Role.SUPER_ADMIN,
  Role.ORG_ADMIN,
  Role.PROCUREMENT_MANAGER,
];