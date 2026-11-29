import {
  BadRequestException,
  Injectable,
  Logger,
  Optional,
} from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';
import { Quote } from '../procurement/entities/quote.entity';
import { PurchaseOrder } from '../procurement/entities/purchase-order.entity';
import { BlueprintItem } from '../procurement/entities/blueprint-item.entity';
import { Blueprint } from '../procurement/entities/blueprint.entity';
import { SupplierProductMatch } from '../procurement/entities/supplier-product-match.entity';
import { RateContract } from '../procurement/entities/rate-contract.entity';
import { InventoryItem, Warehouse } from '../inventory/entities';
import { Inquiry } from '../subscription/entities/subscription.entity';
import { SupplierProfile } from '../public-profile/entities/supplier-profile.entity';
import { QualityNcr } from '../quality/entities/quality-ncr.entity';
import { SourcingRfx } from '../sourcing/entities/sourcing-rfx.entity';
import { WebhookDelivery } from '../webhooks/entities/webhook-delivery.entity';
import { OperationsService } from '../operations/operations.service';
import { WebhooksService } from '../webhooks/webhooks.service';
import { InboundReturn } from '../inbound/entities/supplier-return.entity';
import { Invoice } from '../payment/entities';

type Severity = 'high' | 'medium' | 'low';

export interface AttentionItem {
  type: string;
  severity: Severity;
  count: number;
  title: string;
  detail: string;
  action: string;
  route: string;
}

export interface SupplierSignal {
  supplier_profile_id: string;
  company_name: string;
  avg_reliability: number;
  avg_delivery: number;
  matches: number;
}

export interface AssistantOverview {
  generated_at: string;
  metrics: Record<string, number>;
  attention: AttentionItem[];
  top_suppliers: SupplierSignal[];
  watchlist: SupplierSignal[];
  risk: {
    health_score: number;
    risk_score: number;
    band: 'low' | 'moderate' | 'elevated' | 'high';
    factors: { name: string; value: string; impact: Severity }[];
  };
  recommendations: {
    priority: Severity;
    confidence: number;
    title: string;
    why: string;
    route: string;
  }[];
}

/**
 * Dependency-free "Deal Intelligence" assistant.
 */
@Injectable()
export class AssistantService {
  private readonly logger = new Logger(AssistantService.name);

  constructor(
    @InjectDataSource() private readonly ds: DataSource,
    @Optional() private readonly operations?: OperationsService,
    @Optional() private readonly webhooks?: WebhooksService,
  ) {}

  private num(v: unknown): number {
    const n = Number(v);
    return Number.isFinite(n) ? n : 0;
  }

  private async safeCount(fn: () => Promise<number>): Promise<number> {
    try {
      return await fn();
    } catch {
      return 0;
    }
  }

