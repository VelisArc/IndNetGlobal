import { BadRequestException, Injectable, Logger } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';
import { Quote } from '../procurement/entities/quote.entity';
import { PurchaseOrder } from '../procurement/entities/purchase-order.entity';
import { BlueprintItem } from '../procurement/entities/blueprint-item.entity';
import { Blueprint } from '../procurement/entities/blueprint.entity';
import { SupplierProductMatch } from '../procurement/entities/supplier-product-match.entity';
import { InventoryItem, InventoryLot, Warehouse } from '../inventory/entities';
import { Inquiry } from '../subscription/entities/subscription.entity';
import { SupplierProfile } from '../public-profile/entities/supplier-profile.entity';
import { InboundPlan } from '../inbound/entities/inbound.entity';
import { Stocktake } from '../stock-control/entities/stocktake.entity';
import { OperationTask } from '../operations/entities/operation-task.entity';
import { Shipment } from '../shipment/entities/shipment.entity';
import { Dispute } from '../dispute/entities/dispute.entity';
import { InboundReturn } from '../inbound/entities/inbound-return.entity';
import { Invoice } from '../payment/entities';

const DISPUTE_ROLES = new Set(['owner', 'super_admin', 'workspace_owner', 'org_admin', 'procurement_manager']);
const FINANCE_ROLES = new Set(['owner', 'super_admin', 'workspace_owner', 'org_admin', 'finance_viewer']);

type Severity = 'high' | 'medium' | 'low';

export interface AttentionItem {
  type: string;
  severity: Severity;
  count: number;
  title: string;
  detail: string;
  action: string;
  route: string;
  evidence?: { source: string; condition: string; as_of: string };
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
  spend_by_currency: Record<string, string>;
  methodology: { version: string; risk_has_data: boolean; recommendation_score: string };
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

  private decimalMoney(value: unknown): string {
    const raw = String(value ?? '0');
    if (/^-?\d+(?:\.\d{1,2})?$/.test(raw)) {
      const [whole, fraction = ''] = raw.split('.');
      return whole + '.' + fraction.padEnd(2, '0');
    }
    return this.num(value).toFixed(2);
  }

  private num(v: unknown): number {
    const n = Number(v);
    return Number.isFinite(n) ? n : 0;
  }

