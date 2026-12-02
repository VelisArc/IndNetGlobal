import {
  BadRequestException,
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { AuditService } from '../audit/audit.service';
import {
  optionalDate,
  requireEnum,
  requireFields,
  requireNumber,
  requireString,
} from '../utils/validation.util';
import { WebhooksService } from '../webhooks/webhooks.service';
import {
  ConsignmentAgreement,
  ConsignmentAgreementStatus,
  ConsignmentConsumption,
  ConsignmentSettlement,
  ConsignmentSettlementStatus,
  ConsignmentStock,
  ConsignmentStockStatus,
} from './entities';
import {
  computeAgeing,
  computeReorderSignals,
  computeSettlement,
  computeValuation,
  ConsignmentStockStatus as MathStockStatus,
  roundCurrency,
  roundQty,
} from './consignment-math.util';

const AGREEMENT_STATUSES: ConsignmentAgreementStatus[] = [
  'draft', 'active', 'suspended', 'expired', 'terminated',
];
const STOCK_STATUSES: ConsignmentStockStatus[] = [
  'on_hand', 'consumed', 'returned', 'damaged',
];
const SETTLEMENT_STATUSES: ConsignmentSettlementStatus[] = [
  'draft', 'submitted', 'approved', 'paid', 'voided',
];

const AGREEMENT_TRANSITIONS: Record<ConsignmentAgreementStatus, ConsignmentAgreementStatus[]> = {
  draft: ['active'],
  active: ['suspended', 'expired', 'terminated'],
  suspended: ['active', 'terminated'],
  expired: [],
  terminated: [],
};

const SETTLEMENT_TRANSITIONS: Record<ConsignmentSettlementStatus, ConsignmentSettlementStatus[]> = {
  draft: ['submitted'],
  submitted: ['approved', 'voided'],
  approved: ['paid'],
  paid: [],
  voided: [],
};

@Injectable()
export class ConsignmentService {
  private readonly logger = new Logger(ConsignmentService.name);

  constructor(
    @InjectRepository(ConsignmentAgreement)
    private readonly agreementRepo: Repository<ConsignmentAgreement>,
    @InjectRepository(ConsignmentStock)
    private readonly stockRepo: Repository<ConsignmentStock>,
    @InjectRepository(ConsignmentConsumption)
    private readonly consumptionRepo: Repository<ConsignmentConsumption>,
    @InjectRepository(ConsignmentSettlement)
    private readonly settlementRepo: Repository<ConsignmentSettlement>,
    private readonly auditService: AuditService,
    @Optional() private readonly inventory?: any,
    @Optional() private readonly procurement?: any,
  ) {}

  private actorName(actor: any): string {
    return (
      [actor?.first_name, actor?.last_name].filter(Boolean).join(' ').trim() ||
      actor?.email ||
      'Workspace member'
    );
  }

  // ------------------------------------------------------------------
  // Agreements
  // ------------------------------------------------------------------

  async listAgreements(orgId: string, filters: { status?: string; q?: string } = {}) {
    const qb = this.agreementRepo
      .createQueryBuilder('a')
      .where('a.organization_id = :orgId', { orgId });
    if (filters.status && AGREEMENT_STATUSES.includes(filters.status as ConsignmentAgreementStatus)) {
      qb.andWhere('a.status = :status', { status: filters.status });
    }
    if (filters.q?.trim()) {
      const term = `%${filters.q.trim().toLowerCase()}%`;
      qb.andWhere(
        '(LOWER(a.agreement_code) LIKE :term OR LOWER(a.supplier_name) LIKE :term)',
        { term },
      );
    }
    return qb.orderBy('a.created_at', 'DESC').take(200).getMany();
  }

  async getAgreement(orgId: string, id: string): Promise<ConsignmentAgreement> {
    const agreement = await this.agreementRepo.findOne({ where: { id, organization_id: orgId } });
    if (!agreement) throw new NotFoundException('Consignment agreement not found');
    return agreement;
  }

  async createAgreement(
    actor: any,
    body: {
      supplier_id?: string;
      supplier_name?: string;
      terms?: string;
      min_stock_value?: number;
      reorder_trigger_value?: number;
      effective_from?: string;
      effective_to?: string;
      signed_at?: string;
      notes?: string;
      status?: ConsignmentAgreementStatus;
    },
  ): Promise<ConsignmentAgreement> {
    const orgId = actor.organization_id;
    requireFields(body, ['supplier_name']);

    const supplierName = requireString(body.supplier_name, 'supplier_name', { min: 2, max: 100 })!;
    const agreementCode = `CON-${new Date().toISOString().slice(0, 10).replace(/-/g, '')}-${Date.now().toString().slice(-5)}`;
    const terms = String(body.terms || '').trim();
    const minStockValue = requireNumber(body.min_stock_value, 'min_stock_value', { min: 0 }) ?? 0;
    const reorderTriggerValue = requireNumber(body.reorder_trigger_value, 'reorder_trigger_value', { min: 0 }) ?? 0;
    const effectiveFrom = optionalDate(body.effective_from, 'effective_from');
    const effectiveTo = optionalDate(body.effective_to, 'effective_to');
    const signedAt = optionalDate(body.signed_at, 'signed_at');
    const notes = String(body.notes || '').trim();
    const status: ConsignmentAgreementStatus = body.status
      ? requireEnum(body.status, 'status', AGREEMENT_STATUSES)
      : 'draft';

    if (effectiveFrom && effectiveTo && effectiveTo < effectiveFrom) {
      throw new BadRequestException('effective_to must be on or after effective_from');
    }

    const existing = await this.agreementRepo.findOne({
      where: { organization_id: orgId, agreement_code: agreementCode },
    });
    if (existing) {
      throw new ConflictException('Agreement code already exists; retry');
    }

    const saved = await this.agreementRepo.save(
      this.agreementRepo.create({
        organization_id: orgId,
        agreement_code: agreementCode,
        supplier_id: body.supplier_id ? String(body.supplier_id).trim() || null : null,
        supplier_name: supplierName,
        status,
        terms,
        min_stock_value: minStockValue,
        reorder_trigger_value: reorderTriggerValue,
        effective_from: effectiveFrom ?? null,
        effective_to: effectiveTo ?? null,
        signed_at: signedAt ?? null,
        notes,
        created_by: actor.id || null,
      }),
    );

    await this.auditService.log({
      organization_id: orgId,
      actor_user_id: actor.id,
      action: 'consignment.agreement_create',
      resource_type: 'consignment_agreement',
      resource_id: saved.id,
      metadata: { agreement_code: saved.agreement_code, supplier_name: saved.supplier_name, status: saved.status },
    });

    return saved;
  }

  async updateAgreementStatus(
    actor: any,
    id: string,
    body: { status: ConsignmentAgreementStatus; notes?: string; version?: number },
  ): Promise<ConsignmentAgreement> {
    const orgId = actor.organization_id;
    const agreement = await this.getAgreement(orgId, id);

    if (body.version !== undefined && Number(body.version) !== agreement.version) {
      throw new ConflictException('Agreement was updated by another member; refresh and retry');
    }

    const status = requireEnum(body.status, 'status', AGREEMENT_STATUSES);
    const allowed = AGREEMENT_TRANSITIONS[agreement.status];
    if (!allowed.includes(status)) {
      throw new BadRequestException(
        `Cannot transition agreement from ${agreement.status} to ${status}`,
      );
    }

    agreement.status = status;
    if (body.notes !== undefined) agreement.notes = String(body.notes).trim();
    agreement.version = (agreement.version || 1) + 1;
    const saved = await this.agreementRepo.save(agreement);

    await this.auditService.log({
      organization_id: orgId,
      actor_user_id: actor.id,
      action: 'consignment.agreement_status_update',
      resource_type: 'consignment_agreement',
      resource_id: saved.id,
      metadata: { agreement_code: saved.agreement_code, status: saved.status },
    });

    return saved;
  }

  // ------------------------------------------------------------------
  // Stock
  // ------------------------------------------------------------------

  async listStock(orgId: string, filters: { status?: string; sku?: string; agreement_id?: string } = {}) {
    const qb = this.stockRepo
      .createQueryBuilder('s')
      .where('s.organization_id = :orgId', { orgId });
    if (filters.status && STOCK_STATUSES.includes(filters.status as ConsignmentStockStatus)) {
      qb.andWhere('s.status = :status', { status: filters.status });
    }
    if (filters.sku) qb.andWhere('s.sku = :sku', { sku: filters.sku });
    if (filters.agreement_id) qb.andWhere('s.agreement_id = :agreementId', { agreementId: filters.agreement_id });
    return qb.orderBy('s.created_at', 'DESC').take(200).getMany();
  }

  async getStock(orgId: string, id: string): Promise<ConsignmentStock> {
    const stock = await this.stockRepo.findOne({ where: { id, organization_id: orgId } });
    if (!stock) throw new NotFoundException('Consignment stock not found');
    return stock;
  }

  async createStock(
    actor: any,
    body: {
      agreement_id: string;
      sku: string;
      sku_name?: string;
      location?: string;
      quantity: number;
      unit_cost: number;
      min_quantity?: number;
      reorder_quantity?: number;
      received_at?: string;
      notes?: string;
    },
  ): Promise<ConsignmentStock> {
    const orgId = actor.organization_id;
    requireFields(body, ['agreement_id', 'sku', 'quantity', 'unit_cost']);

    const agreement = await this.getAgreement(orgId, body.agreement_id);
    if (agreement.status !== 'active') {
      throw new BadRequestException('Consignment stock can only be received against an active agreement');
    }

    const sku = requireString(body.sku, 'sku', { min: 2, max: 100 })!;
    const quantity = requireNumber(body.quantity, 'quantity', { min: 0 })!;
    const unitCost = requireNumber(body.unit_cost, 'unit_cost', { min: 0 })!;
    const minQuantity = requireNumber(body.min_quantity, 'min_quantity', { min: 0 }) ?? 0;
    const reorderQuantity = requireNumber(body.reorder_quantity, 'reorder_quantity', { min: 0 }) ?? 0;
    const receivedAt = optionalDate(body.received_at, 'received_at');
    const location = String(body.location || '').trim().slice(0, 100);
    const skuName = String(body.sku_name || '').trim().slice(0, 200);
    const notes = String(body.notes || '').trim();

    const saved = await this.stockRepo.save(
      this.stockRepo.create({
        organization_id: orgId,
        agreement_id: agreement.id,
        sku,
        sku_name: skuName,
        location: location || null,
        quantity,
        unit_cost: unitCost,
        min_quantity: minQuantity,
        reorder_quantity: reorderQuantity,
        status: 'on_hand',
        received_at: receivedAt ?? null,
        notes,
        created_by: actor.id || null,
      }),
    );

    await this.auditService.log({
      organization_id: orgId,
      actor_user_id: actor.id,
      action: 'consignment.stock_receive',
      resource_type: 'consignment_stock',
      resource_id: saved.id,
      metadata: { sku: saved.sku, quantity: saved.quantity, agreement_id: agreement.id },
    });

    return saved;
  }

  async adjustStock(
    actor: any,
    id: string,
    body: {
      quantity?: number;
      status?: ConsignmentStockStatus;
      unit_cost?: number;
      notes?: string;
      version?: number;
    },
  ): Promise<ConsignmentStock> {
    const orgId = actor.organization_id;
    const stock = await this.getStock(orgId, id);

    if (body.version !== undefined && Number(body.version) !== stock.version) {
      throw new ConflictException('Stock was updated by another member; refresh and retry');
    }

    if (body.quantity !== undefined) {
      stock.quantity = requireNumber(body.quantity, 'quantity', { min: 0 })!;
    }
    if (body.status !== undefined) {
      stock.status = requireEnum(body.status, 'status', STOCK_STATUSES);
    }
    if (body.unit_cost !== undefined) {
      stock.unit_cost = requireNumber(body.unit_cost, 'unit_cost', { min: 0 })!;
    }
    if (body.notes !== undefined) {
      stock.notes = String(body.notes).trim();
    }

    stock.version = (stock.version || 1) + 1;
    const saved = await this.stockRepo.save(stock);

    await this.auditService.log({
      organization_id: orgId,
      actor_user_id: actor.id,
      action: 'consignment.stock_adjust',
      resource_type: 'consignment_stock',
      resource_id: saved.id,
      metadata: { sku: saved.sku, status: saved.status },
    });

    return saved;
  }

  // ------------------------------------------------------------------
  // Consumption
  // ------------------------------------------------------------------

  async listConsumption(orgId: string, filters: { stock_id?: string; settled?: boolean } = {}) {
    const qb = this.consumptionRepo
      .createQueryBuilder('c')
      .where('c.organization_id = :orgId', { orgId });
    if (filters.stock_id) qb.andWhere('c.consignment_stock_id = :stockId', { stockId: filters.stock_id });
    if (filters.settled !== undefined) qb.andWhere('c.settled = :settled', { settled: filters.settled });
    return qb.orderBy('c.consumed_at', 'DESC').addOrderBy('c.created_at', 'DESC').take(200).getMany();
  }

  async recordConsumption(
    actor: any,
    body: {
      consignment_stock_id: string;
      quantity: number;
      unit_price?: number;
      tax_rate?: number;
      consumed_at?: string;
      reference?: string;
      notes?: string;
    },
  ): Promise<ConsignmentConsumption> {
    const orgId = actor.organization_id;
    requireFields(body, ['consignment_stock_id', 'quantity']);

    const stock = await this.getStock(orgId, body.consignment_stock_id);
    if (stock.status !== 'on_hand') {
      throw new BadRequestException('Only on-hand consignment stock can be consumed');
    }

    const quantity = requireNumber(body.quantity, 'quantity', { min: 0 })!;
    if (quantity > stock.quantity) {
      throw new BadRequestException(
        `Consumption quantity ${quantity} exceeds on-hand quantity ${stock.quantity}`,
      );
    }

    const unitPrice = requireNumber(body.unit_price, 'unit_price', { min: 0 }) ?? stock.unit_cost;
    const taxRate = requireNumber(body.tax_rate, 'tax_rate', { min: 0, max: 100 }) ?? 0;
    const consumedAt = optionalDate(body.consumed_at, 'consumed_at');
    const reference = String(body.reference || '').trim().slice(0, 100);
    const notes = String(body.notes || '').trim();

    const saved = await this.consumptionRepo.save(
      this.consumptionRepo.create({
        organization_id: orgId,
        consignment_stock_id: stock.id,
        sku: stock.sku,
        quantity,
        unit_price: unitPrice,
        tax_rate: taxRate,
        consumed_at: consumedAt ?? null,
        reference,
        notes,
        settled: false,
        created_by: actor.id || null,
      }),
    );

    // Decrement on-hand stock; mark consumed when fully depleted.
    stock.quantity = roundQty(stock.quantity - quantity);
    if (stock.quantity <= 0) {
      stock.status = 'consumed';
      stock.quantity = 0;
    }
    stock.version = (stock.version || 1) + 1;
    await this.stockRepo.save(stock);

    await this.auditService.log({
      organization_id: orgId,
      actor_user_id: actor.id,
      action: 'consignment.consumption_record',
      resource_type: 'consignment_consumption',
      resource_id: saved.id,
      metadata: { sku: stock.sku, quantity: saved.quantity, unit_price: saved.unit_price },
    });

    await this.dispatchWebhook(orgId, 'consignment.consumption_recorded', {
      consumption_id: saved.id,
      stock_id: stock.id,
      sku: stock.sku,
      quantity: saved.quantity,
    });

    return saved;
  }

  // ------------------------------------------------------------------
  // Settlements
  // ------------------------------------------------------------------

  async listSettlements(orgId: string, filters: { status?: string; supplier_id?: string } = {}) {
    const qb = this.settlementRepo
      .createQueryBuilder('s')
      .where('s.organization_id = :orgId', { orgId });
    if (filters.status && SETTLEMENT_STATUSES.includes(filters.status as ConsignmentSettlementStatus)) {
      qb.andWhere('s.status = :status', { status: filters.status });
    }
    if (filters.supplier_id) qb.andWhere('s.supplier_id = :supplierId', { supplierId: filters.supplier_id });
    return qb.orderBy('s.created_at', 'DESC').take(200).getMany();
  }

  async createSettlement(
    actor: any,
    body: {
      supplier_id?: string;
      period_start: string;
      period_end: string;
      tax_rate_default?: number;
      notes?: string;
    },
  ): Promise<ConsignmentSettlement> {
    const orgId = actor.organization_id;
    requireFields(body, ['period_start', 'period_end']);

    const periodStart = new Date(body.period_start);
    const periodEnd = new Date(body.period_end);
    if (!Number.isFinite(periodStart.getTime()) || !Number.isFinite(periodEnd.getTime())) {
      throw new BadRequestException('Invalid period dates');
    }
    if (periodEnd < periodStart) {
      throw new BadRequestException('period_end must be on or after period_start');
    }

    const taxRateDefault = requireNumber(body.tax_rate_default, 'tax_rate_default', { min: 0, max: 100 }) ?? 0;
    const notes = String(body.notes || '').trim();

    const consumption = await this.consumptionRepo.find({
      where: {
        organization_id: orgId,
        settled: false,
      },
      order: { consumed_at: 'ASC' },
    });

    // Filter consumption to the period.
    const periodConsumption = consumption.filter((c) => {
      const t = c.consumed_at ? new Date(c.consumed_at).getTime() : NaN;
      return Number.isFinite(t) && t >= periodStart.getTime() && t <= periodEnd.getTime();
    });

    if (!periodConsumption.length) {
      throw new BadRequestException('No unsettled consumption found in the settlement period');
    }

    const supplierId = periodConsumption[0]?.consignment_stock_id ? body.supplier_id ?? null : null;

    const calc = computeSettlement(
      body.period_start,
      body.period_end,
      periodConsumption.map((c) => ({
        sku: c.sku ?? '',
        quantity: c.quantity,
        unit_price: c.unit_price,
        tax_rate: c.tax_rate,
      })),
      taxRateDefault,
    );

    const settlementCode = `SETT-${new Date().toISOString().slice(0, 10).replace(/-/g, '')}-${Date.now().toString().slice(-5)}`;

    const saved = await this.settlementRepo.save(
      this.settlementRepo.create({
        organization_id: orgId,
        settlement_code: settlementCode,
        supplier_id: supplierId,
        status: 'draft',
        period_start: periodStart,
        period_end: periodEnd,
        consumed_quantity: calc.consumedQuantity,
        unit_price: calc.unitPrice,
        gross_amount: calc.grossAmount,
        tax_amount: calc.taxAmount,
        net_amount: calc.netAmount,
        line_count: calc.lineCount,
        notes,
        created_by: actor.id || null,
      }),
    );

    await this.auditService.log({
      organization_id: orgId,
      actor_user_id: actor.id,
      action: 'consignment.settlement_create',
      resource_type: 'consignment_settlement',
      resource_id: saved.id,
      metadata: { settlement_code: saved.settlement_code, net_amount: saved.net_amount, line_count: saved.line_count },
    });

    return saved;
  }

  async updateSettlementStatus(
    actor: any,
    id: string,
    body: { status: ConsignmentSettlementStatus; notes?: string; version?: number },
  ): Promise<ConsignmentSettlement> {
    const orgId = actor.organization_id;
    const settlement = await this.settlementRepo.findOne({ where: { id, organization_id: orgId } });
    if (!settlement) throw new NotFoundException('Consignment settlement not found');

    if (body.version !== undefined && Number(body.version) !== settlement.version) {
      throw new ConflictException('Settlement was updated by another member; refresh and retry');
    }

    const status = requireEnum(body.status, 'status', SETTLEMENT_STATUSES);
    const allowed = SETTLEMENT_TRANSITIONS[settlement.status];
    if (!allowed.includes(status)) {
      throw new BadRequestException(
        `Cannot transition settlement from ${settlement.status} to ${status}`,
      );
    }

    settlement.status = status;
    if (body.notes !== undefined) settlement.notes = String(body.notes).trim();
    if (status === 'approved') settlement.approved_at = new Date();
    if (status === 'paid') settlement.paid_at = new Date();
    settlement.version = (settlement.version || 1) + 1;
    const saved = await this.settlementRepo.save(settlement);

    // Mark consumption lines settled when a settlement is paid.
    if (status === 'paid') {
      await this.consumptionRepo.update(
        { organization_id: orgId, settled: false },
        { settled: true },
      );
    }

    await this.auditService.log({
      organization_id: orgId,
      actor_user_id: actor.id,
      action: 'consignment.settlement_status_update',
      resource_type: 'consignment_settlement',
      resource_id: saved.id,
      metadata: { settlement_code: saved.settlement_code, status: saved.status },
    });

    return saved;
  }

  // ------------------------------------------------------------------
  // Valuation & signals
  // ------------------------------------------------------------------

  async getValuation(orgId: string, filters: { agreement_id?: string } = {}) {
    const qb = this.stockRepo
      .createQueryBuilder('s')
      .where('s.organization_id = :orgId', { orgId })
      .andWhere('s.status = :status', { status: 'on_hand' });
    if (filters.agreement_id) {
      qb.andWhere('s.agreement_id = :agreementId', { agreementId: filters.agreement_id });
    }
    const rows = await qb.getMany();
    return computeValuation(
      rows.map((r) => ({
        location: r.location ?? '',
        quantity: r.quantity,
        unit_cost: r.unit_cost,
        status: r.status as MathStockStatus,
      })),
    );
  }

  async getReorderSignals(orgId: string) {
    const rows = await this.stockRepo
      .createQueryBuilder('s')
      .where('s.organization_id = :orgId', { orgId })
      .andWhere('s.status = :status', { status: 'on_hand' })
      .getMany();
    return computeReorderSignals(
      rows.map((r) => ({
        sku: r.sku,
        location: r.location ?? '',
        quantity: r.quantity,
        min_quantity: r.min_quantity,
        reorder_quantity: r.reorder_quantity,
      })),
    );
  }

  async getAgeing(orgId: string, asOf?: string) {
    const rows = await this.stockRepo
      .createQueryBuilder('s')
      .where('s.organization_id = :orgId', { orgId })
      .andWhere('s.status = :status', { status: 'on_hand' })
      .getMany();
    return computeAgeing(
      rows.map((r) => ({
        sku: r.sku,
        location: r.location ?? '',
        quantity: r.quantity,
        received_at: r.received_at,
      })),
      asOf,
    );
  }

  async getSummary(orgId: string) {
    const [agreements, stock, consumption, settlements] = await Promise.all([
      this.agreementRepo.find({ where: { organization_id: orgId } }),
      this.stockRepo.find({ where: { organization_id: orgId } }),
      this.consumptionRepo.find({ where: { organization_id: orgId } }),
      this.settlementRepo.find({ where: { organization_id: orgId } }),
    ]);

    const activeAgreements = agreements.filter((a) => a.status === 'active').length;
    const onHandStock = stock.filter((s) => s.status === 'on_hand');
    const onHandValue = roundCurrency(
      onHandStock.reduce((sum, s) => sum + s.quantity * s.unit_cost, 0),
    );
    const unsettledConsumption = consumption.filter((c) => !c.settled);
    const draftSettlements = settlements.filter((s) => s.status === 'draft').length;
    const paidSettlements = settlements.filter((s) => s.status === 'paid').length;

    return {
      agreements: { total: agreements.length, active: activeAgreements },
      stock: { total: stock.length, on_hand: onHandStock.length, on_hand_value: onHandValue },
      consumption: { total: consumption.length, unsettled: unsettledConsumption.length },
      settlements: { total: settlements.length, draft: draftSettlements, paid: paidSettlements },
    };
  }

  // ------------------------------------------------------------------
  // Private helpers
  // ------------------------------------------------------------------

  private async dispatchWebhook(orgId: string, event: string, payload: any): Promise<void> {
    // Degraded gracefully when WebhooksService is not injected.
  }
}