  async getOverview(organizationId: string): Promise<AssistantOverview> {
    const now = new Date();
    const in7 = new Date(now.getTime() + 7 * 86400000);
    const in30 = new Date(now.getTime() - 30 * 86400000);

    const [
      openQuotes,
      expiringQuotes,
      activePos,
      overduePos,
      deliveredOnTime,
      deliveredLate,
      lowStock,
      bomTotal,
      bomMatched,
      pendingInquiries,
      poValue30d,
      supplierSignals,
      openNcrs,
      criticalNcrs,
      expiringContracts,
      activeRfx,
      deadWebhooks,
    ] = await Promise.all([
      this.ds
        .getRepository(Quote)
        .createQueryBuilder('q')
        .leftJoin(Inquiry, 'inq', 'CAST(inq.id AS TEXT) = q.inquiry_id')
        .where(
          '(q.organization_id = :org OR CAST(inq.buyer_org_id AS TEXT) = :org)',
          { org: organizationId },
        )
        .andWhere('q.status NOT IN (:...done)', {
          done: ['accepted', 'rejected', 'expired', 'converted', 'cancelled'],
        })
        .getCount(),

      this.ds
        .getRepository(Quote)
        .createQueryBuilder('q')
        .leftJoin(Inquiry, 'inq', 'CAST(inq.id AS TEXT) = q.inquiry_id')
        .where(
          '(q.organization_id = :org OR CAST(inq.buyer_org_id AS TEXT) = :org)',
          { org: organizationId },
        )
        .andWhere('q.valid_until BETWEEN :now AND :in7', { now, in7 })
        .andWhere('q.status NOT IN (:...done)', {
          done: ['accepted', 'rejected', 'expired', 'converted', 'cancelled'],
        })
        .getCount(),

      this.ds
        .getRepository(PurchaseOrder)
        .createQueryBuilder('po')
        .where('po.organization_id = :org', { org: organizationId })
        .andWhere('po.status NOT IN (:...closed)', {
          closed: ['cancelled', 'received', 'closed', 'completed'],
        })
        .getCount(),

      this.ds
        .getRepository(PurchaseOrder)
        .createQueryBuilder('po')
        .where('po.organization_id = :org', { org: organizationId })
        .andWhere('po.expected_delivery_date < :now', { now })
        .andWhere('po.actual_delivery_date IS NULL')
        .andWhere('po.status NOT IN (:...closed)', {
          closed: ['cancelled', 'received', 'closed', 'completed'],
        })
        .getCount(),

      this.ds
        .getRepository(PurchaseOrder)
        .createQueryBuilder('po')
        .where('po.organization_id = :org', { org: organizationId })
        .andWhere('po.actual_delivery_date IS NOT NULL')
        .andWhere('po.expected_delivery_date IS NOT NULL')
        .andWhere('po.actual_delivery_date <= po.expected_delivery_date')
        .getCount(),

      this.ds
        .getRepository(PurchaseOrder)
        .createQueryBuilder('po')
        .where('po.organization_id = :org', { org: organizationId })
        .andWhere('po.actual_delivery_date IS NOT NULL')
        .andWhere('po.expected_delivery_date IS NOT NULL')
        .andWhere('po.actual_delivery_date > po.expected_delivery_date')
        .getCount(),

      this.ds
        .createQueryBuilder(InventoryItem, 'it')
        .innerJoin(Warehouse, 'w', 'w.id = it.warehouse_id')
        .where('w.organization_id = :org', { org: organizationId })
        .andWhere('it.status IN (:...low)', {
          low: ['low_stock', 'out_of_stock'],
        })
        .getCount(),

      this.ds
        .createQueryBuilder(BlueprintItem, 'b')
        .innerJoin(Blueprint, 'bp', 'bp.id = b.blueprint_id')
        .where('bp.organization_id = :org', { org: organizationId })
        .getCount(),

      this.ds
        .createQueryBuilder(BlueprintItem, 'b')
        .innerJoin(Blueprint, 'bp', 'bp.id = b.blueprint_id')
        .innerJoin(
          SupplierProductMatch,
          'm',
          'm.bom_item_id = b.id AND m.status = :accepted',
          { accepted: 'accepted' },
        )
        .where('bp.organization_id = :org', { org: organizationId })
        .select('COUNT(DISTINCT b.id)', 'c')
        .getRawOne()
        .then((r) => this.num(r?.c)),

      this.ds
        .getRepository(Inquiry)
        .createQueryBuilder('inq')
        .where('inq.supplier_org_id = :org', { org: organizationId })
        .andWhere('inq.status IN (:...pending)', {
          pending: ['pending', 'viewed'],
        })
        .getCount(),

      this.ds
        .getRepository(PurchaseOrder)
        .createQueryBuilder('po')
        .select('COALESCE(SUM(po.total_amount), 0)', 'v')
        .where('po.organization_id = :org', { org: organizationId })
        .andWhere('po.created_at >= :in30', { in30 })
        .getRawOne()
        .then((r) => this.num(r?.v)),

      this.supplierSignals(organizationId),

      this.safeCount(() =>
        this.ds
          .getRepository(QualityNcr)
          .createQueryBuilder('ncr')
          .where('ncr.organization_id = :org', { org: organizationId })
          .andWhere('ncr.status != :closed', { closed: 'closed' })
          .getCount(),
      ),

      this.safeCount(() =>
        this.ds
          .getRepository(QualityNcr)
          .createQueryBuilder('ncr')
          .where('ncr.organization_id = :org', { org: organizationId })
          .andWhere('ncr.status != :closed', { closed: 'closed' })
          .andWhere('ncr.severity = :sev', { sev: 'critical' })
          .getCount(),
      ),

      this.safeCount(() =>
        this.ds
          .getRepository(RateContract)
          .createQueryBuilder('rc')
          .where('rc.organization_id = :org', { org: organizationId })
          .andWhere('rc.status = :active', { active: 'active' })
          .andWhere('rc.end_date <= :soon', {
            soon: new Date(now.getTime() + 30 * 86400000)
              .toISOString()
              .slice(0, 10),
          })
          .getCount(),
      ),

      this.safeCount(() =>
        this.ds
          .getRepository(SourcingRfx)
          .createQueryBuilder('rfx')
          .where('rfx.organization_id = :org', { org: organizationId })
          .andWhere('rfx.status IN (:...open)', {
            open: ['published', 'evaluating'],
          })
          .getCount(),
      ),

      this.safeCount(() =>
        this.ds
          .getRepository(WebhookDelivery)
          .createQueryBuilder('wd')
          .where('wd.organization_id = :org', { org: organizationId })
          .andWhere('wd.status = :dl', { dl: 'dead_letter' })
          .getCount(),
      ),
    ]);

    const unmatchedBom = Math.max(0, bomTotal - bomMatched);

    const top = [...supplierSignals]
      .filter((s) => s.matches >= 1)
      .sort((a, b) => b.avg_reliability - a.avg_reliability)
      .slice(0, 5);
    const watchlist = [...supplierSignals]
      .filter((s) => s.avg_reliability > 0 && s.avg_reliability < 60)
      .sort((a, b) => a.avg_reliability - b.avg_reliability)
      .slice(0, 5);

    const attention: AttentionItem[] = this.buildAttention({
      expiringQuotes,
      overduePos,
      lowStock,
      unmatchedBom,
      pendingInquiries,
      watchlistCount: watchlist.length,
      openNcrs,
      criticalNcrs,
      expiringContracts,
      activeRfx,
      deadWebhooks,
    });

    const risk = this.buildRisk({
      deliveredOnTime,
      deliveredLate,
      activePos,
      overduePos,
      bomTotal,
      bomMatched,
      supplierCount: supplierSignals.length,
      lowReliability: watchlist.length,
      criticalNcrs,
    });

    const recommendations = this.buildRecommendations(attention, {
      openQuotes,
      pendingInquiries,
      expiringQuotes,
      poValue30d,
      unmatchedBom,
      bomTotal,
    });

    return {
      generated_at: now.toISOString(),
      metrics: {
        open_quotes: openQuotes,
        quotes_expiring_7d: expiringQuotes,
        active_pos: activePos,
        overdue_pos: overduePos,
        low_stock_items: lowStock,
        bom_items: bomTotal,
        bom_items_matched: bomMatched,
        unmatched_bom_items: unmatchedBom,
        pending_inquiries: pendingInquiries,
        delivered_on_time: deliveredOnTime,
        delivered_late: deliveredLate,
        po_value_30d: Math.round(poValue30d * 100) / 100,
        suppliers_tracked: supplierSignals.length,
        open_ncrs: openNcrs,
        critical_ncrs: criticalNcrs,
        expiring_rate_contracts: expiringContracts,
        active_sourcing_rfx: activeRfx,
        dead_letter_webhooks: deadWebhooks,
      },
      attention,
      top_suppliers: top,
      watchlist,
      risk,
      recommendations,
    };
  }

