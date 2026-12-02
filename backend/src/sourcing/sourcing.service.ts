import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, Repository } from 'typeorm';
import { AuditService } from '../audit/audit.service';
import { OrderItem } from '../procurement/entities/order-item.entity';
import { PurchaseOrder } from '../procurement/entities/purchase-order.entity';
import {
  optionalUuid,
  requireFields,
  requireNumber,
  requireString,
} from '../utils/validation.util';
import { WebhooksService } from '../webhooks/webhooks.service';
import { SupplierDiversityService } from '../supplier-diversity/supplier-diversity.service';
import { SourcingBid, SourcingBidLineItem } from './entities/sourcing-bid.entity';
import { RFX_TYPES, RfxEvaluationWeights, RfxInvitedSupplier, RfxLineItem, RfxType, SourcingRfx } from './entities/sourcing-rfx.entity';

const round2 = (n: number): number => Math.round(n * 100) / 100;

@Injectable()
export class SourcingService {
  constructor(
    @InjectRepository(SourcingRfx)
    private readonly rfxRepo: Repository<SourcingRfx>,
    @InjectRepository(SourcingBid)
    private readonly bidRepo: Repository<SourcingBid>,
    private readonly dataSource: DataSource,
    private readonly auditService: AuditService,
    @Optional() private readonly webhooks?: WebhooksService,
    @Optional() private readonly diversity?: SupplierDiversityService,
  ) {}

  private normalizeWeights(raw: any): RfxEvaluationWeights {
    const price = Math.max(0, Number(raw?.price ?? 50));
    const lead_time = Math.max(0, Number(raw?.lead_time ?? 25));
    const quality = Math.max(0, Number(raw?.quality ?? 15));
    const terms = Math.max(0, Number(raw?.terms ?? 10));
    const sum = price + lead_time + quality + terms;
    if (sum <= 0) {
      return { price: 50, lead_time: 25, quality: 15, terms: 10 };
    }
    return {
      price: round2((price / sum) * 100),
      lead_time: round2((lead_time / sum) * 100),
      quality: round2((quality / sum) * 100),
      terms: round2((terms / sum) * 100),
    };
  }

  private computeTermsScore(bid: Pick<SourcingBid, 'payment_terms' | 'warranty_months'>): number {
    const termsLower = String(bid.payment_terms || '').toLowerCase();
    let paymentPoints = 60;
    if (termsLower.includes('90')) paymentPoints = 95;
    else if (termsLower.includes('60')) paymentPoints = 85;
    else if (termsLower.includes('45')) paymentPoints = 78;
    else if (termsLower.includes('30')) paymentPoints = 70;
    else if (termsLower.includes('advance')) paymentPoints = 40;
    const warrantyBonus = Math.min(20, Math.max(0, Number(bid.warranty_months || 0)));
    return Math.min(100, Math.round(paymentPoints * 0.8 + warrantyBonus));
  }

  private async recalculateScores(rfx: SourcingRfx): Promise<SourcingBid[]> {
    const bids = await this.bidRepo.find({
      where: { organization_id: rfx.organization_id, rfx_id: rfx.id },
      order: { created_at: 'ASC' },
    });
    if (!bids.length) return [];

    const active = bids.filter((b) => b.status !== 'rejected');
    const pool = active.length ? active : bids;
    const minPrice = Math.min(...pool.map((b) => Math.max(0.01, Number(b.total_amount))));
    const minLead = Math.min(...pool.map((b) => Math.max(1, Number(b.lead_time_days || 1))));
    const weights = this.normalizeWeights(rfx.evaluation_weights);

    for (const bid of bids) {
      const priceScore = Math.min(
        100,
        round2((minPrice / Math.max(0.01, Number(bid.total_amount))) * 100),
      );
      const deliveryScore = Math.min(
        100,
        round2((minLead / Math.max(1, Number(bid.lead_time_days || 1))) * 100),
      );
      const qualityScore = Math.min(100, Math.max(0, round2(Number(bid.quality_score || 80))));
      const termsScore = this.computeTermsScore(bid);
      const weighted = round2(
        (priceScore * weights.price +
          deliveryScore * weights.lead_time +
          qualityScore * weights.quality +
          termsScore * weights.terms) /
          100,
      );
      bid.price_score = priceScore;
      bid.delivery_score = deliveryScore;
      bid.quality_score = qualityScore;
      bid.weighted_score = weighted;
    }
    return this.bidRepo.save(bids);
  }

