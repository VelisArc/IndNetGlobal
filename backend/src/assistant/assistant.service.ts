import { Injectable, Logger } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';
import { Quote } from '../procurement/entities/quote.entity';
import { PurchaseOrder } from '../procurement/entities/purchase-order.entity';
import { BlueprintItem } from '../procurement/entities/blueprint-item.entity';
import { Blueprint } from '../procurement/entities/blueprint.entity';
import { SupplierProductMatch } from '../procurement/entities/supplier-product-match.entity';
import { InventoryItem, Warehouse } from '../inventory/entities';
import { Inquiry } from '../subscription/entities/subscription.entity';
import { SupplierProfile } from '../public-profile/entities/supplier-profile.entity';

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
 *
 * The platform ships an AI Assistant in its roadmap/pricing (quote parsing,
 * supplier matching, risk scoring, negotiation summarisation) but had no
 * running implementation. This service closes that gap with a deterministic,
 * explainable layer computed entirely from the organisation's own relational
 * data — no external model, no API key, safe on the free tier. Every insight
 * is traceable to a concrete query so a human can verify it (matching the
 * "human-verifiable AI outputs" principle in docs/ai_design.md).
 */
@Injectable()
export class AssistantService {
  private readonly logger = new Logger(AssistantService.name);

  constructor(@InjectDataSource() private readonly ds: DataSource) {}

  private num(v: unknown): number {
    const n = Number(v);
    return Number.isFinite(n) ? n : 0;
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
    ] = await Promise.all([
      this.ds
        .getRepository(Quote)
        .createQueryBuilder('q')
        .leftJoin(Inquiry, 'inq', 'CAST(inq.id AS TEXT) = q.inquiry_id')
        .where(
          '(q.organization_id = :org OR CAST(inq.buyer_org_id AS TEXT) = :org)',
          {
            org: organizationId,
          },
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
          {
            org: organizationId,
          },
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
        .andWhere('po.created_at >= :in30', { in30: in30 })
        .getRawOne()
        .then((r) => this.num(r?.v)),

      this.supplierSignals(organizationId),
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
  }): AttentionItem[] {
    const items: AttentionItem[] = [];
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
}
