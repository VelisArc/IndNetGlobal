import {
  BadRequestException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import {
  Repository,
  Between,
  In,
  MoreThan,
  Brackets,
  DeepPartial,
} from 'typeorm';
import { AuditService } from '../audit/audit.service';
import { Report, Dashboard, KPI } from './entities';
import { PurchaseOrder } from '../procurement/entities/purchase-order.entity';
import { Quote } from '../procurement/entities/quote.entity';
import { QuoteRequest } from '../procurement/entities/quote-request.entity';
import { Approval } from '../procurement/entities/approval.entity';

@Injectable()
export class AnalyticsService {
  private readonly logger = new Logger(AnalyticsService.name);

  constructor(
    @InjectRepository(Report) private readonly reportRepo: Repository<Report>,
    @InjectRepository(Dashboard)
    private readonly dashboardRepo: Repository<Dashboard>,
    @InjectRepository(KPI) private readonly kpiRepo: Repository<KPI>,
    @InjectRepository(PurchaseOrder)
    private readonly poRepo: Repository<PurchaseOrder>,
    @InjectRepository(Quote)
    private readonly quoteRepo: Repository<Quote>,
    @InjectRepository(QuoteRequest)
    private readonly rfqRepo: Repository<QuoteRequest>,
    @InjectRepository(Approval)
    private readonly approvalRepo: Repository<Approval>,
    private readonly auditService: AuditService,
  ) {}

  // ============================================================
  // Reports
  // ============================================================

  async createReport(data: {
    organizationId: string;
    name: string;
    type: string;
    parameters: Record<string, any>;
    format?: string;
    generated_by?: string;
  }): Promise<Report> {
    const name = String(data.name ?? '').trim();
    if (!name || name.length > 200) {
      throw new BadRequestException('name is required (max 200 characters)');
    }
    if (!AnalyticsService.REPORT_TYPES.includes(data.type)) {
      throw new BadRequestException(
        `type must be one of ${AnalyticsService.REPORT_TYPES.join(', ')}`,
      );
    }
    const parameters = data.parameters;
    if (
      parameters === undefined ||
      parameters === null ||
      typeof parameters !== 'object' ||
      Array.isArray(parameters)
    ) {
      throw new BadRequestException('parameters must be an object');
    }
    const report = this.reportRepo.create({
      organization_id: data.organizationId,
      name,
      type: data.type,
      parameters,
      format: data.format ? String(data.format).slice(0, 100) : null,
      generated_by: data.generated_by ?? null,
      status: 'saved',
    } as DeepPartial<Report>);
    return this.reportRepo.save(report);
  }

  /**
   * A saved report definition plus its current computed payload.
   *
   * This endpoint used to only *compute* the numbers: nothing was persisted, so
   * `GET /reports` was always empty and `createReport` had no caller at all.
   * The generated snapshot is now stored and returned.
   */
  async generateAndStoreReport(
    orgId: string,
    type: string,
    actorId?: string,
    parameters: Record<string, any> = {},
  ): Promise<Report> {
    const data = await this.generateReport(orgId, type);
    const report = this.reportRepo.create({
      organization_id: orgId,
      name: `${type} report`,
      type,
      parameters,
      data,
      format: 'json',
      status: 'generated',
      generated_by: actorId ?? null,
    } as DeepPartial<Report>);
    return this.reportRepo.save(report);
  }

  /** Supported report types for validation and documentation. */
  static readonly REPORT_TYPES = [
    'procurement',
    'supplier_performance',
    'inventory',
    'financial',
  ];

  async getReport(id: string, organization_id: string): Promise<Report> {
    // Tenant-scoped: an id from another organisation must not resolve.
    const report = await this.reportRepo.findOne({
      where: { id, organization_id: organization_id },
    });
    if (!report) throw new NotFoundException('Report not found');
    return report;
  }

  async deleteReport(id: string, organization_id: string): Promise<void> {
    const report = await this.getReport(id, organization_id);
    await this.reportRepo.remove(report);
  }

  async getReports(orgId: string, type?: string): Promise<Report[]> {
    const where: any = { organization_id: orgId };
    if (type) where.type = type;
    return this.reportRepo.find({ where, order: { created_at: 'DESC' } });
  }

  // ============================================================
  // Dashboards
  // ============================================================

  async createDashboard(data: {
    organizationId: string;
    name: string;
    widgets: any[];
    is_default?: boolean;
  }): Promise<Dashboard> {
    const name = String(data.name ?? '').trim();
    if (!name || name.length > 200) {
      throw new BadRequestException('name is required (max 200 characters)');
    }
    const widgets = this.validateWidgets(data.widgets);
    const dashboard = this.dashboardRepo.create({
      organization_id: data.organizationId,
      name,
      widgets,
      is_default: data.is_default === true,
    } as DeepPartial<Dashboard>);
    return this.dashboardRepo.save(dashboard);
  }

  /** Shared widget validation for create and update. */
  private validateWidgets(input: any[]): any[] {
    if (!Array.isArray(input) || input.length === 0) {
      throw new BadRequestException('widgets must be a non-empty list');
    }
    if (input.length > 50) {
      throw new BadRequestException('a dashboard supports at most 50 widgets');
    }
    return input.map((widget, index) => {
      if (!widget || typeof widget !== 'object' || Array.isArray(widget)) {
        throw new BadRequestException(`widgets[${index}] must be an object`);
      }
      const type = String(widget.type ?? '').trim();
      if (!type) {
        throw new BadRequestException(`widgets[${index}].type is required`);
      }
      return { ...widget, type: type.slice(0, 100) };
    });
  }

  async getDashboards(orgId: string): Promise<Dashboard[]> {
    return this.dashboardRepo.find({
      where: { organization_id: orgId },
      order: { created_at: 'DESC' },
    });
  }

  async updateDashboard(
    id: string,
    organizationId: string,
    data: { name?: string; widgets?: any[]; is_default?: boolean },
  ): Promise<Dashboard> {
    const dashboard = await this.dashboardRepo.findOne({
      where: { id, organization_id: organizationId },
    });
    if (!dashboard) throw new NotFoundException('Dashboard not found');

    if (data.name !== undefined) {
      const name = String(data.name).trim();
      if (!name || name.length > 200) {
        throw new BadRequestException('name is required (max 200 characters)');
      }
      dashboard.name = name;
    }
    if (data.widgets !== undefined) {
      dashboard.widgets = this.validateWidgets(data.widgets);
    }
    if (data.is_default !== undefined) {
      dashboard.is_default = data.is_default === true;
    }
    return this.dashboardRepo.save(dashboard);
  }

  async deleteDashboard(id: string, organization_id: string): Promise<void> {
    const dashboard = await this.dashboardRepo.findOne({
      where: { id, organization_id: organization_id },
    });
    if (!dashboard) throw new NotFoundException('Dashboard not found');
    await this.dashboardRepo.remove(dashboard);
  }

  // ============================================================
  // KPIs
  // ============================================================

  async getKPIs(orgId: string): Promise<KPI[]> {
    return this.kpiRepo.find({ where: { organization_id: orgId } });
  }

  async updateKPI(data: {
    organizationId: string;
    name: string;
    metric: string;
    value: number;
    previous_value?: number;
    trend?: string;
    unit?: string;
  }): Promise<KPI> {
    const existing = await this.kpiRepo.findOne({
      where: { organization_id: data.organizationId, metric: data.metric },
    });

    if (existing) {
      existing.value = data.value;
      existing.previous_value = data.previous_value || existing.value;
      existing.trend = data.trend || existing.trend;
      return this.kpiRepo.save(existing);
    }

    const kpi = this.kpiRepo.create(data);
    return this.kpiRepo.save(kpi);
  }

  // ============================================================
  // Analytics Computations
  // ============================================================

  async getDashboard(orgId: string, range: string = 'year'): Promise<any> {
    const start = this.getRangeStart(range);
    const isPostgres =
      this.poRepo.metadata.connection.options.type === 'postgres';
    const monthFormatter = isPostgres
      ? `to_char(created_at, 'YYYY-MM')`
      : `strftime('%Y-%m', created_at)`;
    const startStr = start.toISOString();

    const [
      poSummary,
      poStatus,
      rfqStatus,
      quoteStatus,
      approvalStatus,
      spendTrend,
      supplierSpend,
      avgLeadTimeDaysRaw,
      savingsTrend,
    ] = await Promise.all([
      this.runRawQuery(
        `SELECT 
           COALESCE(SUM(total_amount), 0) as total_spend, 
           COUNT(*) as total_orders, 
           COUNT(DISTINCT COALESCE(supplier_id, supplier_name)) as active_suppliers 
         FROM procurement_purchase_orders 
         WHERE organization_id = $1 AND created_at >= $2`,
        [orgId, startStr],
      ),
      this.runRawQuery(
        `SELECT status, COUNT(*) as count, COALESCE(SUM(total_amount), 0) as total 
         FROM procurement_purchase_orders 
         WHERE organization_id = $1 AND created_at >= $2 
         GROUP BY status`,
        [orgId, startStr],
      ),
      this.runRawQuery(
        `SELECT status, COUNT(*) as count 
         FROM inquiries 
         WHERE buyer_org_id = $1 AND created_at >= $2 
         GROUP BY status`,
        [orgId, startStr],
      ),
      this.runRawQuery(
        `SELECT q.status, COUNT(*) as count, COALESCE(SUM(q.total_amount), 0) as total 
         FROM procurement_quotes q 
         LEFT JOIN inquiries i ON q.inquiry_id = i.id::text
         WHERE (q.organization_id = $1::text OR i.buyer_org_id::text = $1::text) AND q.created_at >= $2 
         GROUP BY q.status`,
        [orgId, startStr],
      ),
      this.runRawQuery(
        `SELECT status, COUNT(*) as count 
         FROM procurement_approvals 
         WHERE organization_id = $1 AND created_at >= $2 
         GROUP BY status`,
        [orgId, startStr],
      ),
      this.runRawQuery(
        `SELECT ${monthFormatter} as month, COALESCE(SUM(total_amount), 0) as spend, COUNT(*) as orders 
         FROM procurement_purchase_orders 
         WHERE organization_id = $1 AND created_at >= $2 
         GROUP BY month 
         ORDER BY month ASC`,
        [orgId, startStr],
      ),
      this.runRawQuery(
        `SELECT COALESCE(supplier_name, supplier_id, 'Unassigned supplier') as supplier, 
                COALESCE(SUM(total_amount), 0) as spend, 
                COUNT(*) as orders 
         FROM procurement_purchase_orders 
         WHERE organization_id = $1 AND created_at >= $2 
         GROUP BY supplier 
         ORDER BY spend DESC 
         LIMIT 10`,
        [orgId, startStr],
      ),
      isPostgres
        ? this.runRawQuery(
            `SELECT COALESCE(AVG(EXTRACT(DAY FROM (COALESCE(actual_delivery_date, expected_delivery_date, delivery_date) - created_at))), 0) as avg_lead_time 
             FROM procurement_purchase_orders 
             WHERE organization_id = $1 AND created_at >= $2 
               AND COALESCE(actual_delivery_date, expected_delivery_date, delivery_date) IS NOT NULL`,
            [orgId, startStr],
          )
        : this.runRawQuery(
            `SELECT COALESCE(AVG(julianday(COALESCE(actual_delivery_date, expected_delivery_date, delivery_date)) - julianday(created_at)), 0) as avg_lead_time 
             FROM procurement_purchase_orders 
             WHERE organization_id = $1 AND created_at >= $2 
               AND COALESCE(actual_delivery_date, expected_delivery_date, delivery_date) IS NOT NULL`,
            [orgId, startStr],
          ),
      this.runRawQuery(
        `SELECT 
           ${isPostgres ? `to_char(po.created_at, 'YYYY-MM')` : `strftime('%Y-%m', po.created_at)`} as month,
           COALESCE(SUM(CASE WHEN q.total_amount > po.total_amount THEN q.total_amount - po.total_amount ELSE 0 END), 0) as savings,
           COALESCE(SUM(po.total_amount), 0) as spend
         FROM procurement_purchase_orders po
         LEFT JOIN procurement_quotes q ON po.quote_id = q.id::text
         WHERE po.organization_id = $1 AND po.created_at >= $2
         GROUP BY month
         ORDER BY month ASC`,
        [orgId, startStr],
      ),
    ]);

    const activeSuppliers = Number(poSummary[0]?.active_suppliers || 0);
    const totalSpend = Number(poSummary[0]?.total_spend || 0);
    const totalOrders = Number(poSummary[0]?.total_orders || 0);
    const avgLeadTime = Math.round(
      Number(avgLeadTimeDaysRaw[0]?.avg_lead_time || 0),
    );

    const totalApprovals = approvalStatus.reduce(
      (sum: number, a: any) => sum + Number(a.count || 0),
      0,
    );
    const approvedApprovals = Number(
      approvalStatus.find((a: any) => a.status === 'approved')?.count || 0,
    );
    const approvalRate =
      totalApprovals > 0
        ? Math.round((approvedApprovals / totalApprovals) * 100)
        : 0;

    const pendingRfqs = rfqStatus.reduce((sum: number, r: any) => {
      if (['pending', 'viewed', 'sent'].includes(r.status))
        return sum + Number(r.count || 0);
      return sum;
    }, 0);

    return {
      range,
      generated_at: new Date().toISOString(),
      summary: {
        total_procurement_value: totalSpend,
        active_suppliers: activeSuppliers,
        pending_rfqs: pendingRfqs,
        approval_rate: approvalRate,
        total_orders: totalOrders,
        avg_lead_time_days: avgLeadTime,
      },
      purchase_orders: {
        by_status: poStatus.map((s: any) => ({
          status: s.status,
          count: Number(s.count),
          total: Number(s.total),
        })),
      },
      rfqs: {
        by_status: rfqStatus.map((s: any) => ({
          status: s.status,
          count: Number(s.count),
        })),
      },
      quotes: {
        by_status: quoteStatus.map((s: any) => ({
          status: s.status,
          count: Number(s.count),
          total: Number(s.total),
        })),
      },
      approvals: {
        by_status: approvalStatus.map((s: any) => ({
          status: s.status,
          count: Number(s.count),
        })),
      },
      spend_trend: spendTrend.map((s: any) => ({
        month: s.month,
        spend: Number(s.spend),
        orders: Number(s.orders),
      })),
      supplier_spend: supplierSpend.map((s: any) => ({
        supplier: s.supplier,
        spend: Number(s.spend),
        orders: Number(s.orders),
      })),
      savings_trend: savingsTrend.map((s: any) => ({
        month: s.month,
        savings: Number(s.savings),
        spend: Number(s.spend),
      })),
    };
  }

  private getRangeStart(range: string): Date {
    const now = new Date();
    const start = new Date(now);
    if (range === 'month') start.setMonth(now.getMonth() - 1);
    else if (range === 'quarter') start.setMonth(now.getMonth() - 3);
    else if (range === 'all') start.setFullYear(1970);
    else start.setFullYear(now.getFullYear() - 1);
    return start;
  }

  private groupCount<T extends Record<string, any>>(
    rows: T[],
    key: string,
  ): Array<{ status: string; count: number }> {
    const grouped = new Map<string, number>();
    for (const row of rows) {
      const groupKey = String(row[key] || 'unknown');
      grouped.set(groupKey, (grouped.get(groupKey) || 0) + 1);
    }
    return Array.from(grouped.entries()).map(([status, count]) => ({
      status,
      count,
    }));
  }

  private groupCountAndTotal<T extends Record<string, any>>(
    rows: T[],
    key: string,
    amountKey: string,
  ): Array<{ status: string; count: number; total: number }> {
    const grouped = new Map<string, { count: number; total: number }>();
    for (const row of rows) {
      const groupKey = String(row[key] || 'unknown');
      const current = grouped.get(groupKey) || { count: 0, total: 0 };
      current.count += 1;
      current.total += Number(row[amountKey] || 0);
      grouped.set(groupKey, current);
    }
    return Array.from(grouped.entries()).map(([status, value]) => ({
      status,
      ...value,
    }));
  }

  private groupSpendByMonth(pos: PurchaseOrder[]): any[] {
    const grouped = new Map<
      string,
      { month: string; spend: number; orders: number }
    >();
    for (const po of pos) {
      const month = new Date(po.created_at).toISOString().slice(0, 7);
      const current = grouped.get(month) || { month, spend: 0, orders: 0 };
      current.spend += Number(po.total_amount || 0);
      current.orders += 1;
      grouped.set(month, current);
    }
    return Array.from(grouped.values()).sort((a, b) =>
      a.month.localeCompare(b.month),
    );
  }

  private groupSupplierSpend(pos: PurchaseOrder[]): any[] {
    const grouped = new Map<
      string,
      { supplier: string; spend: number; orders: number }
    >();
    for (const po of pos) {
      const supplier =
        po.supplier_name || po.supplier_id || 'Unassigned supplier';
      const current = grouped.get(supplier) || {
        supplier,
        spend: 0,
        orders: 0,
      };
      current.spend += Number(po.total_amount || 0);
      current.orders += 1;
      grouped.set(supplier, current);
    }
    return Array.from(grouped.values()).sort((a, b) => b.spend - a.spend);
  }

  private computeSavingsTrend(pos: PurchaseOrder[], quotes: Quote[]): any[] {
    const quoteById = new Map(quotes.map((quote) => [quote.id, quote]));
    const grouped = new Map<
      string,
      { month: string; savings: number; spend: number }
    >();
    for (const po of pos) {
      const quote = po.quote_id ? quoteById.get(po.quote_id) : undefined;
      const target = Number(
        quote?.quote_request?.budget_estimate ||
          quote?.quote_request?.target_price ||
          0,
      );
      if (!target) continue;
      const month = new Date(po.created_at).toISOString().slice(0, 7);
      const current = grouped.get(month) || { month, savings: 0, spend: 0 };
      current.savings += Math.max(0, target - Number(po.total_amount || 0));
      current.spend += Number(po.total_amount || 0);
      grouped.set(month, current);
    }
    return Array.from(grouped.values()).sort((a, b) =>
      a.month.localeCompare(b.month),
    );
  }

  private getLeadTimeDays(po: PurchaseOrder): number {
    const start = po.created_at ? new Date(po.created_at) : null;
    const end =
      po.actual_delivery_date ||
      po.expected_delivery_date ||
      po.delivery_date ||
      null;
    if (!start || !end) return 0;
    return Math.max(
      0,
      Math.ceil((new Date(end).getTime() - start.getTime()) / 86400000),
    );
  }

  async getProcurementAnalytics(
    orgId: string,
    startDate?: Date,
    endDate?: Date,
  ): Promise<any> {
    try {
      const pos = await this.runRawQuery(
        `SELECT status, COUNT(*) as count, COALESCE(SUM(total_amount), 0) as total 
         FROM procurement_purchase_orders WHERE organization_id = $1 
         GROUP BY status`,
        [orgId],
      );
      const rfqs = await this.runRawQuery(
        `SELECT status, COUNT(*) as count FROM inquiries WHERE buyer_org_id = $1 GROUP BY status`,
        [orgId],
      );
      const quotes = await this.runRawQuery(
        `SELECT status, COUNT(*) as count, COALESCE(SUM(total_amount), 0) as total 
         FROM procurement_quotes
         WHERE organization_id = $1::text
            OR inquiry_id IN (SELECT id::text FROM inquiries WHERE buyer_org_id::text = $1::text)
         GROUP BY status`,
        [orgId],
      );
      const approvals = await this.runRawQuery(
        `SELECT status, COUNT(*) as count FROM procurement_approvals WHERE organization_id = $1 GROUP BY status`,
        [orgId],
      );
      return {
        purchase_orders: { by_status: pos },
        rfqs: { by_status: rfqs },
        quotes: { by_status: quotes },
        approvals: { by_status: approvals },
      };
    } catch (err) {
      this.logger.error(`Procurement analytics error: ${err.message}`);
      return {
        purchase_orders: { by_status: [] },
        rfqs: { by_status: [] },
        quotes: { by_status: [] },
        approvals: { by_status: [] },
      };
    }
  }

  async getSupplierPerformance(orgId: string): Promise<any[]> {
    try {
      return await this.runRawQuery(
        `SELECT sp.supplier_profile_id, sp.reliability_score, sp.lead_time_days,
                sp.unit_cost, sp.delivery_rating, sp.quality_rating
         FROM procurement_supplier_product_matches sp
         INNER JOIN procurement_blueprint_items bi ON bi.id = sp.bom_item_id
         INNER JOIN procurement_blueprints b ON b.id = bi.blueprint_id
         WHERE b.organization_id = $1
         ORDER BY sp.reliability_score DESC`,
        [orgId],
      );
    } catch (err) {
      this.logger.error(`Supplier performance error: ${err.message}`);
      return [];
    }
  }

  async getInventoryAnalytics(orgId: string): Promise<any> {
    try {
      const items = await this.runRawQuery(
        `SELECT status, COUNT(*) as count, COALESCE(SUM(quantity_on_hand), 0) as total_quantity
         FROM inventory_items WHERE warehouse_id IN 
         (SELECT id FROM inventory_warehouses WHERE organization_id = $1)
         GROUP BY status`,
        [orgId],
      );
      const value = await this.runRawQuery(
        `SELECT COALESCE(SUM(quantity_on_hand * average_cost), 0) as total_value
         FROM inventory_items WHERE warehouse_id IN 
         (SELECT id FROM inventory_warehouses WHERE organization_id = $1)`,
        [orgId],
      );
      return { by_status: items, total_value: value[0]?.total_value || 0 };
    } catch (err) {
      this.logger.error(`Inventory analytics error: ${err.message}`);
      return { by_status: [], total_value: 0 };
    }
  }

  async getFinancialAnalytics(orgId: string): Promise<any> {
    try {
      const revenue = await this.runRawQuery(
        `SELECT COALESCE(SUM(total_amount), 0) as total,
                COALESCE(SUM(CASE WHEN status = 'paid' THEN total_amount ELSE 0 END), 0) as paid,
                COALESCE(SUM(CASE WHEN status = 'pending' THEN total_amount ELSE 0 END), 0) as pending
         FROM payment_invoices WHERE organization_id = $1`,
        [orgId],
      );
      const payments = await this.runRawQuery(
        `SELECT COALESCE(SUM(amount), 0) as total_payments,
                COUNT(*) as payment_count
         FROM payment_transactions WHERE organization_id = $1 AND status = 'completed'`,
        [orgId],
      );
      return {
        invoices: revenue[0] || { total: 0, paid: 0, pending: 0 },
        payments: payments[0] || { total_payments: 0, payment_count: 0 },
      };
    } catch (err) {
      this.logger.error(`Financial analytics error: ${err.message}`);
      return {
        invoices: { total: 0, paid: 0, pending: 0 },
        payments: { total_payments: 0, payment_count: 0 },
      };
    }
  }

  async getSummary(orgId: string): Promise<any> {
    const [procurement, suppliers] = await Promise.all([
      this.getProcurementAnalytics(orgId),
      this.getSupplierPerformance(orgId),
    ]);

    const totalProcurementValue = (
      procurement.purchase_orders?.by_status || []
    ).reduce((sum: number, s: any) => sum + Number(s.total || 0), 0);

    const pendingRfqs = (procurement.rfqs?.by_status || []).reduce(
      (sum: number, s: any) => {
        if (s.status === 'sent' || s.status === 'pending') {
          return sum + Number(s.count || 0);
        }
        return sum;
      },
      0,
    );

    const totalOrders = (procurement.purchase_orders?.by_status || []).reduce(
      (sum: number, s: any) => sum + Number(s.count || 0),
      0,
    );

    const quotesCountAndTotal = (procurement.quotes?.by_status || []).reduce(
      (acc: any, s: any) => {
        acc.count += Number(s.count || 0);
        acc.total += Number(s.total || 0);
        return acc;
      },
      { count: 0, total: 0 },
    );
    const avgQuoteValue =
      quotesCountAndTotal.count > 0
        ? quotesCountAndTotal.total / quotesCountAndTotal.count
        : 0;

    const approvals = procurement.approvals?.by_status || [];
    const approved = Number(
      approvals.find((s: any) => s.status === 'approved')?.count || 0,
    );
    const totalApprovals = approvals.reduce(
      (sum: number, s: any) => sum + Number(s.count || 0),
      0,
    );
    const approvalRate =
      totalApprovals > 0 ? Math.round((approved / totalApprovals) * 100) : 0;

    return {
      procurement_value: totalProcurementValue,
      active_suppliers: suppliers.length,
      pending_rfqs: pendingRfqs,
      approval_rate: approvalRate,
      total_orders: totalOrders,
      avg_quote_value: avgQuoteValue,
      supplier_reliability:
        suppliers.length > 0
          ? Math.round(
              suppliers.reduce(
                (sum: number, s: any) => sum + Number(s.reliability_score || 0),
                0,
              ) / suppliers.length,
            )
          : 0,
    };
  }

  async generateReport(orgId: string, type: string): Promise<any> {
    switch (type) {
      case 'procurement':
        return this.getProcurementAnalytics(orgId);
      case 'supplier_performance':
        return this.getSupplierPerformance(orgId);
      case 'inventory':
        return this.getInventoryAnalytics(orgId);
      case 'financial':
        return this.getFinancialAnalytics(orgId);
      default:
        throw new BadRequestException(
          `Unknown report type: ${type}. Supported types: procurement, supplier_performance, inventory, financial`,
        );
    }
  }

  // ============================================================
  // Cohort Analysis
  // ============================================================

  async getCohortAnalysis(
    orgId: string,
    period: 'monthly' | 'quarterly' = 'monthly',
    startDate?: Date,
    endDate?: Date,
  ): Promise<any> {
    try {
      const start = startDate || new Date(Date.now() - 365 * 86400000);
      const end = endDate || new Date();
      const result = await this.runRawQuery(
        `SELECT TO_CHAR(created_at, '${period === 'monthly' ? 'YYYY-MM' : 'YYYY-Q'}') as period,
                COUNT(DISTINCT id) as new_suppliers,
                COUNT(DISTINCT CASE WHEN reliability_score > 0 THEN id END) as active_suppliers,
                COALESCE(AVG(reliability_score), 0) as avg_reliability
         FROM public_supplier_profiles
         WHERE org_id = $1::text AND created_at BETWEEN $2 AND $3
         GROUP BY period ORDER BY period`,
        [orgId, start.toISOString(), end.toISOString()],
      );
      return { period, cohorts: result, total_cohorts: result.length };
    } catch (err) {
      this.logger.error(`Cohort analysis error: ${err.message}`);
      return { period, cohorts: [], total_cohorts: 0 };
    }
  }

  // ============================================================
  // Funnel Analysis (Procurement Pipeline)
  // ============================================================

  async getFunnelAnalysis(
    orgId: string,
    startDate?: Date,
    endDate?: Date,
  ): Promise<any> {
    try {
      const start = startDate || new Date(Date.now() - 90 * 86400000);
      const end = endDate || new Date();
      const result = await this.runRawQuery(
        `SELECT 
          (SELECT COUNT(*) FROM inquiries WHERE buyer_org_id::text = $1::text AND created_at BETWEEN $2 AND $3) as inquiries_created,
          (SELECT COUNT(*) FROM procurement_quotes q WHERE (q.organization_id = $1::text OR q.inquiry_id IN (SELECT id::text FROM inquiries WHERE buyer_org_id::text = $1::text)) AND q.created_at BETWEEN $2 AND $3) as quotes_received,
          (SELECT COUNT(*) FROM inquiries WHERE buyer_org_id::text = $1::text AND status IN ('responded', 'closed') AND created_at BETWEEN $2 AND $3) as inquiries_responded,
          (SELECT COUNT(DISTINCT po.id) FROM procurement_purchase_orders po WHERE po.organization_id = $1::text AND po.created_at BETWEEN $2 AND $3) as purchase_orders,
          (SELECT COUNT(DISTINCT po.id) FROM procurement_purchase_orders po WHERE po.organization_id = $1::text AND po.status = 'received' AND po.created_at BETWEEN $2 AND $3) as orders_received`,
        [orgId, start.toISOString(), end.toISOString()],
      );
      const data = result[0] || {};
      const funnel = [
        {
          stage: 'Inquiry Created',
          count: Number(data.inquiries_created || 0),
        },
        { stage: 'Quotes Received', count: Number(data.quotes_received || 0) },
        {
          stage: 'Inquiry Responded',
          count: Number(data.inquiries_responded || 0),
        },
        { stage: 'PO Created', count: Number(data.purchase_orders || 0) },
        { stage: 'Order Received', count: Number(data.orders_received || 0) },
      ];
      return { funnel, conversion_rates: this.computeFunnelRates(funnel) };
    } catch (err) {
      this.logger.error(`Funnel analysis error: ${err.message}`);
      return { funnel: [], conversion_rates: {} };
    }
  }

  private computeFunnelRates(funnel: any[]): Record<string, number> {
    const rates: Record<string, number> = {};
    if (funnel.length > 0 && funnel[0].count > 0) {
      funnel.forEach((stage, i) => {
        const key = `from_${funnel[i === 0 ? 0 : i - 1].stage}_to_${stage.stage}`;
        const prev = funnel[i === 0 ? 0 : i - 1].count;
        rates[key] = prev > 0 ? Math.round((stage.count / prev) * 100) : 0;
      });
    }
    return rates;
  }

  // ============================================================
  // Spend Cube Analysis
  // ============================================================

  async getSpendCube(
    orgId: string,
    dimensions: ('supplier' | 'category' | 'time' | 'department' | 'region')[],
    startDate?: Date,
    endDate?: Date,
  ): Promise<any> {
    try {
      const start = startDate || new Date(Date.now() - 365 * 86400000);
      const end = endDate || new Date();
      const validDims = dimensions.filter((d) =>
        ['supplier', 'category', 'time', 'department', 'region'].includes(d),
      );
      if (validDims.length === 0) return { dimensions: [], data: [] };
      // Select and GROUP BY must use identical expressions: PostgreSQL rejects
      // grouping by a COALESCE() that differs from the selected column.
      const expression = (d: string) => {
        if (d === 'time') return `TO_CHAR(po.created_at, 'YYYY-MM')`;
        if (d === 'supplier') return `po.supplier_name`;
        if (d === 'category') return `COALESCE(po.category, 'uncategorized')`;
        if (d === 'department') return `COALESCE(po.department, 'general')`;
        return `COALESCE(po.region, 'global')`;
      };
      const selectList = validDims
        .map((d) => `${expression(d)} as ${d}`)
        .join(', ');
      const groupList = validDims.map((d) => expression(d)).join(', ');
      const result = await this.runRawQuery(
        `SELECT ${selectList},
                COUNT(*) as po_count,
                COALESCE(SUM(po.total_amount), 0) as total_spend,
                COALESCE(AVG(po.total_amount), 0) as avg_spend
         FROM procurement_purchase_orders po
         WHERE po.organization_id = $1 AND po.created_at BETWEEN $2 AND $3
         GROUP BY ${groupList}
         ORDER BY total_spend DESC`,
        [orgId, start.toISOString(), end.toISOString()],
      );
      return { dimensions: validDims, data: result };
    } catch (err) {
      this.logger.error(`Spend cube error: ${err.message}`);
      return { dimensions, data: [] };
    }
  }

  // ============================================================
  // Savings Tracking (estimated vs actual)
  // ============================================================

  async getSavingsReport(
    orgId: string,
    startDate?: Date,
    endDate?: Date,
  ): Promise<any> {
    try {
      const start = startDate || new Date(Date.now() - 365 * 86400000);
      const end = endDate || new Date();
      const result = await this.runRawQuery(
        `SELECT 
          po.id, po.po_number, po.supplier_name, po.total_amount,
          COALESCE(q.total_amount, po.total_amount) as budget_estimate,
          po.created_at,
          (COALESCE(q.total_amount, po.total_amount) - po.total_amount) as savings
         FROM procurement_purchase_orders po
         LEFT JOIN procurement_quotes q ON po.quote_id = q.id::text
         WHERE po.organization_id = $1 AND po.created_at BETWEEN $2 AND $3`,
        [orgId, start.toISOString(), end.toISOString()],
      );
      const totalSavings = result.reduce(
        (sum: number, r: any) => sum + (Number(r.savings) || 0),
        0,
      );
      const totalSpend = result.reduce(
        (sum: number, r: any) => sum + Number(r.total_amount || 0),
        0,
      );
      const totalBudget = result.reduce(
        (sum: number, r: any) => sum + Number(r.budget_estimate || 0),
        0,
      );
      return {
        total_savings: totalSavings,
        total_spend: totalSpend,
        total_budget: totalBudget,
        savings_rate:
          totalBudget > 0 ? Math.round((totalSavings / totalBudget) * 100) : 0,
        orders_with_savings: result.filter((r: any) => Number(r.savings) > 0)
          .length,
        details: result.slice(0, 100),
      };
    } catch (err) {
      this.logger.error(`Savings report error: ${err.message}`);
      return {
        total_savings: 0,
        total_spend: 0,
        total_budget: 0,
        savings_rate: 0,
        details: [],
      };
    }
  }

  // ============================================================
  // CSV Export
  // ============================================================

  private static readonly exportableReportTypes = [
    'procurement',
    'supplier_performance',
    'financial',
    'inventory',
  ] as const;

  async exportToCSV(
    orgId: string,
    reportType: string,
  ): Promise<{ filename: string; content: string; mime_type: string }> {
    const normalizedType = (reportType || '').trim().toLowerCase();
    if (!normalizedType) {
      throw new BadRequestException(
        `A report type is required. Supported types: ${AnalyticsService.exportableReportTypes.join(', ')}`,
      );
    }
    if (
      !(AnalyticsService.exportableReportTypes as readonly string[]).includes(
        normalizedType,
      )
    ) {
      throw new BadRequestException(
        `Cannot export unknown report type "${normalizedType}". Supported types: ${AnalyticsService.exportableReportTypes.join(', ')}`,
      );
    }
    let data: any[] = [];
    let columns: string[] = [];
    switch (normalizedType) {
      case 'procurement':
        const proc = await this.getProcurementAnalytics(orgId);
        data = (proc.purchase_orders?.by_status || []).map((r: any) => ({
          status: r.status,
          Count: r.count,
          Total: r.total,
        }));
        columns = ['Status', 'Count', 'Total'];
        break;
      case 'supplier_performance':
        const suppliers = await this.getSupplierPerformance(orgId);
        data = suppliers.map((s: any) => ({
          supplier_id: s.supplier_profile_id,
          Reliability: s.reliability_score,
          LeadTime: s.lead_time_days,
          UnitCost: s.unit_cost,
          Delivery: s.delivery_rating,
          Quality: s.quality_rating,
        }));
        columns = [
          'SupplierID',
          'Reliability',
          'LeadTime',
          'UnitCost',
          'Delivery',
          'Quality',
        ];
        break;
      case 'financial':
        const fin = await this.getFinancialAnalytics(orgId);
        data = [
          { metric: 'Invoice total', Amount: fin.invoices?.total ?? 0 },
          { metric: 'Invoice paid', Amount: fin.invoices?.paid ?? 0 },
          { metric: 'Invoice pending', Amount: fin.invoices?.pending ?? 0 },
          {
            metric: 'Payments received',
            Amount: fin.payments?.total_payments ?? 0,
          },
          {
            metric: 'Payment count',
            Amount: fin.payments?.payment_count ?? 0,
          },
        ];
        columns = ['Metric', 'Amount'];
        break;
      case 'inventory':
        const inv = await this.getInventoryAnalytics(orgId);
        data = inv.by_status.map((r: any) => ({
          status: r.status,
          Count: r.count,
          Quantity: r.total_quantity,
        }));
        columns = ['Status', 'Count', 'Quantity'];
        break;
      default:
        throw new BadRequestException(
          `Cannot export unknown report type "${normalizedType}"`,
        );
    }
    const csv = this.toCSV(data, columns);
    return {
      filename: `${normalizedType}-${new Date().toISOString().split('T')[0]}.csv`,
      content: csv,
      mime_type: 'text/csv',
    };
  }

  private toCSV(data: any[], columns: string[]): string {
    if (data.length === 0) return columns.join(',') + '\n';
    const escape = (v: any) => {
      if (v == null) return '';
      let s = String(v);
      // Prevent spreadsheet formula injection when the CSV is opened in
      // Excel/Sheets (cells beginning with =, +, - or @ are executable).
      if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
      s = s.replace(/"/g, '""');
      return /[,"\n]/.test(s) ? `"${s}"` : s;
    };
    const header = columns.join(',');
    const rows = data.map((row) =>
      columns.map((c) => escape(row[c])).join(','),
    );
    return [header, ...rows].join('\n');
  }

  // ============================================================
  // Supplier Spend Breakdown (top suppliers by spend)
  // ============================================================

  async getTopSuppliersBySpend(
    orgId: string,
    limit: number = 10,
    startDate?: Date,
    endDate?: Date,
  ): Promise<any> {
    try {
      const start = startDate || new Date(Date.now() - 365 * 86400000);
      const end = endDate || new Date();
      const result = await this.runRawQuery(
        `SELECT supplier_name, COUNT(*) as po_count, SUM(total_amount) as total_spend,
                AVG(total_amount) as avg_po_value,
                MAX(created_at) as last_order_date
         FROM procurement_purchase_orders
         WHERE organization_id = $1 AND created_at BETWEEN $2 AND $3
         GROUP BY supplier_name ORDER BY total_spend DESC LIMIT $4`,
        [orgId, start.toISOString(), end.toISOString(), limit],
      );
      return { top_suppliers: result, period: { start, end } };
    } catch (err) {
      this.logger.error(`Top suppliers error: ${err.message}`);
      return { top_suppliers: [] };
    }
  }

  // ============================================================
  // Compliance & On-Time Delivery Rate
  // ============================================================

  async getOnTimeDeliveryRate(
    orgId: string,
    startDate?: Date,
    endDate?: Date,
  ): Promise<any> {
    try {
      const start = startDate || new Date(Date.now() - 180 * 86400000);
      const end = endDate || new Date();
      const result = await this.runRawQuery(
        `SELECT 
          COUNT(*) as total_orders,
          SUM(CASE WHEN status = 'received' THEN 1 ELSE 0 END) as received,
          SUM(CASE WHEN actual_delivery_date IS NOT NULL AND expected_delivery_date IS NOT NULL 
                   AND actual_delivery_date <= expected_delivery_date THEN 1 ELSE 0 END) as on_time
         FROM procurement_purchase_orders
         WHERE organization_id = $1 AND created_at BETWEEN $2 AND $3`,
        [orgId, start.toISOString(), end.toISOString()],
      );
      const r = result[0] || {};
      const onTimeRate =
        r.total_orders > 0
          ? Math.round((Number(r.on_time || 0) / Number(r.total_orders)) * 100)
          : 0;
      return {
        on_time_rate: onTimeRate,
        total_orders: Number(r.total_orders || 0),
        on_time: Number(r.on_time || 0),
        late: Number(r.total_orders || 0) - Number(r.on_time || 0),
      };
    } catch (err) {
      this.logger.error(`On-time delivery error: ${err.message}`);
      return { on_time_rate: 0, total_orders: 0, on_time: 0, late: 0 };
    }
  }

  private async runRawQuery(sql: string, params: any[] = []): Promise<any> {
    const isSqlite =
      this.reportRepo.manager.connection.options.type === 'better-sqlite3';
    if (!isSqlite) {
      return this.reportRepo.manager.query(sql, params);
    }

    // Translate Postgres-specific functions before placeholder binding so
    // that no `$n` tokens are introduced after the binding step.
    sql = sql.replace(
      /TO_CHAR\(([^,]+),\s*'YYYY-MM'\)/g,
      "strftime('%Y-%m', $1)",
    );
    sql = sql.replace(
      /TO_CHAR\(([^,]+),\s*'YYYY-Q'\)/g,
      "strftime('%Y', $1) || '-Q' || (CAST((strftime('%m', $1) - 1) / 3 AS INT) + 1)",
    );
    // Postgres cast syntax (`$1::text`, `id::uuid`, ...) is not valid SQLite
    // and produced "unrecognized token: ':'" 500s on the dashboard, funnel,
    // savings and procurement analytics. SQLite is dynamically typed, so the
    // cast is not needed at all.
    sql = sql.replace(/::\s*[a-zA-Z_][a-zA-Z0-9_]*(\s*\[\s*\])?/g, '');

    // SQLite positional parameters do not support reuse of a numbered
    // parameter. Expand every `$n` occurrence into its own `?` and rebuild
    // the parameter list in the same order.
    const boundParams: any[] = [];
    sql = sql.replace(/\$(\d+)/g, (_match, index: string) => {
      const value = params[Number(index) - 1];
      if (value === undefined) {
        throw new Error(`Missing SQL parameter $${index}`);
      }
      boundParams.push(value);
      return '?';
    });

    return this.reportRepo.manager.query(sql, boundParams);
  }

  async getSupplyChainHealth(orgId: string): Promise<{
    generated_at: string;
    inbound: {
      open_plans: number;
      overdue_plans: number;
      outstanding_units: number;
      landed_costs_allocated: number;
    };
    returns: {
      open_claims: number;
      awaiting_recovery: number;
      disputed_recovery: number;
      credited_total: number;
    };
    inventory: {
      active_items: number;
      low_stock_items: number;
      total_on_hand_value: number;
    };
    financial: {
      open_invoices: number;
      overdue_invoices: number;
      outstanding_balance: number;
      credit_notes_issued: number;
    };
  }> {
    const today = new Date().toISOString().slice(0, 10);
    const safeQuery = async (sql: string, params: any[]) => {
      try {
        return await this.runRawQuery(sql, params);
      } catch {
        return [];
      }
    };

    const [inboundRows, landedRows, returnRows, invRows, invoiceRows] =
      await Promise.all([
        safeQuery(
          `SELECT
            SUM(CASE WHEN status IN ('expected','partial') THEN 1 ELSE 0 END) AS open_plans,
            SUM(CASE WHEN status IN ('expected','partial') AND expected_date < $2 THEN 1 ELSE 0 END) AS overdue_plans,
            COALESCE(SUM(CASE WHEN status IN ('expected','partial') THEN expected_quantity - accepted_quantity ELSE 0 END), 0) AS outstanding_units
           FROM inventory_inbound_plans
           WHERE organization_id = $1`,
          [orgId, today],
        ),
        safeQuery(
          `SELECT COALESCE(SUM(amount), 0) AS total_landed
           FROM inventory_inbound_landed_costs
           WHERE organization_id = $1`,
          [orgId],
        ),
        safeQuery(
          `SELECT
            SUM(CASE WHEN status IN ('pending','approved') THEN 1 ELSE 0 END) AS open_claims,
            SUM(CASE WHEN status = 'completed' AND recovery_status IN ('awaiting_supplier','acknowledged','in_replacement') THEN 1 ELSE 0 END) AS awaiting_recovery,
            SUM(CASE WHEN status = 'completed' AND recovery_status = 'disputed' THEN 1 ELSE 0 END) AS disputed_recovery,
            COALESCE(SUM(CASE WHEN recovery_status IN ('credited','settled') THEN COALESCE(credit_amount, 0) ELSE 0 END), 0) AS credited_total
           FROM inventory_inbound_returns
           WHERE organization_id = $1`,
          [orgId],
        ),
        safeQuery(
          `SELECT
            COUNT(i.id) AS active_items,
            SUM(CASE WHEN i.quantity_available <= i.reorder_point AND i.reorder_point > 0 THEN 1 ELSE 0 END) AS low_stock_items,
            COALESCE(SUM(i.quantity_on_hand * COALESCE(NULLIF(i.average_cost, 0), NULLIF(i.unit_cost, 0), 0)), 0) AS total_value
           FROM inventory_items i
           INNER JOIN inventory_warehouses w ON w.id = i.warehouse_id
           WHERE w.organization_id = $1 AND i.is_active = true`,
          [orgId],
        ),
        safeQuery(
          `SELECT
            SUM(CASE WHEN type = 'standard' AND status NOT IN ('paid','cancelled','draft') AND amount_remaining > 0 THEN 1 ELSE 0 END) AS open_invoices,
            SUM(CASE WHEN type = 'standard' AND status NOT IN ('paid','cancelled','draft') AND amount_remaining > 0 AND due_date IS NOT NULL AND due_date < $2 THEN 1 ELSE 0 END) AS overdue_invoices,
            COALESCE(SUM(CASE WHEN type = 'standard' AND status NOT IN ('paid','cancelled','draft') THEN amount_remaining ELSE 0 END), 0) AS outstanding_balance,
            SUM(CASE WHEN type = 'credit_note' AND status <> 'cancelled' THEN 1 ELSE 0 END) AS credit_notes_issued
           FROM payment_invoices
           WHERE organization_id = $1`,
          [orgId, today],
        ),
      ]);

    const ib = inboundRows[0] || {};
    const lc = landedRows[0] || {};
    const rt = returnRows[0] || {};
    const inv = invRows[0] || {};
    const fn = invoiceRows[0] || {};

    return {
      generated_at: new Date().toISOString(),
      inbound: {
        open_plans: Number(ib.open_plans || 0),
        overdue_plans: Number(ib.overdue_plans || 0),
        outstanding_units: Number(Number(ib.outstanding_units || 0).toFixed(4)),
        landed_costs_allocated: Number(Number(lc.total_landed || 0).toFixed(2)),
      },
      returns: {
        open_claims: Number(rt.open_claims || 0),
        awaiting_recovery: Number(rt.awaiting_recovery || 0),
        disputed_recovery: Number(rt.disputed_recovery || 0),
        credited_total: Number(Number(rt.credited_total || 0).toFixed(2)),
      },
      inventory: {
        active_items: Number(inv.active_items || 0),
        low_stock_items: Number(inv.low_stock_items || 0),
        total_on_hand_value: Number(Number(inv.total_value || 0).toFixed(2)),
      },
      financial: {
        open_invoices: Number(fn.open_invoices || 0),
        overdue_invoices: Number(fn.overdue_invoices || 0),
        outstanding_balance: Number(Number(fn.outstanding_balance || 0).toFixed(2)),
        credit_notes_issued: Number(fn.credit_notes_issued || 0),
      },
    };
  }
}