  async getSummary(orgId: string) {
    const [rfxs, bids] = await Promise.all([
      this.rfxRepo.find({ where: { organization_id: orgId } }),
      this.bidRepo.find({ where: { organization_id: orgId } }),
    ]);

    const activeStatuses = new Set(['published', 'evaluating']);
    const activeRfx = rfxs.filter((r) => activeStatuses.has(r.status)).length;
    const awardedRfx = rfxs.filter((r) => r.status === 'awarded');
    let awardedSpend = 0;
    let estimatedSavings = 0;

    const bidById = new Map(bids.map((b) => [b.id, b]));
    for (const rfx of awardedRfx) {
      const win = rfx.awarded_bid_id ? bidById.get(rfx.awarded_bid_id) : undefined;
      if (!win) continue;
      const winAmt = Number(win.total_amount || 0);
      awardedSpend += winAmt;
      const targetTotal = (rfx.items || []).reduce(
        (s, item) => s + Number(item.quantity || 0) * Number(item.target_unit_price || 0),
        0,
      );
      if (targetTotal > winAmt) {
        estimatedSavings += targetTotal - winAmt;
      }
    }

    return {
      total_rfx: rfxs.length,
      active_rfx: activeRfx,
      draft_rfx: rfxs.filter((r) => r.status === 'draft').length,
      awarded_rfx: awardedRfx.length,
      total_bids: bids.length,
      awarded_spend: round2(awardedSpend),
      estimated_savings: round2(estimatedSavings),
    };
  }

  async listRfx(
    orgId: string,
    filters: { status?: string; type?: string; q?: string } = {},
  ) {
    const qb = this.rfxRepo
      .createQueryBuilder('r')
      .where('r.organization_id = :orgId', { orgId });
    if (filters.status) {
      qb.andWhere('r.status = :status', { status: filters.status });
    }
    if (filters.type) {
      qb.andWhere('r.type = :type', { type: filters.type });
    }
    if (filters.q) {
      const pattern = `%${filters.q.trim().toLowerCase()}%`;
      qb.andWhere(
        '(LOWER(r.rfx_number) LIKE :pattern OR LOWER(r.title) LIKE :pattern)',
        { pattern },
      );
    }
    const items = await qb.orderBy('r.created_at', 'DESC').getMany();
    if (!items.length) return [];

    const bids = await this.bidRepo.find({ where: { organization_id: orgId } });
    const countByRfx = new Map<string, number>();
    const bestScoreByRfx = new Map<string, number>();
    for (const b of bids) {
      countByRfx.set(b.rfx_id, (countByRfx.get(b.rfx_id) || 0) + 1);
      const prev = bestScoreByRfx.get(b.rfx_id) || 0;
      if (Number(b.weighted_score) > prev) {
        bestScoreByRfx.set(b.rfx_id, Number(b.weighted_score));
      }
    }

    return items.map((r) => ({
      ...r,
      bid_count: countByRfx.get(r.id) || 0,
      top_weighted_score: bestScoreByRfx.get(r.id) || null,
    }));
  }

  async getRfxDetail(orgId: string, id: string) {
    const rfx = await this.rfxRepo.findOne({
      where: { id, organization_id: orgId },
    });
    if (!rfx) throw new NotFoundException('Sourcing RFx not found');

    const bids = await this.bidRepo.find({
      where: { organization_id: orgId, rfx_id: id },
      order: { weighted_score: 'DESC', total_amount: 'ASC' },
    });

    const targetTotal = round2(
      (rfx.items || []).reduce(
        (s, item) => s + Number(item.quantity || 0) * Number(item.target_unit_price || 0),
        0,
      ),
    );
    const lowestBidAmount = bids.length
      ? Math.min(...bids.map((b) => Number(b.total_amount)))
      : null;

    return {
      rfx,
      bids,
      analysis: {
        target_total: targetTotal,
        lowest_bid_amount: lowestBidAmount,
        potential_savings:
          lowestBidAmount !== null && targetTotal > lowestBidAmount
            ? round2(targetTotal - lowestBidAmount)
            : 0,
        bid_count: bids.length,
        recommended_bid_id: bids.find((b) => b.status !== 'rejected')?.id || null,
      },
    };
  }

