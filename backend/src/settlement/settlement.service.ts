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

import {
  Payout,
  Settlement,
  SettlementAdjustment,
  SettlementEvent,
  SettlementLine,
} from './entities';
import { AuditService } from '../audit/audit.service';
import { WebhooksService } from '../webhooks/webhooks.service';
import {
  computeLine,
  payoutBatchTotal,
  payable,
  reconcile,
  round2,
  summarize,
} from './settlement-math.util';

export interface SettlementActor {
  id: string;
  organization_id: string;
}

const MAX_ROWS = 500;

/** Seller settlement, adjustments, approval and payout lifecycle. */
@Injectable()
export class SettlementService {
  private readonly logger = new Logger(SettlementService.name);

  constructor(
    @InjectRepository(Settlement)
    private readonly settlements: Repository<Settlement>,
    @InjectRepository(SettlementLine)
    private readonly lines: Repository<SettlementLine>,
    @InjectRepository(SettlementAdjustment)
    private readonly adjustments: Repository<SettlementAdjustment>,
    @InjectRepository(Payout)
    private readonly payouts: Repository<Payout>,
    @InjectRepository(SettlementEvent)
    private readonly events: Repository<SettlementEvent>,
    private readonly audit: AuditService,
    private readonly dataSource: DataSource,
    @Optional() private readonly webhooks?: WebhooksService,
  ) {}

  private actor(userId: string, organizationId: string): SettlementActor {
    return { id: userId, organization_id: organizationId };
  }