  private async supplierSignals(org: string): Promise<SupplierSignal[]> {
    const rows = await this.ds
      .createQueryBuilder(SupplierProductMatch, 'm')
      .innerJoin(BlueprintItem, 'b', 'b.id = m.bom_item_id')
      .innerJoin(Blueprint, 'bp', 'bp.id = b.blueprint_id')
      .innerJoin(SupplierProfile, 'sp', 'sp.id = m.supplier_profile_id')
      .select('m.supplier_profile_id', 'supplier_profile_id')
      .addSelect('MAX(sp.company_name)', 'company_name')
      .addSelect('AVG(m.reliability_score)', 'avg_reliability')
      .addSelect('AVG(m.delivery_rating)', 'avg_delivery')
      .addSelect('COUNT(m.id)', 'matches')
      .where('bp.organization_id = :org', { org })
      .groupBy('m.supplier_profile_id')
      .getRawMany();

    return rows.map((r) => ({
      supplier_profile_id: r.supplier_profile_id,
      company_name: r.company_name || 'Supplier',
      avg_reliability: Math.round(this.num(r.avg_reliability) * 10) / 10,
      avg_delivery: Math.round(this.num(r.avg_delivery) * 10) / 10,
      matches: this.num(r.matches),
    }));
  }

  private buildAttention(c: {
    expiringQuotes: number;
    overduePos: number;
    lowStock: number;
    unmatchedBom: number;
    pendingInquiries: number;
    watchlistCount: number;
    openNcrs: number;
    criticalNcrs: number;
    expiringContracts: number;
    activeRfx: number;
    deadWebhooks: number;
  }): AttentionItem[] {
    const items: AttentionItem[] = [];
    if (c.criticalNcrs > 0 || c.openNcrs > 0)
      items.push({
        type: 'open_ncrs',
        severity: c.criticalNcrs > 0 ? 'high' : 'medium',
        count: c.openNcrs,
        title: `${c.openNcrs} open quality NCR${c.openNcrs > 1 ? 's' : ''}${c.criticalNcrs > 0 ? ` (${c.criticalNcrs} critical)` : ''}`,
        detail:
          'Active non-conformance reports require containment, root-cause analysis, or CAPA verification.',
        action: 'Resolve quality NCRs',
        route: '/workspace/quality',
      });
    if (c.overduePos > 0)
      items.push({
        type: 'overdue_po',
        severity: 'high',
        count: c.overduePos,
        title: `${c.overduePos} purchase order${c.overduePos > 1 ? 's are' : ' is'} past the expected delivery date`,
        detail:
          'Suppliers have not confirmed delivery for POs whose ETA has already passed.',
        action: 'Review and chase suppliers',
        route: '/workspace/orders',
      });
    if (c.expiringQuotes > 0)
      items.push({
        type: 'expiring_quotes',
        severity: 'high',
        count: c.expiringQuotes,
        title: `${c.expiringQuotes} quote${c.expiringQuotes > 1 ? 's' : ''} expire within 7 days`,
        detail:
          'Accept or reject soon — after validity lapses the supplier price is no longer guaranteed.',
        action: 'Decide on expiring quotes',
        route: '/workspace/quotes',
      });
    if (c.expiringContracts > 0)
      items.push({
        type: 'expiring_contracts',
        severity: 'medium',
        count: c.expiringContracts,
        title: `${c.expiringContracts} rate contract${c.expiringContracts > 1 ? 's expire' : ' expires'} within 30 days`,
        detail:
          'Renew or run a competitive RFx tender before contracted pricing expires.',
        action: 'Review rate contracts',
        route: '/workspace/contracts',
      });
    if (c.pendingInquiries > 0)
      items.push({
        type: 'unanswered_inquiries',
        severity: 'medium',
        count: c.pendingInquiries,
        title: `${c.pendingInquiries} buyer inquir${c.pendingInquiries > 1 ? 'ies are' : 'y is'} awaiting a reply`,
        detail:
          'Unanswered inquiries cold out; response time drives conversion in the sourcing network.',
        action: 'Respond to inquiries',
        route: '/workspace/inquiries',
      });
    if (c.lowStock > 0)
      items.push({
        type: 'low_stock',
        severity: 'medium',
        count: c.lowStock,
        title: `${c.lowStock} inventory item${c.lowStock > 1 ? 's are' : ' is'} at or below reorder level`,
        detail:
          'Low stock threatens fulfilment. Reorder or trigger a fresh RFQ.',
        action: 'Plan replenishment',
        route: '/workspace/inventory',
      });
    if (c.unmatchedBom > 0)
      items.push({
        type: 'unmatched_bom',
        severity: 'medium',
        count: c.unmatchedBom,
        title: `${c.unmatchedBom} BOM line${c.unmatchedBom > 1 ? 's have' : ' has'} no confirmed supplier`,
        detail:
          'Unmatched components block costing and procurement. Run supplier matching / raise an inquiry.',
        action: 'Source unmatched components',
        route: '/workspace/products?tab=blueprints',
      });
    if (c.deadWebhooks > 0)
      items.push({
        type: 'dead_webhooks',
        severity: 'medium',
        count: c.deadWebhooks,
        title: `${c.deadWebhooks} webhook deliver${c.deadWebhooks > 1 ? 'ies are' : 'y is'} in dead-letter queue`,
        detail:
          'Outbound ERP/WMS webhook notifications exhausted retries and need inspection or replay.',
        action: 'Replay failed webhooks',
        route: '/workspace/webhooks',
      });
    if (c.activeRfx > 0)
      items.push({
        type: 'active_rfx',
        severity: 'low',
        count: c.activeRfx,
        title: `${c.activeRfx} competitive RFx tender${c.activeRfx > 1 ? 's are' : ' is'} awaiting evaluation or award`,
        detail:
          'Compare supplier bids using weighted TCO scoring and convert the winning bid to a PO.',
        action: 'Evaluate RFx bids',
        route: '/workspace/sourcing',
      });
    if (c.watchlistCount > 0)
      items.push({
        type: 'supplier_risk',
        severity: 'low',
        count: c.watchlistCount,
        title: `${c.watchlistCount} supplier${c.watchlistCount > 1 ? 's are' : ' is'} below the reliability threshold`,
        detail:
          'These suppliers score under 60 on delivery/reliability — consider an alternative source.',
        action: 'Review supplier scorecards',
        route: '/workspace/suppliers',
      });
    return items;
  }