  async createRfx(
    actor: any,
    body: {
      title: string;
      type?: RfxType;
      currency?: string;
      submission_deadline?: string;
      delivery_location?: string;
      payment_terms?: string;
      incoterms?: string;
      evaluation_weights?: Partial<RfxEvaluationWeights>;
      items: RfxLineItem[];
      invited_suppliers?: RfxInvitedSupplier[];
      notes?: string;
      publish?: boolean;
    },
  ): Promise<SourcingRfx> {
    const orgId = actor.organization_id;
    requireFields(body, ['title']);
    const title = requireString(body.title, 'title', { min: 2, max: 240 });
    const type: RfxType =
      body.type && RFX_TYPES.includes(body.type) ? body.type : 'rfq';

    if (!Array.isArray(body.items) || body.items.length === 0) {
      throw new BadRequestException('At least one RFx line item is required');
    }

    const items: RfxLineItem[] = body.items.slice(0, 100).map((line, i) => {
      const sku = requireString(line?.sku, `items[${i}].sku`, {
        min: 1,
        max: 100,
      });
      const component_name = requireString(
        line?.component_name,
        `items[${i}].component_name`,
        { min: 1, max: 200 },
      );
      const quantity = requireNumber(line?.quantity, `items[${i}].quantity`, {
        min: 1,
        required: true,
      })!;
      const target_unit_price = requireNumber(
        line?.target_unit_price ?? 0,
        `items[${i}].target_unit_price`,
        { min: 0 },
      )!;
      return {
        sku,
        component_name,
        specification: String(line?.specification || '').trim().slice(0, 400),
        quantity: Math.round(quantity),
        unit: String(line?.unit || 'pcs').trim().slice(0, 30) || 'pcs',
        target_unit_price: round2(target_unit_price),
      };
    });

    const invited: RfxInvitedSupplier[] = Array.isArray(body.invited_suppliers)
      ? body.invited_suppliers
          .slice(0, 50)
          .filter((s) => s?.supplier_name)
          .map((s) => {
            if (s.supplier_id) optionalUuid(s.supplier_id, 'supplier_id');
            return {
              supplier_id: s.supplier_id || null,
              supplier_name: String(s.supplier_name).trim().slice(0, 200),
              email: s.email ? String(s.email).trim().slice(0, 160) : undefined,
            };
          })
      : [];

    const prefix = type.toUpperCase();
    const rfxNumber = `${prefix}-${new Date().toISOString().slice(0, 10).replace(/-/g, '')}-${Math.floor(1000 + Math.random() * 9000)}`;
    const publishNow = Boolean(body.publish);

    const saved = await this.rfxRepo.save(
      this.rfxRepo.create({
        organization_id: orgId,
        rfx_number: rfxNumber,
        title,
        type,
        status: publishNow ? 'published' : 'draft',
        currency: String(body.currency || 'INR').trim().toUpperCase().slice(0, 10),
        submission_deadline: body.submission_deadline || null,
        delivery_location: String(body.delivery_location || '').trim().slice(0, 200),
        payment_terms: String(body.payment_terms || 'Net 30').trim().slice(0, 120),
        incoterms: String(body.incoterms || 'DAP').trim().toUpperCase().slice(0, 40),
        evaluation_weights: this.normalizeWeights(body.evaluation_weights),
        items,
        invited_suppliers: invited,
        notes: String(body.notes || '').trim().slice(0, 2000),
        created_by: actor.id || null,
        published_at: publishNow ? new Date() : null,
      }),
    );

    await this.auditService.log({
      organization_id: orgId,
      actor_user_id: actor.id,
      action: publishNow ? 'sourcing.rfx_publish' : 'sourcing.rfx_create',
      resource_type: 'sourcing_rfx',
      resource_id: saved.id,
      metadata: { rfx_number: saved.rfx_number, items: items.length },
    });

    if (publishNow) {
      await this.webhooks?.dispatchEvent(orgId, 'sourcing.rfx_published', {
        rfx_id: saved.id,
        rfx_number: saved.rfx_number,
        title: saved.title,
        type: saved.type,
        invited_count: invited.length,
      });
    }

    return saved;
  }