  private async log(
    actor: SettlementActor,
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
      this.logger.warn(`settlement audit ${action} failed: ${String(error)}`);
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
      this.logger.warn(`settlement event ${topic} failed: ${String(error)}`);
    }
  }

  private async event(
    organizationId: string,
    actorId: string,
    settlementId: string,
    action: string,
    detail?: string,
  ): Promise<void> {
    await this.events.save(
      this.events.create({
        organizationId,
        settlementId,
        action,
        detail: detail || null,
        actorId,
      }),
    );
  }

  private async settlementOrThrow(organizationId: string, id: string) {
    const settlement = await this.settlements.findOne({ where: { id, organizationId } });
    if (!settlement) throw new NotFoundException('Settlement not found');
    return settlement;
  }

  private async recomputeTotals(organizationId: string, settlement: Settlement) {
    const lines = await this.lines.find({
      where: { organizationId, settlementId: settlement.id },
      order: { lineNo: 'ASC' },
    });
    const adjustments = await this.adjustments.find({
      where: { organizationId, settlementId: settlement.id },
    });
    const summary = summarize(
      lines.map((line) => ({
        order_ref: line.orderRef,
        gross_amount: Number(line.grossAmount),
        commission_rate_pct: Number(line.commissionRatePct),
        commission_amount: Number(line.commissionAmount),
        net_amount: Number(line.netAmount),
      })),
      adjustments.map((adj) => ({ type: adj.type as any, amount: Number(adj.amount) })),
    );
    settlement.grossAmount = summary.gross;
    settlement.commissionAmount = summary.commission;
    settlement.adjustmentAmount = summary.adjustments;
    settlement.netAmount = summary.net;
    return summary;
  }

  async createSettlement(userId: string, organizationId: string, input: any) {
    const actor = this.actor(userId, organizationId);
    const code = String(input.code || '').trim().toUpperCase();
    if (!code) throw new BadRequestException('code is required');
    const duplicate = await this.settlements.findOne({ where: { organizationId, code } });
    if (duplicate) throw new ConflictException(`Settlement code ${code} already exists`);
    const period = String(input.period || '').trim();
    if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(period)) {
      throw new BadRequestException('period must be YYYY-MM');
    }
    const sellerRef = String(input.seller_ref || '').trim();
    if (!sellerRef) throw new BadRequestException('seller_ref is required');
    if (!Array.isArray(input.lines) || input.lines.length === 0) {
      throw new BadRequestException('At least one line is required');
    }
    if (input.lines.length > 500) {
      throw new BadRequestException('A settlement cannot exceed 500 lines');
    }

    const computed = [];
    let lineNo = 0;
    for (const raw of input.lines) {
      lineNo += 1;
      const gross = Number(raw.gross_amount);
      if (!Number.isFinite(gross) || gross < 0) {
        throw new BadRequestException(`Line ${lineNo} gross_amount must be >= 0`);
      }
      computed.push(
        computeLine({
          order_ref: String(raw.order_ref || `LINE-${lineNo}`),
          gross_amount: gross,
          commission_rate_pct: Number(raw.commission_rate_pct) || 0,
        }),
      );
    }
    const summary = summarize(computed);

    const settlement = await this.dataSource.transaction(async (manager) => {
      const doc = manager.create(Settlement, {
        organizationId,
        code,
        sellerRef,
        period,
        currency: String(input.currency || 'INR').toUpperCase(),
        grossAmount: summary.gross,
        commissionAmount: summary.commission,
        adjustmentAmount: 0,
        netAmount: summary.net,
        status: 'draft',
        notes: input.notes || null,
      });
      const saved = await manager.save(doc);
      const lineRows = computed.map((row, index) =>
        manager.create(SettlementLine, {
          organizationId,
          settlementId: saved.id,
          lineNo: index + 1,
          orderRef: row.order_ref,
          grossAmount: row.gross_amount,
          commissionRatePct: row.commission_rate_pct,
          commissionAmount: row.commission_amount,
          netAmount: row.net_amount,
        }),
      );
      await manager.save(lineRows);
      await manager.save(
        this.events.create({
          organizationId,
          settlementId: saved.id,
          action: 'created',
          detail: `${period} · net ${summary.net}`,
          actorId: actor.id,
        }),
      );
      return saved;
    });

    await this.log(actor, 'settlement.created', 'settlement', settlement.id, { code });
    await this.emit(organizationId, 'settlement.created', {
      settlement_id: settlement.id,
      code,
      net_amount: summary.net,
    });
    return this.getSettlement(organizationId, settlement.id);
  }

  async listSettlements(
    organizationId: string,
    filters: { status?: string; sellerRef?: string; page?: number; limit?: number } = {},
  ) {
    const page = Math.max(1, filters.page || 1);
    const limit = Math.min(MAX_ROWS, Math.max(1, filters.limit || 20));
    const qb = this.settlements
      .createQueryBuilder('s')
      .where('s.organization_id = :organizationId', { organizationId });
    if (filters.status && filters.status !== 'all') {
      qb.andWhere('s.status = :status', { status: filters.status });
    }
    if (filters.sellerRef) {
      qb.andWhere('s.seller_ref = :sellerRef', { sellerRef: filters.sellerRef });
    }
    const [items, total] = await qb
      .orderBy('s.period', 'DESC')
      .skip((page - 1) * limit)
      .take(limit)
      .getManyAndCount();
    return { items, total, page, limit };
  }

  async getSettlement(organizationId: string, id: string) {
    const settlement = await this.settlementOrThrow(organizationId, id);
    const [lines, adjustments, payouts, events] = await Promise.all([
      this.lines.find({ where: { organizationId, settlementId: id }, order: { lineNo: 'ASC' } }),
      this.adjustments.find({ where: { organizationId, settlementId: id }, order: { createdAt: 'ASC' } }),
      this.payouts.find({ where: { organizationId, settlementId: id }, order: { createdAt: 'DESC' } }),
      this.events.find({ where: { organizationId, settlementId: id }, order: { createdAt: 'DESC' } }),
    ]);
    return { ...settlement, lines, adjustments, payouts, events };
  }

  async addAdjustment(userId: string, organizationId: string, id: string, input: any) {
    const actor = this.actor(userId, organizationId);
    const settlement = await this.settlementOrThrow(organizationId, id);
    if (settlement.status !== 'draft') {
      throw new BadRequestException('Adjustments can only be added to a draft settlement');
    }
    const amount = Number(input.amount);
    if (!Number.isFinite(amount) || amount < 0) {
      throw new BadRequestException('amount must be >= 0');
    }
    const reason = String(input.reason || '').trim();
    if (!reason) throw new BadRequestException('reason is required');

    await this.dataSource.transaction(async (manager) => {
      await manager.save(
        manager.create(SettlementAdjustment, {
          organizationId,
          settlementId: id,
          type: input.type,
          amount: round2(amount),
          reason,
          actorId: actor.id,
        }),
      );
      await this.recomputeTotals(organizationId, settlement);
      await manager.save(settlement);
      await manager.save(
        this.events.create({
          organizationId,
          settlementId: id,
          action: 'adjustment_added',
          detail: `${input.type} ${round2(amount)} · ${reason}`,
          actorId: actor.id,
        }),
      );
    });

    await this.log(actor, 'settlement.adjustment.added', 'settlement', id, {
      type: input.type,
      amount,
    });
    return this.getSettlement(organizationId, id);
  }

  async approveSettlement(userId: string, organizationId: string, id: string) {
    const actor = this.actor(userId, organizationId);
    const settlement = await this.settlementOrThrow(organizationId, id);
    if (settlement.status !== 'draft') {
      throw new BadRequestException('Only a draft settlement can be approved');
    }
    const lines = await this.lines.find({ where: { organizationId, settlementId: id } });
    const lineGross = round2(lines.reduce((sum, line) => sum + Number(line.grossAmount), 0));
    const lineCommission = round2(
      lines.reduce((sum, line) => sum + Number(line.commissionAmount), 0),
    );
    const check = reconcile({
      expected_gross: Number(settlement.grossAmount),
      line_gross: lineGross,
      expected_commission: Number(settlement.commissionAmount),
      line_commission: lineCommission,
    });
    if (!check.balanced) {
      throw new BadRequestException(
        `Settlement does not reconcile (gross delta ${check.gross_delta}, commission delta ${check.commission_delta})`,
      );
    }
    settlement.status = 'approved';
    settlement.approvedAt = new Date();
    await this.dataSource.transaction(async (manager) => {
      await manager.save(settlement);
      await manager.save(
        this.events.create({
          organizationId,
          settlementId: id,
          action: 'approved',
          detail: `net ${settlement.netAmount}`,
          actorId: actor.id,
        }),
      );
    });
    await this.log(actor, 'settlement.approved', 'settlement', id, {
      net_amount: Number(settlement.netAmount),
    });
    await this.emit(organizationId, 'settlement.approved', {
      settlement_id: id,
      net_amount: Number(settlement.netAmount),
    });
    return this.getSettlement(organizationId, id);
  }

  async voidSettlement(userId: string, organizationId: string, id: string, reason?: string) {
    const actor = this.actor(userId, organizationId);
    const settlement = await this.settlementOrThrow(organizationId, id);
    if (settlement.status === 'paid') {
      throw new BadRequestException('A paid settlement cannot be voided');
    }
    if (settlement.status === 'voided') {
      throw new BadRequestException('Settlement is already voided');
    }
    settlement.status = 'voided';
    settlement.notes = reason || settlement.notes;
    await this.dataSource.transaction(async (manager) => {
      await manager.save(settlement);
      await manager.update(
        Payout,
        { organizationId, settlementId: id, status: In(['scheduled', 'processing']) },
        { status: 'failed', failureReason: 'Settlement voided' },
      );
      await manager.save(
        this.events.create({
          organizationId,
          settlementId: id,
          action: 'voided',
          detail: reason,
          actorId: actor.id,
        }),
      );
    });
    await this.log(actor, 'settlement.voided', 'settlement', id, { reason });
    await this.emit(organizationId, 'settlement.voided', { settlement_id: id, reason });
    return this.getSettlement(organizationId, id);
  }

  async createPayout(userId: string, organizationId: string, id: string, input: any) {
    const actor = this.actor(userId, organizationId);
    const settlement = await this.settlementOrThrow(organizationId, id);
    if (settlement.status !== 'approved') {
      throw new BadRequestException('Only an approved settlement can be paid out');
    }
    const amount = payable(Number(settlement.netAmount));
    if (amount <= 0) {
      throw new BadRequestException('Net payable is zero or negative; nothing to pay out');
    }
    const existing = await this.payouts.findOne({
      where: { organizationId, settlementId: id },
    });
    if (existing) {
      throw new ConflictException('A payout already exists for this settlement');
    }
    const payout = await this.dataSource.transaction(async (manager) => {
      const row = manager.create(Payout, {
        organizationId,
        settlementId: id,
        sellerRef: settlement.sellerRef,
        amount,
        currency: settlement.currency,
        method: input.method || 'bank',
        status: 'scheduled',
      });
      const saved = await manager.save(row);
      await manager.save(
        this.events.create({
          organizationId,
          settlementId: id,
          action: 'payout_created',
          detail: `${amount} via ${input.method || 'bank'}`,
          actorId: actor.id,
        }),
      );
      return saved;
    });
    await this.log(actor, 'settlement.payout.created', 'payout', payout.id, { amount });
    await this.emit(organizationId, 'settlement.payout.created', {
      settlement_id: id,
      payout_id: payout.id,
      amount,
    });
    return this.getSettlement(organizationId, id);
  }

  async recordPayout(userId: string, organizationId: string, payoutId: string, reference?: string) {
    const actor = this.actor(userId, organizationId);
    const payout = await this.payouts.findOne({ where: { id: payoutId, organizationId } });
    if (!payout) throw new NotFoundException('Payout not found');
    if (payout.status !== 'scheduled' && payout.status !== 'processing') {
      throw new BadRequestException('Only a scheduled or processing payout can be marked paid');
    }
    await this.dataSource.transaction(async (manager) => {
      payout.status = 'paid';
      payout.paidAt = new Date();
      payout.reference = reference || null;
      await manager.save(payout);
      const settlement = await manager.findOne(Settlement, {
        where: { id: payout.settlementId, organizationId },
      });
      if (settlement) {
        settlement.status = 'paid';
        settlement.paidAt = new Date();
        await manager.save(settlement);
      }
      await manager.save(
        this.events.create({
          organizationId,
          settlementId: payout.settlementId,
          action: 'payout_paid',
          detail: reference,
          actorId: actor.id,
        }),
      );
    });
    await this.log(actor, 'settlement.payout.paid', 'payout', payoutId, {
      settlement_id: payout.settlementId,
    });
    await this.emit(organizationId, 'settlement.payout.paid', {
      settlement_id: payout.settlementId,
      payout_id: payoutId,
    });
    return this.getSettlement(organizationId, payout.settlementId);
  }

  async failPayout(userId: string, organizationId: string, payoutId: string, reason: string) {
    const actor = this.actor(userId, organizationId);
    const payout = await this.payouts.findOne({ where: { id: payoutId, organizationId } });
    if (!payout) throw new NotFoundException('Payout not found');
    if (payout.status === 'paid') {
      throw new BadRequestException('A paid payout cannot be failed');
    }
    const trimmed = String(reason || '').trim();
    if (!trimmed) throw new BadRequestException('reason is required');
    await this.dataSource.transaction(async (manager) => {
      payout.status = 'failed';
      payout.failureReason = trimmed;
      await manager.save(payout);
      await manager.save(
        this.events.create({
          organizationId,
          settlementId: payout.settlementId,
          action: 'payout_failed',
          detail: trimmed,
          actorId: actor.id,
        }),
      );
    });
    await this.log(actor, 'settlement.payout.failed', 'payout', payoutId, { reason: trimmed });
    await this.emit(organizationId, 'settlement.payout.failed', {
      settlement_id: payout.settlementId,
      payout_id: payoutId,
      reason: trimmed,
    });
    return this.getSettlement(organizationId, payout.settlementId);
  }

  async getDashboard(organizationId: string) {
    const settlements = await this.settlements.find({ where: { organizationId } });
    const payouts = await this.payouts.find({ where: { organizationId } });
    const outstanding = settlements
      .filter((row) => row.status === 'approved')
      .reduce((sum, row) => sum + Number(row.netAmount), 0);
    const paid = payouts
      .filter((row) => row.status === 'paid')
      .reduce((sum, row) => sum + Number(row.amount), 0);
    const batch = payoutBatchTotal(
      payouts.filter((row) => row.status === 'scheduled').map((row) => Number(row.amount)),
    );
    return {
      settlements: {
        total: settlements.length,
        draft: settlements.filter((row) => row.status === 'draft').length,
        approved: settlements.filter((row) => row.status === 'approved').length,
        paid: settlements.filter((row) => row.status === 'paid').length,
      },
      outstanding_payable: round2(outstanding),
      total_paid_out: round2(paid),
      scheduled_payout_count: batch.count,
      scheduled_payout_amount: batch.amount,
      failed_payouts: payouts.filter((row) => row.status === 'failed').length,
    };
  }

  async listEvents(organizationId: string, settlementId?: string) {
    const qb = this.events
      .createQueryBuilder('e')
      .where('e.organization_id = :organizationId', { organizationId });
    if (settlementId) qb.andWhere('e.settlement_id = :settlementId', { settlementId });
    return qb.orderBy('e.created_at', 'DESC').take(MAX_ROWS).getMany();
  }

  async exportSettlementCsv(organizationId: string, id: string) {
    const settlement = await this.settlementOrThrow(organizationId, id);
    const lines = await this.lines.find({
      where: { organizationId, settlementId: id },
      order: { lineNo: 'ASC' },
    });
    const adjustments = await this.adjustments.find({ where: { organizationId, settlementId: id } });
    const rows = [
      ['Type', 'Reference', 'Gross', 'Rate %', 'Commission', 'Net / Amount', 'Reason'],
      ...lines.map((line) => [
        'LINE',
        line.orderRef,
        Number(line.grossAmount),
        Number(line.commissionRatePct),
        Number(line.commissionAmount),
        Number(line.netAmount),
        '',
      ]),
      ...adjustments.map((adj) => [
        'ADJUSTMENT',
        adj.type,
        '',
        '',
        '',
        Number(adj.amount),
        `"${String(adj.reason).replace(/"/g, '""')}"`,
      ]),
    ];
    return {
      filename: `settlement-${settlement.code}.csv`,
      mime_type: 'text/csv',
      content: rows.map((row) => row.join(',')).join('\n'),
    };
  }
}