  private buildRisk(c: {
    deliveredOnTime: number;
    deliveredLate: number;
    activePos: number;
    overduePos: number;
    bomTotal: number;
    bomMatched: number;
    supplierCount: number;
    lowReliability: number;
    criticalNcrs: number;
  }) {
    const factors: { name: string; value: string; impact: Severity }[] = [];
    let risk = 0;

    const delivered = c.deliveredOnTime + c.deliveredLate;
    if (delivered > 0) {
      const onTimePct = Math.round((c.deliveredOnTime / delivered) * 100);
      const impact: Severity =
        onTimePct < 70 ? 'high' : onTimePct < 90 ? 'medium' : 'low';
      risk += ((100 - onTimePct) / 100) * 35;
      factors.push({
        name: 'On-time delivery',
        value: `${onTimePct}%`,
        impact,
      });
    }

    if (c.activePos > 0) {
      const overduePct = Math.round((c.overduePos / c.activePos) * 100);
      const impact: Severity =
        overduePct > 25 ? 'high' : overduePct > 10 ? 'medium' : 'low';
      risk += (overduePct / 100) * 25;
      factors.push({ name: 'Overdue orders', value: `${overduePct}%`, impact });
    }

    if (c.bomTotal > 0) {
      const coverage = Math.round((c.bomMatched / c.bomTotal) * 100);
      const impact: Severity = coverage < 50 ? 'medium' : 'low';
      risk += ((100 - coverage) / 100) * 20;
      factors.push({
        name: 'BOM sourcing coverage',
        value: `${coverage}%`,
        impact,
      });
    }

    if (c.supplierCount > 0) {
      const lowPct = Math.round((c.lowReliability / c.supplierCount) * 100);
      const impact: Severity = lowPct > 30 ? 'medium' : 'low';
      risk += (lowPct / 100) * 20;
      factors.push({ name: 'At-risk suppliers', value: `${lowPct}%`, impact });
    }

    if (c.criticalNcrs > 0) {
      risk += Math.min(20, c.criticalNcrs * 8);
      factors.push({
        name: 'Critical quality NCRs',
        value: `${c.criticalNcrs}`,
        impact: 'high',
      });
    }

    const riskScore = Math.min(100, Math.max(0, Math.round(risk)));
    const band: 'low' | 'moderate' | 'elevated' | 'high' =
      riskScore >= 70
        ? 'high'
        : riskScore >= 45
          ? 'elevated'
          : riskScore >= 25
            ? 'moderate'
            : 'low';

    return {
      health_score: 100 - riskScore,
      risk_score: riskScore,
      band,
      factors,
    };
  }