  async publishRfx(actor: any, id: string): Promise<SourcingRfx> {
    const orgId = actor.organization_id;
    const rfx = await this.rfxRepo.findOne({
      where: { id, organization_id: orgId },
    });
    if (!rfx) throw new NotFoundException('Sourcing RFx not found');
    if (rfx.status !== 'draft') {
      throw new ConflictException(`Cannot publish RFx from status ${rfx.status}`);
    }
    rfx.status = 'published';
    rfx.published_at = new Date();
    rfx.version += 1;
    const saved = await this.rfxRepo.save(rfx);

    await this.auditService.log({
      organization_id: orgId,
      actor_user_id: actor.id,
      action: 'sourcing.rfx_publish',
      resource_type: 'sourcing_rfx',
      resource_id: saved.id,
      metadata: { rfx_number: saved.rfx_number },
    });
    await this.webhooks?.dispatchEvent(orgId, 'sourcing.rfx_published', {
      rfx_id: saved.id,
      rfx_number: saved.rfx_number,
      title: saved.title,
    });
    return saved;
  }

  async cancelRfx(actor: any, id: string, reason?: string): Promise<SourcingRfx> {
    const orgId = actor.organization_id;
    const rfx = await this.rfxRepo.findOne({
      where: { id, organization_id: orgId },
    });
    if (!rfx) throw new NotFoundException('Sourcing RFx not found');
    if (rfx.status === 'awarded' || rfx.status === 'cancelled') {
      throw new ConflictException(`RFx is already ${rfx.status}`);
    }
    rfx.status = 'cancelled';
    if (reason) {
      rfx.notes = `${rfx.notes ? `${rfx.notes}\n` : ''}Cancelled: ${String(reason).trim().slice(0, 500)}`;
    }
    rfx.version += 1;
    const saved = await this.rfxRepo.save(rfx);
    await this.auditService.log({
      organization_id: orgId,
      actor_user_id: actor.id,
      action: 'sourcing.rfx_cancel',
      resource_type: 'sourcing_rfx',
      resource_id: saved.id,
      metadata: { reason },
    });
    return saved;
  }