  async getOverview(organizationId: string, role?: string): Promise<AssistantOverview> {
    if (!organizationId) throw new BadRequestException('Workspace required');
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
      poValues,
      supplierSignals,
      operational,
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

      this.ds.getRepository(PurchaseOrder).createQueryBuilder('po')
        .select('po.currency', 'currency').addSelect('SUM(po.total_amount)', 'value')
        .where('po.organization_id = :org AND po.created_at >= :since AND po.created_at <= :now', { org: organizationId, since: in30, now })
        .groupBy('po.currency').getRawMany(),
      this.supplierSignals(organizationId),
      this.operationalSignals(organizationId, now, DISPUTE_ROLES.has(role || ''), FINANCE_ROLES.has(role || '')),
    ]);

    const spendByCurrency: Record<string, string> = Object.create(null);
    for (const row of poValues) spendByCurrency[row.currency || 'Unknown'] = this.decimalMoney(row.value);
    const poValue30d = poValues.length === 1 ? this.num(poValues[0].value) : 0;
    const unmatchedBom = Math.max(0, bomTotal - bomMatched);

    const top = [...supplierSignals]
      .filter((s) => s.matches >= 1)
      .sort((a, b) => b.avg_reliability - a.avg_reliability)
      .slice(0, 5);
    const lowReliability = supplierSignals.filter(s => s.avg_reliability > 0 && s.avg_reliability < 60).length;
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
      watchlistCount: lowReliability,
    });
    const operationalItems: Array<{ count: number; type: string; severity: Severity; title: string; condition: string; source: string; action: string; route: string }> = [
      { count: operational.overdueInbound, type: 'overdue_inbound', severity: 'high', title: 'overdue inbound plan(s)', source: 'Inbound plans', condition: 'Expected date before today (UTC), status expected or partial', action: 'Review inbound plans', route: '/workspace/inbound' },
      { count: operational.submittedStocktakes, type: 'submitted_stocktakes', severity: 'medium', title: 'stocktake(s) awaiting review', source: 'Stocktakes', condition: 'Status submitted', action: 'Review stocktakes', route: '/workspace/stock-control' },
      { count: operational.overdueTasks, type: 'overdue_operations', severity: 'high', title: 'overdue operations task(s)', source: 'Operations tasks', condition: 'Due before now, status todo, in progress or blocked', action: 'Review operations tasks', route: '/workspace/operations' },
      { count: operational.blockedTasks, type: 'blocked_operations', severity: 'medium', title: 'blocked operations task(s)', source: 'Operations tasks', condition: 'Status blocked', action: 'Review blocked tasks', route: '/workspace/operations' },
      { count: operational.shipmentExceptions, type: 'shipment_exceptions', severity: 'high', title: 'lost or returned shipment(s) updated in 30 days', source: 'Shipments', condition: 'Status lost or returned, updated in the last 30 days', action: 'Review shipments', route: '/workspace/shipments' },
      { count: operational.disputeActions, type: 'dispute_actions', severity: 'high', title: 'dispute case(s) awaiting your workspace', source: 'Disputes', condition: 'Seller proposal or buyer decision is pending', action: 'Review dispute cases', route: '/workspace/disputes' },
      { count: operational.settlementActions, type: 'settlement_actions', severity: 'high', title: 'dispute fulfillment action(s) pending', source: 'Dispute settlements', condition: 'Seller evidence or buyer fulfillment review is pending', action: 'Review dispute fulfillment', route: '/workspace/disputes' },
      { count: operational.expiredLots, type: 'expired_lots', severity: 'high', title: 'expired stock lot(s) with remaining quantity', source: 'Inventory lots', condition: 'Positive lot quantity and expiry before today (UTC)', action: 'Review lot disposition', route: '/workspace/inventory' },
      { count: operational.expiringLots, type: 'expiring_lots', severity: 'medium', title: 'stock lot(s) expiring within 7 days', source: 'Inventory lots', condition: 'Positive lot quantity and expiry from today through the next 7 days (UTC)', action: 'Review expiring lots', route: '/workspace/inventory' },
      { count: operational.overdueReturns, type: 'overdue_returns', severity: 'high', title: 'supplier return(s) past resolution date', source: 'Inbound returns', condition: 'Open return with expected resolution before today (UTC)', action: 'Review supplier returns', route: '/workspace/inbound?tab=returns' },
      { count: operational.pendingCredits, type: 'pending_return_credits', severity: 'medium', title: 'return credit claim(s) pending', source: 'Inbound returns', condition: 'Credit status pending claim', action: 'Review return credits', route: '/workspace/inbound?tab=returns' },
      { count: operational.overdueInvoices, type: 'overdue_invoices', severity: 'high', title: 'unpaid invoice(s) past due', source: 'Invoices', condition: 'Issued, sent, partial or overdue invoice with positive balance and due date before today (UTC)', action: 'Review invoices', route: '/workspace/payments' },
    ];
    for (const item of operationalItems) if (item.count > 0) attention.push({ type: item.type, severity: item.severity,
      count: item.count, title: item.count + ' ' + item.title, detail: item.condition, action: item.action, route: item.route,
      evidence: { source: item.source, condition: item.condition, as_of: now.toISOString() } });

    const risk = this.buildRisk({
      deliveredOnTime,
      deliveredLate,
      activePos,
      overduePos,
      bomTotal,
      bomMatched,
      supplierCount: supplierSignals.length,
      lowReliability,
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
        overdue_inbound: operational.overdueInbound, submitted_stocktakes: operational.submittedStocktakes,
        overdue_operations: operational.overdueTasks, blocked_operations: operational.blockedTasks,
        shipment_exceptions: operational.shipmentExceptions,
        expired_lots: operational.expiredLots, expiring_lots: operational.expiringLots,
        overdue_returns: operational.overdueReturns, pending_return_credits: operational.pendingCredits,
        ...(FINANCE_ROLES.has(role || '') ? { overdue_invoices: operational.overdueInvoices } : {}),
        ...(DISPUTE_ROLES.has(role || '') ? { dispute_actions: operational.disputeActions, settlement_actions: operational.settlementActions } : {}),
      },
      spend_by_currency: spendByCurrency,
      methodology: { version: '2', risk_has_data: risk.factors.length > 0,
        recommendation_score: 'Heuristic rule score based on matching item count; not a probability.' },
      attention,
      top_suppliers: top,
      watchlist,
      risk,
      recommendations,
    };
  }

  private async operationalSignals(org: string, now: Date, canReadDisputes: boolean, canReadFinance: boolean) {
    const today = now.toISOString().slice(0, 10);
    const since = new Date(now.getTime() - 30 * 86400000);
    const dayStart = new Date(today + 'T00:00:00.000Z');
    const nextWeek = new Date(dayStart.getTime() + 8 * 86400000);
    const lots = () => this.ds.getRepository(InventoryLot).createQueryBuilder('lot')
      .innerJoin(InventoryItem, 'item', 'item.id = lot.item_id')
      .innerJoin(Warehouse, 'warehouse', 'warehouse.id = item.warehouse_id')
      .where('warehouse.organization_id = :org AND lot.quantity > 0', { org });
    const tasks = () => {
      const query = this.ds.getRepository(OperationTask).createQueryBuilder('t').where('t.organization_id = :org', { org });
      if (!canReadDisputes) query.andWhere('(t.resource_type IS NULL OR t.resource_type NOT IN (:...restricted))',
        { restricted: ['dispute_case', 'dispute_settlement'] });
      return query;
    };
    const [overdueInbound, submittedStocktakes, overdueTasks, blockedTasks, shipmentExceptions, disputeActions, settlementActions,
      expiredLots, expiringLots, overdueReturns, pendingCredits, overdueInvoices] = await Promise.all([
      this.ds.getRepository(InboundPlan).createQueryBuilder('p').where('p.organization_id = :org', { org })
        .andWhere('p.status IN (:...open) AND p.expected_date < :today', { open: ['expected', 'partial'], today }).getCount(),
      this.ds.getRepository(Stocktake).countBy({ organization_id: org, status: 'submitted' }),
      tasks()
        .andWhere('t.status IN (:...open) AND t.due_at < :now', { open: ['todo', 'in_progress', 'blocked'], now }).getCount(),
      tasks().andWhere('t.status = :status', { status: 'blocked' }).getCount(),
      this.ds.getRepository(Shipment).createQueryBuilder('s').where('s.organization_id = :org', { org })
        .andWhere('s.status IN (:...status) AND s.updated_at >= :since AND s.updated_at <= :now', { status: ['lost', 'returned'], since, now }).getCount(),
      canReadDisputes ? this.ds.getRepository(Dispute).createQueryBuilder('d')
        .where('(d.seller_org_id = :org AND d.status = :open) OR (d.buyer_org_id = :org AND d.status = :proposed)',
          { org, open: 'open', proposed: 'seller_responded' }).getCount() : 0,
      canReadDisputes ? this.ds.getRepository(Dispute).createQueryBuilder('d')
        .where('(d.seller_org_id = :org AND d.settlement_status = :pending) OR (d.buyer_org_id = :org AND d.settlement_status = :submitted)',
          { org, pending: 'pending', submitted: 'submitted' }).getCount() : 0,
      lots().andWhere('lot.expiry_date < :dayStart', { dayStart }).getCount(),
      lots().andWhere('lot.expiry_date >= :dayStart AND lot.expiry_date < :nextWeek', { dayStart, nextWeek }).getCount(),
      this.ds.getRepository(InboundReturn).createQueryBuilder('r').where('r.organization_id = :org', { org })
        .andWhere('r.status IN (:...open) AND r.expected_resolution_date < :today',
          { open: ['requested', 'dispatched', 'acknowledged'], today }).getCount(),
      this.ds.getRepository(InboundReturn).countBy({ organization_id: org, credit_status: 'pending_claim' }),
      canReadFinance ? this.ds.getRepository(Invoice).createQueryBuilder('i').where('i.organization_id = :org', { org })
        .andWhere('i.type IN (:...types) AND i.status IN (:...open) AND i.amount_remaining > 0 AND i.due_date < :today',
          { types: ['standard', 'recurring'], open: ['issued', 'sent', 'partial', 'overdue'], today }).getCount() : 0,
    ]);
    return { overdueInbound, submittedStocktakes, overdueTasks, blockedTasks, shipmentExceptions, disputeActions, settlementActions,
      expiredLots, expiringLots, overdueReturns, pendingCredits, overdueInvoices };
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
      .sort((a, b) => order[a.priority] - order[b.priority] || b.confidence - a.confidence)
      .slice(0, 8);
  }
}