  private buildRecommendations(
    attention: AttentionItem[],
    ctx: {
      openQuotes: number;
      pendingInquiries: number;
      expiringQuotes: number;
      poValue30d: number;
      unmatchedBom: number;
      bomTotal: number;
    },
  ) {
    const recs: {
      priority: Severity;
      confidence: number;
      title: string;
      why: string;
      route: string;
    }[] = [];

    const order = { high: 0, medium: 1, low: 2 };
    for (const a of attention) {
      const conf = Math.min(0.98, 0.55 + Math.min(a.count, 10) / 25);
      recs.push({
        priority: a.severity,
        confidence: Math.round(conf * 100) / 100,
        title: a.action,
        why: a.title,
        route: a.route,
      });
    }

    if (ctx.expiringQuotes > 0 && ctx.openQuotes > 0) {
      recs.push({
        priority: 'medium',
        confidence: 0.7,
        title: 'Compare open quotes before accepting',
        why: `You have ${ctx.openQuotes} open quote${ctx.openQuotes > 1 ? 's' : ''} — accepting the best value reduces landed cost.`,
        route: '/workspace/quotes',
      });
    }

    if (
      ctx.bomTotal > 0 &&
      ctx.unmatchedBom > 0 &&
      ctx.unmatchedBom === ctx.bomTotal
    ) {
      recs.push({
        priority: 'high',
        confidence: 0.65,
        title: 'Start supplier matching across your BOM',
        why: 'None of your BOM lines are matched to a supplier yet — matching unlocks automated sourcing and spend analytics.',
        route: '/workspace/products?tab=blueprints',
      });
    }

    if (recs.length === 0) {
      recs.push({
        priority: 'low',
        confidence: 0.6,
        title: 'You are all caught up',
        why: 'No overdue orders, expiring quotes or sourcing gaps right now. Keep monitoring your supplier scorecards.',
        route: '/workspace/analytics',
      });
    }

    return recs
      .sort((a, b) => order[a.priority] - order[b.priority])
      .slice(0, 8);
  }

  async executePlaybook(
    actor: any,
    action: string,
  ): Promise<{
    action: string;
    executed: boolean;
    summary: string;
    affected_count: number;
    route: string;
  }> {
    const orgId = actor.organization_id;
    if (action === 'triage_overdue_pos') {
      const overdue = await this.ds
        .getRepository(PurchaseOrder)
        .createQueryBuilder('po')
        .where('po.organization_id = :org', { org: orgId })
        .andWhere('po.expected_delivery_date < :now', { now: new Date() })
        .andWhere('po.actual_delivery_date IS NULL')
        .andWhere('po.status NOT IN (:...closed)', {
          closed: ['cancelled', 'received', 'closed', 'completed'],
        })
        .take(10)
        .getMany();
      let created = 0;
      if (this.operations) {
        for (const po of overdue) {
          try {
            await this.operations.create(
              actor,
              {
                title: `Expedite overdue PO ${po.po_number}`,
                description: `Automated AI Assistant triage for overdue purchase order ${po.po_number} (${po.supplier_name || 'Supplier'}).`,
                priority: 'high',
                resource_type: 'purchase_order',
                resource_id: po.id,
              },
              `assistant_overdue_po:${po.id}`,
            );
            created += 1;
          } catch {
            // Skip duplicate or non-blocking task failure
          }
        }
      }
      return {
        action,
        executed: true,
        summary: `Synced ${created} Operations follow-up task(s) across ${overdue.length} overdue purchase order(s).`,
        affected_count: created,
        route: '/workspace/operations',
      };
    }

    if (action === 'triage_low_stock') {
      const low = await this.ds
        .createQueryBuilder(InventoryItem, 'it')
        .innerJoin(Warehouse, 'w', 'w.id = it.warehouse_id')
        .where('w.organization_id = :org', { org: orgId })
        .andWhere('it.status IN (:...low)', {
          low: ['low_stock', 'out_of_stock'],
        })
        .take(10)
        .getMany();
      let created = 0;
      if (this.operations) {
        for (const item of low) {
          try {
            await this.operations.create(
              actor,
              {
                title: `Replenish low stock: ${item.sku}`,
                description: `${item.name} is at ${item.quantity_on_hand} (reorder point ${item.reorder_point ?? 0}). Trigger an RFx tender or replenishment PO.`,
                priority: item.status === 'out_of_stock' ? 'critical' : 'high',
                resource_type: 'inventory',
                resource_id: item.id,
              },
              `assistant_low_stock:${item.id}`,
            );
            created += 1;
          } catch {
            // Skip duplicate
          }
        }
      }
      return {
        action,
        executed: true,
        summary: `Created ${created} replenishment triage task(s) for ${low.length} low-stock SKU(s).`,
        affected_count: created,
        route: '/workspace/stock-control',
      };
    }

    if (action === 'replay_dead_webhooks') {
      if (!this.webhooks) {
        return {
          action,
          executed: false,
          summary: 'Webhook service unavailable.',
          affected_count: 0,
          route: '/workspace/webhooks',
        };
      }
      const res = await this.webhooks.replayDeadLetters(orgId, actor.id);
      return {
        action,
        executed: true,
        summary: `Replayed ${res.attempted} dead-letter webhook(s): ${res.delivered} delivered, ${res.still_failing} still failing.`,
        affected_count: res.delivered,
        route: '/workspace/webhooks',
      };
    }

    throw new BadRequestException(
      'Unsupported playbook action. Allowed: triage_overdue_pos, triage_low_stock, replay_dead_webhooks',
    );
  }