  async submitBid(
    actor: any,
    rfxId: string,
    body: {
      supplier_id?: string | null;
      supplier_name: string;
      currency?: string;
      lead_time_days?: number;
      validity_days?: number;
      payment_terms?: string;
      warranty_months?: number;
      quality_score?: number;
      line_items: Array<{
        sku: string;
        component_name?: string;
        quantity?: number;
        unit_price: number;
        lead_time_days?: number;
        notes?: string;
      }>;
      notes?: string;
    },
  ) {
    const orgId = actor.organization_id;
    const rfx = await this.rfxRepo.findOne({
      where: { id: rfxId, organization_id: orgId },
    });
    if (!rfx) throw new NotFoundException('Sourcing RFx not found');
    if (!['published', 'evaluating'].includes(rfx.status)) {
      throw new ConflictException(
        `Bids cannot be submitted when RFx status is ${rfx.status}`,
      );
    }

    requireFields(body, ['supplier_name']);
    const supplierName = requireString(body.supplier_name, 'supplier_name', {
      min: 2,
      max: 300,
    });
    if (body.supplier_id) optionalUuid(body.supplier_id, 'supplier_id');

    const rfxItemBySku = new Map(
      (rfx.items || []).map((it) => [it.sku.toLowerCase(), it]),
    );
    if (!Array.isArray(body.line_items) || body.line_items.length === 0) {
      throw new BadRequestException('At least one bid line item is required');
    }

    const lineItems: SourcingBidLineItem[] = body.line_items.map((line, idx) => {
      const sku = requireString(line?.sku, `line_items[${idx}].sku`, {
        min: 1,
        max: 100,
      });
      const rfxLine = rfxItemBySku.get(sku.toLowerCase());
      const quantity = Math.round(
        requireNumber(
          line?.quantity ?? rfxLine?.quantity,
          `line_items[${idx}].quantity`,
          { min: 1, required: true },
        )!,
      );
      const unitPrice = requireNumber(
        line?.unit_price,
        `line_items[${idx}].unit_price`,
        { min: 0.01, required: true },
      )!;
      const lineTotal = round2(quantity * unitPrice);
      return {
        sku,
        component_name:
          String(line?.component_name || rfxLine?.component_name || sku).slice(
            0,
            200,
          ),
        quantity,
        unit_price: round2(unitPrice),
        line_total: lineTotal,
        lead_time_days: Math.max(
          0,
          Math.round(Number(line?.lead_time_days ?? body.lead_time_days ?? 14)),
        ),
        notes: line?.notes ? String(line.notes).slice(0, 300) : undefined,
      };
    });

    const totalAmount = round2(
      lineItems.reduce((s, li) => s + Number(li.line_total), 0),
    );
    const maxLead = Math.max(
      0,
      Math.round(
        Number(
          body.lead_time_days ??
            Math.max(...lineItems.map((l) => l.lead_time_days || 0), 14),
        ),
      ),
    );

    const created = await this.bidRepo.save(
      this.bidRepo.create({
        organization_id: orgId,
        rfx_id: rfx.id,
        supplier_id: body.supplier_id || null,
        supplier_name: supplierName,
        status: 'submitted',
        currency: String(body.currency || rfx.currency || 'INR')
          .trim()
          .toUpperCase()
          .slice(0, 10),
        total_amount: totalAmount,
        lead_time_days: maxLead,
        validity_days: Math.max(
          1,
          Math.round(Number(body.validity_days ?? 30)),
        ),
        payment_terms: String(body.payment_terms || rfx.payment_terms || 'Net 30')
          .trim()
          .slice(0, 120),
        warranty_months: Math.max(
          0,
          Math.round(Number(body.warranty_months ?? 12)),
        ),
        quality_score: Math.min(
          100,
          Math.max(0, Number(body.quality_score ?? 85)),
        ),
        line_items: lineItems,
        notes: String(body.notes || '').trim().slice(0, 1000),
        submitted_by: actor.id || null,
      }),
    );

    if (rfx.status === 'published') {
      rfx.status = 'evaluating';
      rfx.version += 1;
      await this.rfxRepo.save(rfx);
    }

    const updatedBids = await this.recalculateScores(rfx);
    const scored = updatedBids.find((b) => b.id === created.id) || created;

    await this.auditService.log({
      organization_id: orgId,
      actor_user_id: actor.id,
      action: 'sourcing.bid_submit',
      resource_type: 'sourcing_bid',
      resource_id: scored.id,
      metadata: {
        rfx_id: rfx.id,
        supplier_name: supplierName,
        total_amount: totalAmount,
        weighted_score: scored.weighted_score,
      },
    });
    await this.webhooks?.dispatchEvent(orgId, 'sourcing.bid_submitted', {
      rfx_id: rfx.id,
      rfx_number: rfx.rfx_number,
      bid_id: scored.id,
      supplier_name: supplierName,
      total_amount: totalAmount,
      weighted_score: scored.weighted_score,
    });

    return scored;
  }

  async shortlistBid(actor: any, rfx_id: string, bidId: string) {
    const orgId = actor.organization_id;
    const bid = await this.bidRepo.findOne({
      where: { id: bidId, rfx_id: rfx_id, organization_id: orgId },
    });
    if (!bid) throw new NotFoundException('Sourcing bid not found');
    if (bid.status === 'awarded' || bid.status === 'rejected') {
      throw new ConflictException(`Cannot shortlist bid in status ${bid.status}`);
    }
    bid.status = bid.status === 'shortlisted' ? 'submitted' : 'shortlisted';
    return this.bidRepo.save(bid);
  }

