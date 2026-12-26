import {
  BadRequestException,
  ConflictException,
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
import { ReportSchedule, ReportScheduleRun } from './entities/report-schedule.entity';
import { PurchaseOrder } from '../procurement/entities/purchase-order.entity';
import { Quote } from '../procurement/entities/quote.entity';
import { QuoteRequest } from '../procurement/entities/quote-request.entity';
import { Approval } from '../procurement/entities/approval.entity';
import { serializeCsv } from '../utils/csv.util';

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
    organization_id: string;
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
    this.validateReportParameters(data.type, parameters);
    const report = this.reportRepo.create({
      organization_id: data.organization_id,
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
    const data = await this.generateReport(orgId, type, parameters);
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

  async generateSavedReport(orgId: string, id: string, actorId: string): Promise<Report> {
    const definition = await this.getReport(id, orgId);
    if (definition.status !== 'saved') throw new BadRequestException('Only saved definitions can be generated');
    const data = await this.generateReport(orgId, definition.type, definition.parameters || {});
    return this.reportRepo.manager.transaction(async manager => {
      const repo = manager.getRepository(Report);
      const current = await repo.findOne({
        where: { id, organization_id: orgId },
        ...(manager.connection.options.type === 'postgres'
          ? { lock: { mode: 'pessimistic_read' as const } } : {}),
      });
      if (!current || current.status !== 'saved') throw new NotFoundException('Report definition not found');
      const snapshot = await repo.save(repo.create({
        organization_id: orgId, definition_id: id, name: definition.name, type: definition.type,
        parameters: definition.parameters || {}, data, format: 'json',
        status: 'generated', generated_by: actorId,
      }));
      await this.auditService.log({
        organization_id: orgId, actor_user_id: actorId, action: 'report.generated',
        resource_type: 'analytics_report', resource_id: snapshot.id, metadata: { definition_id: id },
      }, manager);
      return snapshot;
    });
  }

  async getReportHistory(orgId: string, id: string, page: number, limit: number) {
    const definition = await this.getReport(id, orgId);
    if (definition.status !== 'saved') throw new BadRequestException('Report definition required');
    const [items, total] = await this.reportRepo.findAndCount({
      where: { organization_id: orgId, definition_id: id, status: 'generated' },
      select: ['id', 'definition_id', 'name', 'type', 'status', 'parameters', 'created_at', 'generated_by', 'format'],
      order: { created_at: 'DESC', id: 'DESC' }, skip: (page - 1) * limit, take: limit,
    });
    return { items, total, page, limit, total_pages: Math.ceil(total / limit) };
  }

  private validateReportParameters(type: string, parameters: Record<string, any>) {
    if (!parameters || typeof parameters !== 'object' || Array.isArray(parameters))
      throw new BadRequestException('Report parameters must be an object');
    const allowed = type === 'procurement' ? ['range', 'currency'] : [];
    if (Object.keys(parameters).some(key => !allowed.includes(key)))
      throw new BadRequestException('Unsupported report parameters');
    if (parameters.range !== undefined && !['month', 'quarter', 'year', 'all'].includes(parameters.range))
      throw new BadRequestException('Invalid analytics range');
    if (parameters.currency !== undefined &&
      (typeof parameters.currency !== 'string' || !/^[A-Z]{3}$/.test(parameters.currency)))
      throw new BadRequestException('Invalid currency');
  }

  async exportSavedReport(orgId: string, id: string) {
    const report = await this.getReport(id, orgId);
    if (report.status !== 'generated' || report.data == null)
      throw new BadRequestException('Generate the report before exporting it');
    const data = report.data;
    let rows: any[], columns: string[];
    switch (report.type) {
      case 'procurement':
        rows = (data.purchase_orders?.by_status || []).map((r: any) => ({
          Status: r.status, Count: r.count, Total: r.total,
          Currency: data.currency || 'unspecified', Range: data.range || 'unspecified',
        }));
        columns = ['Status', 'Count', 'Total', 'Currency', 'Range'];
        break;
      case 'supplier_performance':
        rows = (Array.isArray(data) ? data : []).map((r: any) => ({
          SupplierID: r.supplier_profile_id, Reliability: r.reliability_score,
          LeadTime: r.lead_time_days, UnitCost: r.unit_cost,
          Delivery: r.delivery_rating, Quality: r.quality_rating,
        }));
        columns = ['SupplierID', 'Reliability', 'LeadTime', 'UnitCost', 'Delivery', 'Quality'];
        break;
      case 'financial':
        rows = this.financialExportRows(data);
        columns = ['Currency', 'Metric', 'Amount'];
        break;
      case 'inventory':
        rows = (data.by_status || []).map((r: any) => ({
          Status: r.status, Count: r.count, Quantity: r.total_quantity,
        }));
        columns = ['Status', 'Count', 'Quantity'];
        break;
      default: throw new BadRequestException('Unsupported report type');
    }
    return { filename: `${report.type}-${report.id}.csv`, content: this.toCSV(rows, columns), mime_type: 'text/csv' };
  }

  /** Supported report types for validation and documentation. */
  static readonly REPORT_TYPES = [
    'procurement',
    'supplier_performance',
    'inventory',
    'financial',
  ];

  async getReport(id: string, organizationId: string): Promise<Report> {
    // Tenant-scoped: an id from another organisation must not resolve.
    const report = await this.reportRepo.findOne({
      where: { id, organization_id: organizationId },
    });
    if (!report) throw new NotFoundException('Report not found');
    return report;
  }

  async deleteReport(id: string, organizationId: string, actorId?: string): Promise<void> {
    if (!organizationId) throw new BadRequestException('Workspace required');
    await this.reportRepo.manager.transaction(async manager => {
      const reports = manager.getRepository(Report);
      const report = await reports.findOne({
        where: { id, organization_id: organizationId },
        ...(manager.connection.options.type === 'postgres'
          ? { lock: { mode: 'pessimistic_write' as const } } : {}),
      });
      if (!report) throw new NotFoundException('Report not found');
      if (report.status === 'saved') {
        const schedules = await manager.getRepository(ReportSchedule).countBy({
          organization_id: organizationId, definition_id: id, archived: false,
        });
        if (schedules) throw new ConflictException('Archive report schedules before deleting this definition');
      } else if (report.status === 'generated') {
        const runs = await manager.getRepository(ReportScheduleRun).countBy({
          organization_id: organizationId, snapshot_id: id,
        });
        if (runs) throw new ConflictException('Scheduled snapshots are retained with their run history');
      }
      await reports.remove(report);
      await this.auditService.log({ organization_id: organizationId, actor_user_id: actorId,
        action: 'report.deleted', resource_type: 'analytics_report', resource_id: id,
        metadata: { status: report.status, definition_id: report.definition_id },
      }, manager);
    });
  }

  async getReports(orgId: string, type?: string, summary = false): Promise<Report[]> {
    if (!orgId) throw new BadRequestException('Workspace required');
    const where: any = { organization_id: orgId };
    if (type) where.type = type;
    return this.reportRepo.find({ where, order: { created_at: 'DESC', id: 'DESC' },
      ...(summary ? { select: ['id', 'name', 'type', 'status', 'parameters', 'created_at', 'generated_by', 'format'] as (keyof Report)[] } : {}) });
  }

  // ============================================================
  // Dashboards
  // ============================================================

  async createDashboard(data: {
    organization_id: string;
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
      organization_id: data.organization_id,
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

  async deleteDashboard(id: string, organizationId: string): Promise<void> {
    const dashboard = await this.dashboardRepo.findOne({
      where: { id, organization_id: organizationId },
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
    organization_id: string;
    name: string;
    metric: string;
    value: number;
    previous_value?: number;
    trend?: string;
    unit?: string;
  }): Promise<KPI> {
    const existing = await this.kpiRepo.findOne({
      where: { organization_id: data.organization_id, metric: data.metric },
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

  async getDashboard(orgId: string, range: string = 'year', currency = 'INR'): Promise<any> {
    if (!['month', 'quarter', 'year', 'all'].includes(range))
      throw new BadRequestException('Invalid analytics range');
    if (typeof currency !== 'string' || !/^[A-Z]{3}$/.test(currency))
      throw new BadRequestException('Invalid currency');
    const start = this.getRangeStart(range);
    const isPostgres =
      this.poRepo.metadata.connection.options.type === 'postgres';
    const castText = isPostgres ? '::text' : '';
    const monthFormatter = isPostgres
      ? `to_char(created_at, 'YYYY-MM')`
      : `strftime('%Y-%m', created_at)`;
    const startStr = isPostgres ? start.toISOString() : start.toISOString().replace('T', ' ').replace('Z', '');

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
         WHERE organization_id = $1 AND created_at >= $2 AND currency = $3`,
        [orgId, startStr, currency],
      ),
      this.runRawQuery(
        `SELECT status, COUNT(*) as count, COALESCE(SUM(total_amount), 0) as total 
         FROM procurement_purchase_orders 
         WHERE organization_id = $1 AND created_at >= $2 AND currency = $3
         GROUP BY status`,
        [orgId, startStr, currency],
      ),
      this.runRawQuery(
        `SELECT status, COUNT(*) as count 
         FROM inquiries 
         WHERE buyer_org_id${castText} = $1${castText} AND created_at >= $2 
         GROUP BY status`,
        [orgId, startStr],
      ),
      this.runRawQuery(
        `SELECT q.status, COUNT(*) as count, COALESCE(SUM(q.total_amount), 0) as total 
         FROM procurement_quotes q 
         LEFT JOIN inquiries i ON q.inquiry_id${castText} = i.id${castText}
         LEFT JOIN procurement_quote_requests qr ON q.quote_request_id${castText} = qr.id${castText}
         WHERE (q.organization_id${castText} = $1${castText} OR i.buyer_org_id${castText} = $1${castText} OR qr.organization_id${castText} = $1${castText}) AND q.created_at >= $2 AND q.currency = $3
         GROUP BY q.status`,
        [orgId, startStr, currency],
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
         WHERE organization_id = $1 AND created_at >= $2 AND currency = $3
         GROUP BY month 
         ORDER BY month ASC`,
        [orgId, startStr, currency],
      ),
      this.runRawQuery(
        `SELECT COALESCE(supplier_name, supplier_id, 'Unassigned supplier') as supplier, 
                COALESCE(SUM(total_amount), 0) as spend, 
                COUNT(*) as orders 
         FROM procurement_purchase_orders 
         WHERE organization_id = $1 AND created_at >= $2 AND currency = $3
         GROUP BY supplier 
         ORDER BY spend DESC 
         LIMIT 10`,
        [orgId, startStr, currency],
      ),
      isPostgres
        ? this.runRawQuery(
            `SELECT COALESCE(AVG(EXTRACT(DAY FROM (COALESCE(actual_delivery_date, expected_delivery_date, delivery_date)::timestamp - created_at::timestamp))), 0) as avg_lead_time 
             FROM procurement_purchase_orders 
             WHERE organization_id = $1 AND created_at >= $2 AND currency = $3
               AND COALESCE(actual_delivery_date, expected_delivery_date, delivery_date) IS NOT NULL`,
            [orgId, startStr, currency],
          )
        : this.runRawQuery(
            `SELECT COALESCE(AVG(julianday(COALESCE(actual_delivery_date, expected_delivery_date, delivery_date)) - julianday(created_at)), 0) as avg_lead_time 
             FROM procurement_purchase_orders 
             WHERE organization_id = $1 AND created_at >= $2 AND currency = $3
               AND COALESCE(actual_delivery_date, expected_delivery_date, delivery_date) IS NOT NULL`,
            [orgId, startStr, currency],
          ),
      this.runRawQuery(
        `SELECT 
           ${isPostgres ? `to_char(po.created_at, 'YYYY-MM')` : `strftime('%Y-%m', po.created_at)`} as month,
           COALESCE(SUM(CASE WHEN q.total_amount > po.total_amount THEN q.total_amount - po.total_amount ELSE 0 END), 0) as savings,
           COALESCE(SUM(po.total_amount), 0) as spend
         FROM procurement_purchase_orders po
         LEFT JOIN procurement_quotes q ON po.quote_id${castText} = q.id${castText} AND q.currency = po.currency
           AND (q.organization_id${castText} = po.organization_id${castText}
             OR EXISTS (SELECT 1 FROM inquiries qi WHERE qi.id${castText} = q.inquiry_id${castText} AND qi.buyer_org_id${castText} = po.organization_id${castText})
             OR EXISTS (SELECT 1 FROM procurement_quote_requests qr WHERE qr.id${castText} = q.quote_request_id${castText} AND qr.organization_id${castText} = po.organization_id${castText}))
         WHERE po.organization_id = $1 AND po.created_at >= $2 AND po.currency = $3
         GROUP BY month
         ORDER BY month ASC`,
        [orgId, startStr, currency],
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
      currency,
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
    if (range === 'month') start.setUTCDate(now.getUTCDate() - 30);
    else if (range === 'quarter') start.setUTCDate(now.getUTCDate() - 90);
    else if (range === 'all') return new Date('1970-01-01T00:00:00Z');
    else start.setUTCDate(now.getUTCDate() - 365);
    return start;
  }

  async getDashboardCurrencies(orgId: string): Promise<string[]> {
    const rows = await this.poRepo.createQueryBuilder('po')
      .select('DISTINCT po.currency', 'currency')
      .where('po.organization_id = :orgId', { orgId })
      .orderBy('po.currency', 'ASC').take(100).getRawMany();
    return [...new Set(['INR', ...rows.map(row => String(row.currency))
      .filter(value => /^[A-Z]{3}$/.test(value))])];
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
      throw err;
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
      throw err;
    }
  }

  async getFinancialAnalytics(orgId: string): Promise<any> {
    const [invoices, payments] = await Promise.all([
      this.runRawQuery(
        `SELECT UPPER(TRIM(currency)) as currency, COALESCE(SUM(total_amount), 0) as total,
          COALESCE(SUM(CASE WHEN status = 'paid' THEN total_amount ELSE 0 END), 0) as paid,
          COALESCE(SUM(CASE WHEN status IN ('pending','issued','sent','partial','overdue')
            THEN total_amount ELSE 0 END), 0) as pending
         FROM payment_invoices WHERE organization_id = $1 GROUP BY UPPER(TRIM(currency))`, [orgId]),
      this.runRawQuery(
        `SELECT UPPER(TRIM(currency)) as currency,
          COALESCE(SUM(CASE WHEN transaction_type <> 'refund' THEN amount ELSE 0 END), 0) as total_payments,
          COALESCE(SUM(CASE WHEN transaction_type = 'refund' THEN amount ELSE 0 END), 0) as refunds,
          COUNT(*) as payment_count FROM payment_transactions
         WHERE organization_id = $1 AND status = 'completed' GROUP BY UPPER(TRIM(currency))`, [orgId]),
    ]);
    const currencies = [...new Set([...invoices, ...payments].map(row => row.currency))].sort();
    return { by_currency: currencies.map(currency => {
      const invoice = invoices.find(row => row.currency === currency);
      const payment = payments.find(row => row.currency === currency);
      const gross = Number(payment?.total_payments || 0), refunds = Number(payment?.refunds || 0);
      return { currency, invoices: { total: Number(invoice?.total || 0), paid: Number(invoice?.paid || 0),
        pending: Number(invoice?.pending || 0) }, payments: { total_payments: gross, refunds,
        net_payments: Math.round((gross - refunds) * 100) / 100, payment_count: Number(payment?.payment_count || 0) } };
    }) };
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

  async generateReport(orgId: string, type: string, parameters: Record<string, any> = {}): Promise<any> {
    this.validateReportParameters(type, parameters);
    switch (type) {
      case 'procurement':
        return this.getDashboard(orgId, parameters.range ?? 'all', parameters.currency ?? 'INR');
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
    if (!orgId) throw new BadRequestException('Workspace required');
      const start = startDate || new Date(Date.now() - 365 * 86400000);
      const end = endDate || new Date();
      const allowed = ['supplier', 'category', 'time', 'department', 'region'];
      if (!Array.isArray(dimensions) || !dimensions.length || dimensions.some(d => !allowed.includes(d)))
        throw new BadRequestException('Invalid spend dimensions');
      if (!Number.isFinite(start.getTime()) || !Number.isFinite(end.getTime()) || start > end)
        throw new BadRequestException('Invalid spend period');
      const validDims = [...new Set(dimensions)];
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
                po.currency as currency, COUNT(*) as po_count,
                COALESCE(SUM(po.total_amount), 0) as total_spend,
                COALESCE(AVG(po.total_amount), 0) as avg_spend
         FROM procurement_purchase_orders po
         WHERE po.organization_id = $1 AND po.created_at BETWEEN $2 AND $3
         GROUP BY po.currency, ${groupList}
         ORDER BY po.currency, total_spend DESC, ${groupList}`,
        [orgId, start.toISOString(), end.toISOString()],
      );
      return { dimensions: validDims, start: start.toISOString(), end: end.toISOString(), data: result };
  }

  async exportSpendCube(orgId: string, dimensions: Parameters<AnalyticsService['getSpendCube']>[1], start?: Date, end?: Date) {
    const cube = await this.getSpendCube(orgId, dimensions, start, end);
    const keys = [...cube.dimensions, 'currency', 'po_count', 'total_spend', 'avg_spend'];
    return serializeCsv(keys.map(key => ({ header: key, key })), cube.data);
  }

  // ============================================================
  // Savings Tracking (estimated vs actual)
  // ============================================================

  async getSavingsReport(
    orgId: string,
    startDate?: Date,
    endDate?: Date,
    currency?: string,
    page = 1,
    limit = 50,
  ): Promise<any> {
    const { sql, params, start, end } = this.savingsSource(orgId, startDate, endDate, currency);
    if (!Number.isSafeInteger(page) || page < 1 || page > 1000000 ||
        !Number.isSafeInteger(limit) || limit < 1 || limit > 100) {
      throw new BadRequestException('Invalid savings pagination');
    }
    const groups = await this.runRawQuery(`${sql}
      SELECT currency, COUNT(*) AS order_count, COUNT(quoted_amount) AS comparable_count,
        COALESCE(SUM(total_amount), 0) AS total_spend,
        COALESCE(SUM(CASE WHEN quoted_amount IS NOT NULL THEN total_amount ELSE 0 END), 0) AS comparable_spend,
        COALESCE(SUM(quoted_amount), 0) AS quoted_total,
        COALESCE(SUM(CASE WHEN quoted_amount > total_amount THEN quoted_amount - total_amount ELSE 0 END), 0) AS gross_savings,
        COALESCE(SUM(CASE WHEN total_amount > quoted_amount THEN total_amount - quoted_amount ELSE 0 END), 0) AS overruns,
        COUNT(CASE WHEN quoted_amount > total_amount THEN 1 END) AS orders_with_savings
      FROM comparable GROUP BY currency ORDER BY currency`, params);
    const byCurrency = groups.map((row: any) => ({ ...row,
      order_count: Number(row.order_count), comparable_count: Number(row.comparable_count),
      orders_with_savings: Number(row.orders_with_savings),
      savings_rate: Number(row.quoted_total) > 0
        ? Math.round((Number(row.gross_savings) - Number(row.overruns)) / Number(row.quoted_total) * 10000) / 100 : null,
    }));
    const details = await this.runRawQuery(`${sql}
      SELECT *, CASE WHEN quoted_amount IS NOT NULL THEN quoted_amount - total_amount ELSE NULL END AS savings
      FROM comparable ORDER BY created_at DESC, id DESC LIMIT $${params.length + 1} OFFSET $${params.length + 2}`,
    [...params, limit, (page - 1) * limit]);
    const total = byCurrency.reduce((sum: number, row: any) => sum + row.order_count, 0);
    const single = byCurrency.length === 1 ? byCurrency[0] : undefined;
    return { start: start.toISOString(), end: end.toISOString(), by_currency: byCurrency,
      total, page, limit, total_pages: Math.max(1, Math.ceil(total / limit)), details,
      // Legacy scalar fields are meaningful only when the result has one currency.
      total_savings: single ? Number(single.gross_savings) - Number(single.overruns) : null,
      total_spend: single ? Number(single.total_spend) : null,
      total_budget: single ? Number(single.quoted_total) : null,
      savings_rate: single?.savings_rate ?? null, orders_with_savings: single?.orders_with_savings ?? null };
  }

  private savingsSource(orgId: string, startDate?: Date, endDate?: Date, currency?: string) {
    if (!orgId || (currency !== undefined && !/^[A-Z]{3}$/.test(currency))) {
      throw new BadRequestException('Invalid workspace or currency');
    }
    const start = startDate || new Date(Date.now() - 365 * 86400000);
    const end = endDate || new Date();
    if (!Number.isFinite(start.getTime()) || !Number.isFinite(end.getTime()) || start > end) {
      throw new BadRequestException('Invalid savings period');
    }
    const pg = this.reportRepo.manager.connection.options.type === 'postgres';
    const cast = pg ? '::text' : '';
    const normalized = `COALESCE(NULLIF(UPPER(TRIM(po.currency)), ''), 'UNSPECIFIED')`;
    const params: any[] = [orgId, start.toISOString(), end.toISOString()];
    const currencyFilter = currency ? ` AND ${normalized} = $4` : '';
    if (currency) params.push(currency);
    const sql = `WITH comparable AS (
      SELECT po.id, po.po_number, po.supplier_name, po.total_amount, po.created_at,
        ${normalized} AS currency,
        CASE WHEN q.total_amount >= 0 AND po.total_amount >= 0 THEN q.total_amount ELSE NULL END AS quoted_amount
      FROM procurement_purchase_orders po
      LEFT JOIN procurement_quotes q ON po.quote_id${cast} = q.id${cast}
        AND UPPER(TRIM(q.currency)) = UPPER(TRIM(po.currency)) AND NULLIF(TRIM(po.currency), '') IS NOT NULL
        AND (q.organization_id${cast} = po.organization_id${cast}
          OR EXISTS (SELECT 1 FROM procurement_quote_requests qr WHERE qr.id${cast} = q.quote_request_id${cast} AND qr.organization_id${cast} = po.organization_id${cast})
          OR EXISTS (SELECT 1 FROM inquiries i WHERE i.id${cast} = q.inquiry_id${cast} AND i.buyer_org_id${cast} = po.organization_id${cast}))
      WHERE po.organization_id = $1 AND po.created_at BETWEEN $2 AND $3
        AND LOWER(COALESCE(po.status, '')) NOT IN ('draft', 'cancelled', 'canceled', 'rejected')${currencyFilter}
    )`;
    return { sql, params, start, end };
  }

  async exportSavingsReport(orgId: string, start?: Date, end?: Date, currency?: string) {
    const { sql, params } = this.savingsSource(orgId, start, end, currency);
    const rows = await this.runRawQuery(`${sql}
      SELECT *, CASE WHEN quoted_amount IS NOT NULL THEN quoted_amount - total_amount ELSE NULL END AS savings
      FROM comparable ORDER BY created_at DESC, id DESC LIMIT 10001`, params);
    if (rows.length > 10000) throw new BadRequestException('Export exceeds 10,000 orders. Narrow the date range or currency.');
    const keys = ['po_number', 'supplier_name', 'currency', 'created_at', 'total_amount', 'quoted_amount', 'savings'];
    return serializeCsv(keys.map(key => ({ header: key, key })), rows);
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
    scope: { range?: string; currency?: string } = {},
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
        const proc = await this.getDashboard(orgId, scope.range || 'all', scope.currency || 'INR');
        data = (proc.purchase_orders?.by_status || []).map((r: any) => ({
          Status: r.status,
          Count: r.count,
          Total: r.total,
          Currency: proc.currency,
          Range: proc.range,
        }));
        columns = ['Status', 'Count', 'Total', 'Currency', 'Range'];
        break;
      case 'supplier_performance':
        const suppliers = await this.getSupplierPerformance(orgId);
        data = suppliers.map((s: any) => ({
          SupplierID: s.supplier_profile_id,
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
        data = this.financialExportRows(fin);
        columns = ['Currency', 'Metric', 'Amount'];
        break;
      case 'inventory':
        const inv = await this.getInventoryAnalytics(orgId);
        data = inv.by_status.map((r: any) => ({
          Status: r.status,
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

  private financialExportRows(data: any): Array<{ Currency: string; Metric: string; Amount: number }> {
    const buckets = Array.isArray(data.by_currency) ? data.by_currency : [{ ...data, currency: 'unspecified' }];
    return buckets.flatMap((bucket: any) => [
      ['Invoice total', bucket.invoices?.total], ['Invoice paid', bucket.invoices?.paid],
      ['Invoice pending', bucket.invoices?.pending], ['Payments received', bucket.payments?.total_payments],
      ['Refunds', bucket.payments?.refunds], ['Net payments', bucket.payments?.net_payments],
      ['Payment count', bucket.payments?.payment_count],
    ].filter(([, value]) => value !== undefined && value !== null)
      .map(([metric, amount]) => ({ Currency: bucket.currency || 'unspecified', Metric: String(metric), Amount: Number(amount) })));
  }

  private toCSV(data: any[], columns: string[]): string {
    return serializeCsv(columns.map(key => ({ header: key, key })), data);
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
}