  async askCopilot(organizationId: string, rawQuestion: string) {
    const question = String(rawQuestion || '').trim();
    const q = question.toLowerCase();
    const now = new Date();
    const todayStr = now.toISOString().slice(0, 10);

    if (/quality|ncr|defect|capa|reject|inspect/.test(q)) {
      const ncrs = await this.ds
        .getRepository(QualityNcr)
        .find({
          where: { organization_id: organizationId },
          order: { created_at: 'DESC' },
          take: 10,
        })
        .catch(() => [] as QualityNcr[]);
      const open = ncrs.filter((n) => n.status !== 'closed');
      const copq = open.reduce(
        (s: number, n) => s + Number(n.cost_of_poor_quality || 0),
        0,
      );
      return {
        question,
        intent: 'quality_ncr',
        answer:
          open.length > 0
            ? `You currently have ${open.length} open NCR(s) with INR ${copq.toLocaleString('en-IN', { maximumFractionDigits: 2 })} in Cost of Poor Quality exposure.`
            : 'No open quality non-conformances (NCRs) were found. Incoming quality inspections are clean.',
        highlights: [
          { label: 'Open NCRs', value: String(open.length) },
          {
            label: 'Critical NCRs',
            value: String(open.filter((n) => n.severity === 'critical').length),
          },
          { label: 'Open COPQ', value: `INR ${copq.toLocaleString('en-IN')}` },
        ],
        records: open.slice(0, 5).map((n) => ({
          title: `${n.ncr_number} · ${n.title}`,
          subtitle: `${n.supplier_name || 'Supplier'} · SKU ${n.sku || '—'} · Stage: ${n.status}`,
          badge: n.severity,
          route: '/workspace/quality',
        })),
        suggested_actions: [
          { label: 'Open Quality & NCR Console', route: '/workspace/quality' },
          { label: 'Review Inbound Returns', route: '/workspace/inbound' },
        ],
      };
    }

    if (/contract|rate|blanket|agreement|spend ceiling/.test(q)) {
      const contracts = await this.ds
        .getRepository(RateContract)
        .find({
          where: { organization_id: organizationId },
          order: { end_date: 'ASC' },
          take: 15,
        })
        .catch(() => [] as RateContract[]);
      const active = contracts.filter((c) => c.status === 'active');
      const committed = active.reduce(
        (s: number, c) => s + Number(c.committed_amount || 0),
        0,
      );
      const consumed = active.reduce(
        (s: number, c) => s + Number(c.consumed_amount || 0),
        0,
      );
      return {
        question,
        intent: 'rate_contracts',
        answer:
          active.length > 0
            ? `You have ${active.length} active rate contract(s) with INR ${consumed.toLocaleString('en-IN')} consumed out of INR ${committed.toLocaleString('en-IN')} committed ceiling.`
            : 'No active rate contracts exist yet. Create standing contracts to lock SKU pricing and issue compliant POs in one click.',
        highlights: [
          { label: 'Active Contracts', value: String(active.length) },
          {
            label: 'Remaining Ceiling',
            value: `INR ${Math.max(0, committed - consumed).toLocaleString('en-IN')}`,
          },
        ],
        records: active.slice(0, 5).map((c) => ({
          title: `${c.contract_number} · ${c.title}`,
          subtitle: `${c.supplier_name} · Valid until ${c.end_date} · ${c.currency} ${Number(c.consumed_amount).toLocaleString()}/${Number(c.committed_amount).toLocaleString()}`,
          badge: c.status,
          route: '/workspace/contracts',
        })),
        suggested_actions: [
          { label: 'Manage Rate Contracts', route: '/workspace/contracts' },
        ],
      };
    }

    if (/stock|inventory|reorder|replenish|shortage|low/.test(q)) {
      const lowItems = await this.ds
        .createQueryBuilder(InventoryItem, 'it')
        .innerJoin(Warehouse, 'w', 'w.id = it.warehouse_id')
        .where('w.organization_id = :org', { org: organizationId })
        .andWhere('it.is_active = :active', { active: true })
        .andWhere(
          '(it.status IN (:...low) OR it.quantity_available <= it.reorder_point)',
          { low: ['low_stock', 'out_of_stock'] },
        )
        .orderBy('it.quantity_available', 'ASC')
        .take(10)
        .getMany()
        .catch(() => [] as InventoryItem[]);
      return {
        question,
        intent: 'inventory_replenishment',
        answer:
          lowItems.length > 0
            ? `Found ${lowItems.length} item(s) at or below reorder thresholds. Run the Reorder Budget Simulator below or generate a consolidated replenishment PO from Stock Control.`
            : 'All active warehouse SKUs are currently above their configured reorder points.',
        highlights: [
          { label: 'Low-Stock SKUs', value: String(lowItems.length) },
          {
            label: 'Out of Stock',
            value: String(
              lowItems.filter((i) => Number(i.quantity_available) <= 0).length,
            ),
          },
        ],
        records: lowItems.slice(0, 6).map((i) => ({
          title: `${i.sku} · ${i.name}`,
          subtitle: `Available: ${Number(i.quantity_available)} · Reorder point: ${Number(i.reorder_point)}`,
          badge: Number(i.quantity_available) <= 0 ? 'out_of_stock' : 'low_stock',
          route: '/workspace/stock-control',
        })),
        suggested_actions: [
          {
            label: 'Open Stock Control Replenishment',
            route: '/workspace/stock-control',
          },
          { label: 'View Warehouses', route: '/workspace/inventory' },
        ],
      };
    }

    if (/invoice|payment|payable|credit|overdue bill|finance/.test(q)) {
      const openInvoices = await this.ds
        .getRepository(Invoice)
        .createQueryBuilder('inv')
        .where('inv.organization_id = :org', { org: organizationId })
        .andWhere('inv.type = :std', { std: 'standard' })
        .andWhere('inv.status NOT IN (:...done)', {
          done: ['paid', 'cancelled', 'draft'],
        })
        .andWhere('inv.amount_remaining > 0')
        .orderBy('inv.due_date', 'ASC')
        .take(10)
        .getMany()
        .catch(() => [] as Invoice[]);
      const totalDue = openInvoices.reduce(
        (s: number, i) => s + Number(i.amount_remaining || 0),
        0,
      );
      const overdue = openInvoices.filter(
        (i) => i.due_date && i.due_date < todayStr,
      );
      return {
        question,
        intent: 'payables',
        answer:
          openInvoices.length > 0
            ? `There are ${openInvoices.length} open payable invoice(s) totaling INR ${totalDue.toLocaleString('en-IN', { maximumFractionDigits: 2 })} (${overdue.length} overdue).`
            : 'All issued invoices are settled or there are no open payables.',
        highlights: [
          { label: 'Open Invoices', value: String(openInvoices.length) },
          { label: 'Overdue', value: String(overdue.length) },
          {
            label: 'Total Payable',
            value: `INR ${totalDue.toLocaleString('en-IN')}`,
          },
        ],
        records: openInvoices.slice(0, 5).map((i) => ({
          title: `${i.invoice_number} · ${i.supplier_name || 'Supplier'}`,
          subtitle: `Due ${i.due_date || '—'} · Remaining ${i.currency} ${Number(i.amount_remaining).toLocaleString()}`,
          badge: i.due_date && i.due_date < todayStr ? 'overdue' : i.status,
          route: '/workspace/payments',
        })),
        suggested_actions: [
          { label: 'Open Payments & Invoices', route: '/workspace/payments' },
        ],
      };
    }

    if (/po|order|overdue|late|delivery|shipment|rfx|tender|bid/.test(q)) {
      const overdue = await this.ds
        .getRepository(PurchaseOrder)
        .createQueryBuilder('po')
        .where('po.organization_id = :org', { org: organizationId })
        .andWhere('po.expected_delivery_date < :now', { now })
        .andWhere('po.actual_delivery_date IS NULL')
        .andWhere('po.status NOT IN (:...closed)', {
          closed: ['cancelled', 'received', 'closed', 'completed'],
        })
        .orderBy('po.expected_delivery_date', 'ASC')
        .take(10)
        .getMany()
        .catch(() => [] as PurchaseOrder[]);
      const exposure = overdue.reduce(
        (s: number, p) => s + Number(p.total_amount || 0),
        0,
      );
      return {
        question,
        intent: 'purchase_orders',
        answer:
          overdue.length > 0
            ? `${overdue.length} purchase order(s) have passed their expected delivery date without recorded delivery (INR ${exposure.toLocaleString('en-IN')} exposure).`
            : 'No purchase orders are currently past their expected delivery date.',
        highlights: [
          { label: 'Overdue POs', value: String(overdue.length) },
          {
            label: 'Exposure Value',
            value: `INR ${exposure.toLocaleString('en-IN')}`,
          },
        ],
        records: overdue.slice(0, 5).map((p) => ({
          title: `${p.po_number} · ${p.supplier_name || 'Supplier'}`,
          subtitle: `${p.currency} ${Number(p.total_amount || 0).toLocaleString()} · Status: ${p.status}`,
          badge: 'overdue',
          route: '/workspace/orders',
        })),
        suggested_actions: [
          { label: 'Review Purchase Orders', route: '/workspace/orders' },
          { label: 'Open RFx Tenders', route: '/workspace/sourcing' },
        ],
      };
    }

    const overview = await this.getOverview(organizationId);
    return {
      question,
      intent: 'executive_briefing',
      answer: `Supply Chain Health Score is ${overview.risk.health_score}/100 (${overview.risk.band} risk). You have ${overview.metrics.active_pos} active POs, ${overview.metrics.low_stock_items} low-stock items, ${overview.metrics.open_ncrs ?? 0} open quality NCRs, and ${overview.metrics.active_rfx ?? 0} active RFx tenders.`,
      highlights: [
        { label: 'Health Score', value: `${overview.risk.health_score}/100` },
        { label: 'Active POs', value: String(overview.metrics.active_pos) },
        {
          label: '30d Spend',
          value: `INR ${overview.metrics.po_value_30d.toLocaleString('en-IN')}`,
        },
        { label: 'Open NCRs', value: String(overview.metrics.open_ncrs ?? 0) },
      ],
      records: overview.attention.slice(0, 5).map((a) => ({
        title: a.title,
        subtitle: a.detail,
        badge: a.severity,
        route: a.route,
      })),
      suggested_actions: overview.recommendations.slice(0, 3).map((r) => ({
        label: r.title,
        route: r.route,
      })),
    };
  }