  async awardBid(
    actor: any,
    rfxId: string,
    bidId: string,
    body: { notes?: string; delivery_date?: string } = {},
  ) {
    const orgId = actor.organization_id;
    if (this.diversity) {
      const eligibility = await this.diversity.checkAwardEligibility(orgId, rfxId);
      if (eligibility.applicable && eligibility.enforce_on_award && !eligibility.eligible) {
        throw new ConflictException(
          `Supplier diversity requirement blocks this award: ${eligibility.reason}`,
        );
      }
    }
    const result = await this.dataSource.transaction(async (manager) => {
      const rfxRepo = manager.getRepository(SourcingRfx);
      const bidRepo = manager.getRepository(SourcingBid);
      const poRepo = manager.getRepository(PurchaseOrder);
      const orderItemRepo = manager.getRepository(OrderItem);

      const rfx = await rfxRepo.findOne({
        where: { id: rfxId, organization_id: orgId },
      });
      if (!rfx) throw new NotFoundException('Sourcing RFx not found');
      if (!['published', 'evaluating'].includes(rfx.status)) {
        throw new ConflictException(
          `Cannot award RFx in status ${rfx.status}`,
        );
      }

      const bids = await bidRepo.find({
        where: { organization_id: orgId, rfx_id: rfxId },
      });
      const winner = bids.find((b) => b.id === bidId);
      if (!winner) throw new NotFoundException('Winning bid not found');

      for (const b of bids) {
        b.status = b.id === bidId ? 'awarded' : 'rejected';
      }
      await bidRepo.save(bids);

      const expectedDate =
        body.delivery_date ||
        new Date(Date.now() + Math.max(1, winner.lead_time_days) * 86400000)
          .toISOString()
          .slice(0, 10);

      const poNumber = `PO-RFX-${new Date().toISOString().slice(0, 10).replace(/-/g, '')}-${Math.floor(1000 + Math.random() * 9000)}`;
      const po = await poRepo.save(
        poRepo.create({
          organization_id: orgId,
          po_number: poNumber,
          status: 'pending_acknowledgement',
          po_type: 'standard',
          supplier_id: winner.supplier_id || undefined,
          supplier_name: winner.supplier_name,
          total_amount: round2(Number(winner.total_amount)),
          currency: winner.currency || rfx.currency || 'INR',
          payment_terms: winner.payment_terms || rfx.payment_terms || 'Net 30',
          incoterms: rfx.incoterms || 'DAP',
          delivery_date: expectedDate,
          expected_delivery_date: new Date(expectedDate),
          notes:
            body.notes ||
            `Awarded from ${rfx.rfx_number}: ${rfx.title} (Weighted score ${winner.weighted_score}/100)`,
          tax_details: {
            subtotal: round2(Number(winner.total_amount)),
            tax_amount: 0,
            shipping_cost: 0,
            discounts: 0,
            source_rfx_id: rfx.id,
            source_bid_id: winner.id,
          },
        }),
      );

      for (const line of winner.line_items || []) {
        await orderItemRepo.save(
          orderItemRepo.create({
            purchase_order_id: po.id,
            component_name: `${line.sku} - ${line.component_name}`,
            quantity: line.quantity,
            unit_price: line.unit_price,
            total_price: line.line_total,
            lead_time_days: line.lead_time_days,
            status: 'pending',
          }),
        );
      }

      rfx.status = 'awarded';
      rfx.awarded_bid_id = winner.id;
      rfx.awarded_po_id = po.id;
      rfx.awarded_at = new Date();
      rfx.version += 1;
      const savedRfx = await rfxRepo.save(rfx);

      return { rfx: savedRfx, winning_bid: winner, purchase_order: po };
    });

    await this.auditService.log({
      organization_id: orgId,
      actor_user_id: actor.id,
      action: 'sourcing.rfx_award',
      resource_type: 'sourcing_rfx',
      resource_id: result.rfx.id,
      metadata: {
        rfx_number: result.rfx.rfx_number,
        bid_id: result.winning_bid.id,
        po_id: result.purchase_order.id,
        po_number: result.purchase_order.po_number,
        total_amount: result.purchase_order.total_amount,
      },
    });

    await this.webhooks?.dispatchEvent(orgId, 'sourcing.rfx_awarded', {
      rfx_id: result.rfx.id,
      rfx_number: result.rfx.rfx_number,
      winning_bid_id: result.winning_bid.id,
      supplier_name: result.winning_bid.supplier_name,
      po_id: result.purchase_order.id,
      po_number: result.purchase_order.po_number,
      total_amount: result.purchase_order.total_amount,
    });
    await this.webhooks?.dispatchEvent(orgId, 'po.created', {
      po_id: result.purchase_order.id,
      po_number: result.purchase_order.po_number,
      supplier_name: result.purchase_order.supplier_name,
      total_amount: result.purchase_order.total_amount,
      source: 'sourcing_rfx',
    });

    return result;
  }
}