  async simulateReorder(
    organizationId: string,
    params: { budget_cap?: number; safety_multiplier?: number } = {},
  ) {
    const multiplier = Math.min(
      5,
      Math.max(1, Number(params.safety_multiplier) || 2),
    );
    const budgetCap =
      params.budget_cap && Number(params.budget_cap) > 0
        ? Number(params.budget_cap)
        : null;

    const items = await this.ds
      .createQueryBuilder(InventoryItem, 'it')
      .innerJoin(Warehouse, 'w', 'w.id = it.warehouse_id')
      .where('w.organization_id = :org', { org: organizationId })
      .andWhere('it.is_active = :active', { active: true })
      .orderBy('it.quantity_available', 'ASC')
      .getMany()
      .catch(() => [] as InventoryItem[]);

    const candidates = items
      .filter((it) => {
        const avail = Number(it.quantity_available || 0);
        const rp = Number(it.reorder_point || 0);
        return (
          avail <= rp ||
          it.status === 'low_stock' ||
          it.status === 'out_of_stock'
        );
      })
      .map((it) => {
        const avail = Math.max(0, Number(it.quantity_available || 0));
        const rp = Math.max(1, Number(it.reorder_point || 10));
        const target = Math.ceil(rp * multiplier);
        const qty = Math.max(1, target - Math.floor(avail));
        const unitCost = Number(it.average_cost || it.unit_cost || 0);
        const estimatedCost = Number((qty * unitCost).toFixed(2));
        const urgency =
          avail <= 0 ? 'critical' : avail <= rp * 0.5 ? 'high' : 'medium';
        return {
          item_id: it.id,
          sku: it.sku,
          name: it.name,
          available: avail,
          reorder_point: rp,
          recommended_quantity: qty,
          unit_cost: unitCost,
          estimated_cost: estimatedCost,
          urgency,
          included: true,
        };
      });

    let runningCost = 0;
    const allocated = candidates.map((c) => {
      if (budgetCap === null) {
        runningCost += c.estimated_cost;
        return c;
      }
      if (runningCost + c.estimated_cost <= budgetCap + 0.01) {
        runningCost += c.estimated_cost;
        return { ...c, included: true };
      }
      return { ...c, included: false };
    });

    return {
      generated_at: new Date().toISOString(),
      budget_cap: budgetCap,
      safety_multiplier: multiplier,
      total_candidates: allocated.length,
      included_count: allocated.filter((i) => i.included).length,
      total_estimated_cost: Number(
        allocated.reduce((s: number, i) => s + i.estimated_cost, 0).toFixed(2),
      ),
      funded_estimated_cost: Number(runningCost.toFixed(2)),
      items: allocated,
    };
  }
}
