import {
  Injectable,
  Logger,
  BadRequestException,
  NotFoundException,
  ForbiddenException,
  ConflictException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, DataSource, LessThan, Brackets } from 'typeorm';
import { Cron, CronExpression } from '@nestjs/schedule';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { randomUUID } from 'node:crypto';

import {
  ReportDefinition,
  ReportExecution,
  Dashboard,
  KPIDefinition,
  KPIValue,
  ScheduledReport,
  ReportSubscription,
} from '../entities/advanced-reporting.entity';
import { evaluateNumericExpression } from '../numeric-expression.util';

const MAX_REPORT_ROWS = 5_000;
const MAX_REPORT_FILTERS = 100;
const FORBIDDEN_REPORT_SOURCE =
  /(auth|user|session|token|api.?key|credential|secret|password|audit|payment|bank|invoice|contract|dispute|document|signature|notification|reset|otp)/i;
const FORBIDDEN_REPORT_COLUMN =
  /(password|secret|token|credential|authorization|private|api.?key|access.?key|reset|otp|session|refresh|signing|bank.?account|routing|iban|swift|ssn|social.?security|tax.?id|national.?id|birth|salary|email|phone|mobile|address)/i;

export interface ReportExecutionRequest {
  report_id: string;
  parameters?: Record<string, any>;
  triggered_by?: 'manual' | 'scheduled';
}

export interface ReportAccessContext {
  userId: string;
  role?: string;
  teamId?: string;
}

export interface DashboardWidgetConfig {
  type: 'report' | 'chart' | 'kpi' | 'table' | 'text' | 'image' | 'iframe' | 'custom';
  title: string;
  config: Record<string, any>;
  position: { x: number; y: number; w: number; h: number };
  reportId?: string;
  chartConfig?: Record<string, any>;
  kpiConfig?: any;
  refreshInterval: number;
  filters: Record<string, any>;
  drillDownEnabled: boolean;
}

@Injectable()
export class AdvancedReportingService {
  private readonly logger = new Logger(AdvancedReportingService.name);

  constructor(
    @InjectRepository(ReportDefinition)
    private readonly reportDefRepo: Repository<ReportDefinition>,
    @InjectRepository(ReportExecution)
    private readonly reportExecRepo: Repository<ReportExecution>,
    @InjectRepository(Dashboard)
    private readonly dashboardRepo: Repository<Dashboard>,
    @InjectRepository(KPIDefinition)
    private readonly kpiDefRepo: Repository<KPIDefinition>,
    @InjectRepository(KPIValue)
    private readonly kpiValueRepo: Repository<KPIValue>,
    @InjectRepository(ScheduledReport)
    private readonly scheduledReportRepo: Repository<ScheduledReport>,
    @InjectRepository(ReportSubscription)
    private readonly subscriptionRepo: Repository<ReportSubscription>,
    private readonly dataSource: DataSource,
    private readonly eventEmitter: EventEmitter2,
  ) {}

  // ==================== REPORT DEFINITIONS ====================

  async createReportDefinition(
    organizationId: string,
    userId: string,
    data: Partial<ReportDefinition>,
  ): Promise<ReportDefinition> {
    this.validateReportDefinition(data);
    const report = this.reportDefRepo.create({
      code: data.code,
      name: data.name,
      description: data.description,
      category: data.category,
      report_type: data.report_type,
      data_source: data.data_source,
      columns: data.columns,
      visualizations: data.visualizations,
      parameters: data.parameters,
      scheduling: data.scheduling,
      permissions: data.permissions,
      cache: data.cache,
      organization_id: organizationId,
      created_by: userId,
      status: 'draft',
      version: 1,
    });

    return this.reportDefRepo.save(report);
  }

  async getReportDefinitions(
    organizationId: string,
    filters?: {
      category?: string;
      status?: string;
      isPublic?: boolean;
    },
    limit = 50,
    offset = 0,
    access?: ReportAccessContext,
  ): Promise<{ items: ReportDefinition[]; total: number }> {
    const query = this.reportDefRepo
      .createQueryBuilder('report')
      .where('report.organization_id = :organizationId', { organizationId });

    if (filters?.category) query.andWhere('report.category = :category', { category: filters.category });
    if (filters?.status) query.andWhere('report.status = :status', { status: filters.status });
    if (filters?.isPublic !== undefined) {
      query.andWhere('report.permissions LIKE :publicFlag', {
        publicFlag: `%"is_public":${filters.isPublic}%`,
      });
    }

    if (access && !this.isPrivilegedReportingRole(access.role)) {
      query.andWhere(new Brackets((accessQuery) => {
        accessQuery.where('report.created_by = :reportAccessUserId', { reportAccessUserId: access.userId })
          .orWhere('report.permissions LIKE :reportAccessPublic', { reportAccessPublic: '%"is_public":true%' })
          .orWhere('report.permissions LIKE :reportAccessRole', { reportAccessRole: `%"${access.role || ''}"%` })
          .orWhere('report.permissions LIKE :reportAccessUser', { reportAccessUser: `%"${access.userId}"%` });
        if (access.teamId) {
          accessQuery.orWhere('report.permissions LIKE :reportAccessTeam', { reportAccessTeam: `%"${access.teamId}"%` });
        }
      }));
    }

    const [items, total] = await query
      .orderBy('report.updated_at', 'DESC')
      .skip(offset)
      .take(limit)
      .getManyAndCount();

    return { items, total };
  }

  async getReportDefinition(reportId: string, organizationId: string): Promise<ReportDefinition> {
    const report = await this.reportDefRepo.findOne({
      where: { id: reportId, organization_id: organizationId },
    });
    if (!report) throw new NotFoundException('Report definition not found');
    return report;
  }

  async getAccessibleReportDefinition(reportId: string, organizationId: string, access: ReportAccessContext): Promise<ReportDefinition> {
    const report = await this.getReportDefinition(reportId, organizationId);
    if (!this.canViewReport(report, access)) throw new NotFoundException('Report definition not found');
    return report;
  }

  async updateReportDefinition(
    reportId: string,
    organizationId: string,
    userId: string,
    data: Partial<ReportDefinition>,
    access?: ReportAccessContext,
  ): Promise<ReportDefinition> {
    const report = await this.getReportDefinition(reportId, organizationId);
    this.assertCanModifyReport(report, access || { userId });
    const editableFields: Array<keyof ReportDefinition> = [
      'code', 'name', 'description', 'category', 'report_type', 'data_source',
      'columns', 'visualizations', 'parameters', 'scheduling', 'permissions', 'cache',
    ];
    const updates = Object.fromEntries(
      editableFields.filter((key) => data[key] !== undefined).map((key) => [key, data[key]]),
    ) as Partial<ReportDefinition>;
    this.validateReportDefinition({ ...report, ...updates });
    Object.assign(report, updates);
    report.version = (report.version || 1) + 1;
    report.last_updated_by = userId;

    return this.reportDefRepo.save(report);
  }

  async publishReportDefinition(
    reportId: string,
    organizationId: string,
    userId: string,
    access?: ReportAccessContext,
  ): Promise<ReportDefinition> {
    const report = await this.getReportDefinition(reportId, organizationId);
    this.assertCanModifyReport(report, access || { userId });
    report.status = 'published';
    report.published_at = new Date();
    report.last_updated_by = userId;
    return this.reportDefRepo.save(report);
  }

  async deleteReportDefinition(reportId: string, organizationId: string, access?: ReportAccessContext): Promise<void> {
    const report = await this.getReportDefinition(reportId, organizationId);
    this.assertCanModifyReport(report, access);
    await this.reportDefRepo.remove(report);
  }

  // ==================== REPORT EXECUTION ====================

  async executeReport(
    organizationId: string,
    userId: string,
    request: ReportExecutionRequest,
    access?: ReportAccessContext,
  ): Promise<ReportExecution> {
    const reportDef = access
      ? await this.getAccessibleReportDefinition(request.report_id, organizationId, access)
      : await this.getReportDefinition(request.report_id, organizationId);
    this.validateReportDefinition(reportDef);
    const parameters = this.resolveReportParameters(reportDef, request.parameters || {});

    // Create execution record
    const execution = this.reportExecRepo.create({
      organization_id: organizationId,
      report_id: request.report_id,
      parameters,
      status: 'pending',
      triggered_by: request.triggered_by || 'manual',
      executed_by: userId,
      executed_at: new Date(),
    });

    const savedExecution = await this.reportExecRepo.save(execution);

    try {
      // Update status to running
      savedExecution.status = 'running';
      await this.reportExecRepo.save(savedExecution);

      // Build and execute query
      const { data, columns, rowCount } = await this.buildAndExecuteQuery(reportDef, parameters, organizationId);

      // Update execution with results
      savedExecution.status = 'completed';
      savedExecution.result = {
        row_count: rowCount,
        column_count: columns.length,
        execution_time_ms: Date.now() - savedExecution.executed_at.getTime(),
        data_size_bytes: Buffer.byteLength(JSON.stringify(data), 'utf8'),
        cache_hit: false,
        preview_data: data.slice(0, 100),
        columns,
      };
      savedExecution.completed_at = new Date();
      await this.reportExecRepo.save(savedExecution);

      // Emit event
      this.eventEmitter.emit('report.executed', { execution: savedExecution, report: reportDef });

      return savedExecution;
    } catch (error) {
      this.logger.error(`Report execution failed:`, error);
      savedExecution.status = 'failed';
      savedExecution.error = {
        message: error instanceof BadRequestException ? error.message : 'Report execution failed',
        stack: undefined,
        stage: 'query',
      };
      savedExecution.completed_at = new Date();
      await this.reportExecRepo.save(savedExecution);
      throw error;
    }
  }

  async getReportExecutions(
    organizationId: string,
    reportId?: string,
    limit = 50,
    access?: ReportAccessContext,
  ): Promise<ReportExecution[]> {
    if (reportId && access) await this.getAccessibleReportDefinition(reportId, organizationId, access);
    const query = this.reportExecRepo
      .createQueryBuilder('exec')
      .where('exec.organization_id = :organizationId', { organizationId });

    if (reportId) query.andWhere('exec.report_id = :reportId', { reportId });

    const take = Number.isFinite(Number(limit)) ? Math.max(1, Math.min(Math.floor(Number(limit)), 100)) : 50;
    return query.orderBy('exec.executed_at', 'DESC').limit(take).getMany();
  }

  async getReportExecution(executionId: string, organizationId: string, access?: ReportAccessContext): Promise<ReportExecution> {
    const execution = await this.reportExecRepo.findOne({
      where: { id: executionId, organization_id: organizationId },
    });
    if (!execution) throw new NotFoundException('Report execution not found');
    if (access) await this.getAccessibleReportDefinition(execution.report_id, organizationId, access);
    return execution;
  }

  getReportableSources(): Array<{ entity: string; label: string; columns: Array<{ field: string; type: string }> }> {
    return this.dataSource.entityMetadatas
      .filter((metadata) => this.isReportableMetadata(metadata))
      .sort((a, b) => a.name.localeCompare(b.name))
      .map((metadata) => ({
        entity: metadata.name,
        label: metadata.name.replace(/([a-z])([A-Z])/g, '$1 $2'),
        columns: metadata.columns
          .filter((column) => this.isReportableColumn(column))
          .map((column) => ({ field: column.propertyName, type: String(column.type) })),
      }));
  }

  async exportReport(
    organizationId: string,
    userId: string,
    reportId: string,
    parameters: Record<string, any>,
    format: 'csv' | 'json',
    access?: ReportAccessContext,
  ): Promise<{ file_name: string; content_type: string; content: string }> {
    if (format !== 'csv' && format !== 'json') throw new BadRequestException('Export format must be csv or json');
    const report = access
      ? await this.getAccessibleReportDefinition(reportId, organizationId, access)
      : await this.getReportDefinition(reportId, organizationId);
    this.validateReportDefinition(report);
    const resolvedParameters = this.resolveReportParameters(report, parameters || {});
    if (!report.permissions?.export_allowed) throw new ForbiddenException('Export is not enabled for this report');
    const startedAt = Date.now();
    const result = await this.buildAndExecuteQuery(report, resolvedParameters, organizationId);
    const content = format === 'json'
      ? JSON.stringify({ columns: result.columns, row_count: result.rowCount, data: result.data }, null, 2)
      : this.toCsv(result.data, result.columns, report.columns);
    if (Buffer.byteLength(content, 'utf8') > 10 * 1024 * 1024) {
      throw new BadRequestException('Export exceeds the 10 MB response limit; narrow the report filters');
    }

    const completedAt = new Date();
    const exportExecution = await this.reportExecRepo.save(this.reportExecRepo.create({
      organization_id: organizationId,
      report_id: report.id,
      parameters: resolvedParameters,
      status: 'completed',
      triggered_by: 'api',
      executed_by: userId,
      executed_at: new Date(startedAt),
      completed_at: completedAt,
      result: {
        row_count: result.rowCount,
        column_count: result.columns.length,
        execution_time_ms: Date.now() - startedAt,
        data_size_bytes: Buffer.byteLength(content, 'utf8'),
        cache_hit: false,
        preview_data: result.data.slice(0, 100),
        columns: result.columns,
      },
      exports: [],
      error: {} as ReportExecution['error'],
    }));

    const stem = (report.code || report.id).toLowerCase().replace(/[^a-z0-9_-]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 80) || 'report';
    this.eventEmitter.emit('report.exported', {
      organization_id: organizationId,
      user_id: userId,
      report_id: report.id,
      format,
      row_count: result.rowCount,
      execution_id: exportExecution.id,
      created_at: new Date().toISOString(),
    });
    return {
      file_name: `${stem}-${new Date().toISOString().slice(0, 10)}.${format}`,
      content_type: format === 'csv' ? 'text/csv; charset=utf-8' : 'application/json; charset=utf-8',
      content,
    };
  }

  // ==================== DASHBOARDS ====================

  async createDashboard(
    organizationId: string,
    userId: string,
    data: {
      name: string;
      description?: string;
      category: Dashboard['category'];
      layout: Dashboard['layout'];
      globalFilters?: Dashboard['global_filters'];
      theme?: Dashboard['theme'];
      isPublic?: boolean;
      sharing?: Dashboard['sharing'];
    },
  ): Promise<Dashboard> {
    const categories = ['executive', 'operational', 'analytical', 'tactical', 'personal', 'shared'];
    if (typeof data.name !== 'string' || !data.name.trim() || data.name.length > 200 || !categories.includes(data.category)) {
      throw new BadRequestException('Dashboard name and category are required and must be supported');
    }
    if (data.description !== undefined && (typeof data.description !== 'string' || data.description.length > 5_000)) {
      throw new BadRequestException('Dashboard description must be at most 5,000 characters');
    }
    const layout = data.layout || { columns: 12, row_height: 60, widgets: [] };
    if (!layout || typeof layout !== 'object' || Array.isArray(layout) || layout.columns !== 12 ||
      !Number.isFinite(layout.row_height) || layout.row_height < 20 || layout.row_height > 200 ||
      !Array.isArray(layout.widgets) || layout.widgets.length !== 0) {
      throw new BadRequestException('Create dashboards with an empty 12-column layout, then add widgets through the validated widget endpoint');
    }
    if (data.globalFilters !== undefined && (!Array.isArray(data.globalFilters) || data.globalFilters.length > 50 ||
      Buffer.byteLength(JSON.stringify(data.globalFilters), 'utf8') > 50_000)) {
      throw new BadRequestException('Dashboard global filters must be a list of at most 50 entries');
    }
    if (data.theme !== undefined && (!data.theme || typeof data.theme !== 'object' || Array.isArray(data.theme) ||
      Buffer.byteLength(JSON.stringify(data.theme), 'utf8') > 20_000)) {
      throw new BadRequestException('Dashboard theme must be a bounded object');
    }
    if (data.isPublic !== undefined && typeof data.isPublic !== 'boolean') {
      throw new BadRequestException('Dashboard visibility must be boolean');
    }
    this.validateDashboardSharing(data.sharing);
    const dashboard = this.dashboardRepo.create({
      organization_id: organizationId,
      name: data.name,
      description: data.description,
      category: data.category,
      layout: data.layout,
      global_filters: data.globalFilters || [],
      theme: data.theme,
      is_public: data.isPublic || false,
      sharing: data.sharing,
      owner_id: userId,
      created_by: userId,
      status: 'draft',
    });

    return this.dashboardRepo.save(dashboard);
  }

  async getDashboards(
    organizationId: string,
    filters?: {
      category?: string;
      ownerId?: string;
      isPublic?: boolean;
      status?: string;
    },
    userId?: string,
    userRole?: string,
    teamId?: string,
  ): Promise<Dashboard[]> {
    const query = this.dashboardRepo
      .createQueryBuilder('dash')
      .where('dash.organization_id = :organizationId', { organizationId });

    if (filters?.category) query.andWhere('dash.category = :category', { category: filters.category });
    if (filters?.ownerId) query.andWhere('dash.owner_id = :ownerId', { ownerId: filters.ownerId });
    if (filters?.isPublic !== undefined) query.andWhere('dash.is_public = :isPublic', { isPublic: filters.isPublic });
    if (filters?.status) query.andWhere('dash.status = :status', { status: filters.status });

    const dashboards = await query.orderBy('dash.updated_at', 'DESC').getMany();
    return userId
      ? dashboards.filter((dashboard) => this.canViewDashboard(dashboard, userId, userRole, teamId))
      : dashboards;
  }

  async getDashboard(dashboardId: string, organizationId: string, userId?: string, userRole?: string, teamId?: string): Promise<Dashboard> {
    const dashboard = await this.getDashboardDefinition(dashboardId, organizationId);
    if (userId && !this.canViewDashboard(dashboard, userId, userRole, teamId)) {
      throw new NotFoundException('Dashboard not found');
    }
    const viewedAt = new Date();
    await this.dashboardRepo
      .createQueryBuilder()
      .update(Dashboard)
      .set({ view_count: () => 'view_count + 1', last_viewed_at: viewedAt })
      .where('id = :dashboardId AND organization_id = :organizationId', { dashboardId, organizationId })
      .execute();
    dashboard.view_count = (dashboard.view_count || 0) + 1;
    dashboard.last_viewed_at = viewedAt;

    return dashboard;
  }

  private async getDashboardDefinition(dashboardId: string, organizationId: string): Promise<Dashboard> {
    const dashboard = await this.dashboardRepo.findOne({ where: { id: dashboardId, organization_id: organizationId } });
    if (!dashboard) throw new NotFoundException('Dashboard not found');
    return dashboard;
  }

  async updateDashboard(
    dashboardId: string,
    organizationId: string,
    userId: string,
    data: Partial<Dashboard>,
    userRole?: string,
    teamId?: string,
  ): Promise<Dashboard> {
    const dashboard = await this.getDashboard(dashboardId, organizationId, userId, userRole, teamId);
    this.assertDashboardEditable(dashboard, userId, userRole, teamId);

    if (data.name !== undefined && (typeof data.name !== 'string' || !data.name.trim() || data.name.length > 200)) {
      throw new BadRequestException('Dashboard name is required and must be at most 200 characters');
    }
    if (data.description !== undefined && data.description !== null && (typeof data.description !== 'string' || data.description.length > 5_000)) {
      throw new BadRequestException('Dashboard description must be at most 5,000 characters');
    }
    if (data.category !== undefined && !['executive', 'operational', 'analytical', 'tactical', 'personal', 'shared'].includes(data.category)) {
      throw new BadRequestException('Dashboard category is not supported');
    }
    if (data.status !== undefined && !['draft', 'published', 'archived'].includes(data.status)) {
      throw new BadRequestException('Dashboard status is not supported');
    }
    if (data.is_public !== undefined && typeof data.is_public !== 'boolean') {
      throw new BadRequestException('Dashboard visibility must be boolean');
    }
    if (data.global_filters !== undefined && (!Array.isArray(data.global_filters) || data.global_filters.length > 50 ||
      Buffer.byteLength(JSON.stringify(data.global_filters), 'utf8') > 50_000)) {
      throw new BadRequestException('Dashboard global filters must be a list of at most 50 entries');
    }
    if (data.theme !== undefined && (!data.theme || typeof data.theme !== 'object' || Array.isArray(data.theme) ||
      Buffer.byteLength(JSON.stringify(data.theme), 'utf8') > 20_000)) {
      throw new BadRequestException('Dashboard theme must be a bounded object');
    }

    const editableFields: Array<keyof Dashboard> = [
      'name', 'description', 'category', 'global_filters', 'theme', 'is_public', 'status',
    ];
    Object.assign(dashboard, Object.fromEntries(
      editableFields.filter((key) => data[key] !== undefined).map((key) => [key, data[key]]),
    ));
    dashboard.last_updated_by = userId;

    return this.dashboardRepo.save(dashboard);
  }

  async addWidgetToDashboard(
    dashboardId: string,
    organizationId: string,
    user_id: string,
    widget: DashboardWidgetConfig,
    userRole?: string,
    teamId?: string,
  ): Promise<Dashboard> {
    const dashboard = await this.getDashboard(dashboardId, organizationId, user_id, userRole, teamId);
    this.assertDashboardEditable(dashboard, user_id, userRole, teamId);
    const position = widget?.position;
    const widgetTypes = ['report', 'chart', 'kpi', 'table', 'text', 'image', 'iframe', 'custom'];
    if (!widget || !widgetTypes.includes(widget.type) || typeof widget.title !== 'string' ||
      !widget.title.trim() || widget.title.length > 120 || !widget.config || typeof widget.config !== 'object' || Array.isArray(widget.config) ||
      Buffer.byteLength(JSON.stringify(widget.config), 'utf8') > 64_000) {
      throw new BadRequestException('Widget type, title, and configuration must be valid and bounded');
    }
    if (!position || ![position.x, position.y, position.w, position.h].every(Number.isInteger) ||
      position.x < 0 || position.y < 0 || position.w < 1 || position.w > 12 || position.h < 1 ||
      position.x + position.w > 12 || position.y + position.h > 1000) {
      throw new BadRequestException('Widget position must fit within the 12-column dashboard grid');
    }
    if ((dashboard.layout?.widgets?.length || 0) >= 50) throw new BadRequestException('A dashboard can contain at most 50 widgets');
    const wAny = widget as any;
    const reportId = wAny.report_id ?? wAny.reportId;
    if (reportId) await this.getAccessibleReportDefinition(reportId, organizationId, { userId: user_id, role: userRole, teamId });
    const refreshInterval = Number(wAny.refresh_interval ?? wAny.refreshInterval ?? 60);
    if (!Number.isInteger(refreshInterval) || refreshInterval < 15 || refreshInterval > 3600) {
      throw new BadRequestException('Widget refresh interval must be between 15 seconds and 1 hour');
    }
    const widgetFilters = wAny.filters ?? {};
    if (!widgetFilters || typeof widgetFilters !== 'object' || Array.isArray(widgetFilters) ||
      Buffer.byteLength(JSON.stringify(widgetFilters), 'utf8') > 32_000) {
      throw new BadRequestException('Widget filters must be a bounded object');
    }
    const widgetWithId = {
      id: randomUUID(),
      type: widget.type,
      title: widget.title.trim(),
      config: widget.config,
      position,
      report_id: reportId,
      chart_config: wAny.chart_config ?? wAny.chartConfig,
      kpi_config: wAny.kpi_config ?? wAny.kpiConfig,
      refresh_interval: refreshInterval,
      filters: widgetFilters,
      drill_down_enabled: Boolean(wAny.drill_down_enabled ?? wAny.drillDownEnabled),
    };

    dashboard.layout = dashboard.layout || { columns: 12, row_height: 60, widgets: [] };
    dashboard.layout.widgets = [...(dashboard.layout.widgets || []), widgetWithId];
    return this.dashboardRepo.save(dashboard);
  }

  async removeWidgetFromDashboard(
    dashboardId: string,
    organizationId: string,
    user_id: string,
    widgetId: string,
    userRole?: string,
    teamId?: string,
  ): Promise<Dashboard> {
    const dashboard = await this.getDashboard(dashboardId, organizationId, user_id, userRole, teamId);
    this.assertDashboardEditable(dashboard, user_id, userRole, teamId);
    dashboard.layout.widgets = (dashboard.layout.widgets || []).filter(w => w.id !== widgetId);
    return this.dashboardRepo.save(dashboard);
  }

  async shareDashboard(
    dashboardId: string,
    organizationId: string,
    userId: string,
    sharing: Dashboard['sharing'],
    userRole?: string,
    teamId?: string,
  ): Promise<Dashboard> {
    const dashboard = await this.getDashboard(dashboardId, organizationId, userId, userRole, teamId);

    if (dashboard.owner_id !== userId) {
      throw new BadRequestException('Only owner can modify sharing');
    }

    this.validateDashboardSharing(sharing);
    dashboard.sharing = sharing;
    return this.dashboardRepo.save(dashboard);
  }

  async favoriteDashboard(
    dashboardId: string,
    organizationId: string,
    user_id: string,
    userRole?: string,
    teamId?: string,
  ): Promise<Dashboard> {
    const dashboard = await this.getDashboardDefinition(dashboardId, organizationId);
    if (!this.canViewDashboard(dashboard, user_id, userRole, teamId)) throw new NotFoundException('Dashboard not found');
    const existing = await this.subscriptionRepo.findOne({
      where: { organization_id: organizationId, user_id, dashboard_id: dashboardId, subscription_type: 'favorite' },
    });
    if (!existing) {
      await this.subscriptionRepo.save(this.subscriptionRepo.create({
        organization_id: organizationId,
        user_id,
        dashboard_id: dashboardId,
        report_id: null,
        subscription_type: 'favorite',
        preferences: { frequency: 'real_time', format: 'link', parameters: {}, alert_conditions: [] },
        is_active: true,
      }));
      await this.dashboardRepo.increment({ id: dashboardId, organization_id: organizationId }, 'favorite_count', 1);
    }
    return this.getDashboardDefinition(dashboardId, organizationId);
  }

  private assertDashboardEditable(dashboard: Dashboard, userId: string, userRole?: string, teamId?: string): void {
    if (!this.canEditDashboard(dashboard, userId, userRole, teamId)) {
      throw new ForbiddenException('You do not have permission to edit this dashboard');
    }
  }

  private canEditDashboard(dashboard: Dashboard, userId: string, userRole?: string, teamId?: string): boolean {
    return Boolean(
      ['owner', 'super_admin', 'org_admin', 'workspace_owner'].includes(String(userRole || '')) ||
      dashboard.owner_id === userId ||
      dashboard.sharing?.users?.some((entry) => entry.user_id === userId && ['edit', 'admin'].includes(entry.permission)) ||
      dashboard.sharing?.teams?.some((entry) => teamId && entry.team_id === teamId && ['edit', 'admin'].includes(entry.permission)) ||
      dashboard.sharing?.roles?.some((entry) => entry.role === userRole && ['edit', 'admin'].includes(entry.permission)),
    );
  }

  private canViewDashboard(dashboard: Dashboard, userId: string, userRole?: string, teamId?: string): boolean {
    if (['owner', 'super_admin', 'org_admin', 'workspace_owner'].includes(String(userRole || ''))) return true;
    return Boolean(
      dashboard.is_public || dashboard.owner_id === userId ||
      dashboard.sharing?.users?.some((entry) => entry.user_id === userId && ['view', 'edit', 'admin'].includes(entry.permission)) ||
      dashboard.sharing?.teams?.some((entry) => teamId && entry.team_id === teamId && ['view', 'edit', 'admin'].includes(entry.permission)) ||
      dashboard.sharing?.roles?.some((entry) => entry.role === userRole && ['view', 'edit', 'admin'].includes(entry.permission)),
    );
  }

  private validateDashboardSharing(sharing?: Dashboard['sharing']): void {
    if (sharing === undefined || sharing === null) return;
    if (typeof sharing !== 'object' || Array.isArray(sharing)) throw new BadRequestException('Dashboard sharing must be an object');
    for (const key of ['users', 'teams', 'roles'] as const) {
      const entries = (sharing[key] || []) as Array<Record<string, any>>;
      if (!Array.isArray(entries) || entries.length > 100) throw new BadRequestException(`Dashboard ${key} sharing is limited to 100 entries`);
      for (const entry of entries) {
        const target = key === 'users' ? entry?.user_id : key === 'teams' ? entry?.team_id : entry?.role;
        if (typeof target !== 'string' || !target.trim() || target.length > 100 || !['view', 'edit', 'admin'].includes(entry.permission)) {
          throw new BadRequestException(`Dashboard ${key} sharing entries are invalid`);
        }
      }
    }
    if (sharing.public_link_enabled !== undefined && typeof sharing.public_link_enabled !== 'boolean') {
      throw new BadRequestException('Dashboard public link setting must be boolean');
    }
    if (sharing.embed_allowed !== undefined && typeof sharing.embed_allowed !== 'boolean') {
      throw new BadRequestException('Dashboard embed setting must be boolean');
    }
    if (Buffer.byteLength(JSON.stringify(sharing), 'utf8') > 50_000) throw new BadRequestException('Dashboard sharing settings exceed 50 KB');
  }

  // ==================== KPI DEFINITIONS ====================

  async createKPI(
    organizationId: string,
    userId: string,
    data: Partial<KPIDefinition>,
  ): Promise<KPIDefinition> {
    if (typeof data.code !== 'string' || !/^[A-Za-z0-9][A-Za-z0-9_-]{0,49}$/.test(data.code) ||
      typeof data.name !== 'string' || !data.name.trim() || data.name.length > 200) {
      throw new BadRequestException('KPI code and name are required and must fit their size limits');
    }
    if (data.description !== undefined && (typeof data.description !== 'string' || data.description.length > 5_000)) {
      throw new BadRequestException('KPI description must be at most 5,000 characters');
    }
    if (!['financial', 'procurement', 'inventory', 'supplier', 'operations', 'quality', 'risk', 'compliance', 'esg', 'hr', 'custom'].includes(data.category) ||
      !['leading', 'lagging', 'input', 'output', 'process', 'outcome'].includes(data.kpi_type)) {
      throw new BadRequestException('KPI category or type is not supported');
    }
    if (data.formula?.type !== 'expression' || typeof data.formula.expression !== 'string') {
      throw new BadRequestException('Create KPIs with a safe arithmetic expression; SQL and arbitrary function formulas are disabled');
    }
    this.validateKPIFormulaDefinition(data.formula);
    const targets = data.targets;
    if (!targets || !Number.isFinite(Number(targets.target_value)) ||
      !['higher_is_better', 'lower_is_better', 'target_range'].includes(targets.target_direction)) {
      throw new BadRequestException('KPI targets must include a finite target and supported target direction');
    }
    if (targets.target_direction === 'target_range' &&
      (!Number.isFinite(Number(targets.target_min)) || !Number.isFinite(Number(targets.target_max)) || Number(targets.target_min) > Number(targets.target_max))) {
      throw new BadRequestException('Range KPIs require valid target_min and target_max values');
    }
    const kpi = this.kpiDefRepo.create({
      code: data.code,
      name: data.name,
      description: data.description,
      category: data.category,
      kpi_type: data.kpi_type,
      formula: data.formula,
      targets: data.targets,
      visualization: data.visualization,
      calculation: data.calculation,
      alerts: data.alerts,
      organization_id: organizationId,
      owner_id: userId,
      is_active: true,
    });

    return this.kpiDefRepo.save(kpi);
  }

  async getKPIs(
    organizationId: string,
    filters?: {
      category?: string;
      isActive?: boolean;
    },
  ): Promise<KPIDefinition[]> {
    const query = this.kpiDefRepo
      .createQueryBuilder('kpi')
      .where('kpi.organization_id = :organizationId', { organizationId });

    if (filters?.category) query.andWhere('kpi.category = :category', { category: filters.category });
    if (filters?.isActive !== undefined) query.andWhere('kpi.is_active = :isActive', { isActive: filters.isActive });

    return query.orderBy('kpi.name', 'ASC').getMany();
  }

  async getKPI(kpiId: string, organizationId: string): Promise<KPIDefinition> {
    const kpi = await this.kpiDefRepo.findOne({
      where: { id: kpiId, organization_id: organizationId },
    });
    if (!kpi) throw new NotFoundException('KPI not found');
    return kpi;
  }

  async calculateKPIValue(
    organizationId: string,
    kpiId: string,
    period: string,
    periodStart: Date,
    periodEnd: Date,
  ): Promise<KPIValue> {
    const kpi = await this.getKPI(kpiId, organizationId);

    const normalizedStart = new Date(periodStart);
    const normalizedEnd = new Date(periodEnd);
    if (!Number.isFinite(normalizedStart.getTime()) || !Number.isFinite(normalizedEnd.getTime()) || normalizedEnd < normalizedStart) {
      throw new BadRequestException('KPI period boundaries are invalid');
    }
    if (typeof period !== 'string' || !period || period.length > 20) {
      throw new BadRequestException('KPI period must be a non-empty value of at most 20 characters');
    }

    // Execute KPI formula
    const value = await this.executeKPIFormula(kpi, normalizedStart, normalizedEnd, organizationId);
    const targetValue = Number(kpi.targets?.target_value);
    if (!Number.isFinite(targetValue) || !['higher_is_better', 'lower_is_better', 'target_range'].includes(kpi.targets?.target_direction)) {
      throw new BadRequestException('KPI target definition is invalid');
    }
    const variancePct = Number.isFinite(targetValue) && targetValue !== 0 ? ((value - targetValue) / Math.abs(targetValue)) * 100 : null;

    let status: KPIValue['status'] = 'on_track';
    if (kpi.targets?.target_direction === 'target_range') {
      const minimum = Number(kpi.targets.target_min);
      const maximum = Number(kpi.targets.target_max);
      if (!Number.isFinite(minimum) || !Number.isFinite(maximum) || minimum > maximum) {
        throw new BadRequestException('Range KPIs require valid target_min and target_max values');
      }
      if (value < minimum || value > maximum) status = 'off_track';
    } else if (kpi.targets?.target_direction === 'higher_is_better') {
      const critical = kpi.targets.critical_threshold ?? targetValue * 0.8;
      const warning = kpi.targets.warning_threshold ?? targetValue * 0.9;
      if (value < critical) status = 'off_track';
      else if (value < warning) status = 'at_risk';
      else if (value > targetValue) status = 'exceeding';
    } else if (kpi.targets?.target_direction === 'lower_is_better') {
      const critical = kpi.targets.critical_threshold ?? targetValue * 1.2;
      const warning = kpi.targets.warning_threshold ?? targetValue * 1.1;
      if (value > critical) status = 'off_track';
      else if (value > warning) status = 'at_risk';
      else if (value < targetValue) status = 'exceeding';
    }

    const kpiValue = this.kpiValueRepo.create({
      organization_id: organizationId,
      kpi_id: kpiId,
      period,
      period_start: normalizedStart,
      period_end: normalizedEnd,
      value,
      target_value: targetValue,
      variance_pct: variancePct,
      status,
      dimension_values: {},
      metadata: {
        calculation_method: kpi.formula.type,
        data_quality_score: 0,
        sample_size: 0,
        confidence_interval: null,
        anomalies: [],
      },
    });

    await this.kpiValueRepo.upsert(kpiValue, ['organization_id', 'kpi_id', 'period']);
    return this.kpiValueRepo.findOne({ where: { organization_id: organizationId, kpi_id: kpiId, period } });
  }

  async getKPIValues(
    organizationId: string,
    kpiId: string,
    limit = 12,
  ): Promise<KPIValue[]> {
    return this.kpiValueRepo.find({
      where: { organization_id: organizationId, kpi_id: kpiId },
      order: { period: 'DESC' },
      take: Number.isFinite(Number(limit)) ? Math.max(1, Math.min(Math.floor(Number(limit)), 365)) : 12,
    });
  }

  async getKPITrends(
    organizationId: string,
    category?: string,
  ): Promise<any[]> {
    const kpis = await this.getKPIs(organizationId, { category, isActive: true });

    const trends = [];
    for (const kpi of kpis) {
      const values = await this.getKPIValues(organizationId, kpi.id, 12);
      if (values.length > 0) {
        trends.push({
          kpi_id: kpi.id,
          kpi_name: kpi.name,
          kpi_code: kpi.code,
          category: kpi.category,
          current_value: values[0].value,
          target_value: values[0].target_value,
          variance_pct: values[0].variance_pct,
          status: values[0].status,
          trend: this.calculateTrend(values.map(v => v.value)),
          history: values.reverse().map(v => ({
            period: v.period,
            value: v.value,
            target: v.target_value,
          })),
        });
      }
    }

    return trends;
  }

  // ==================== SCHEDULED REPORTS ====================

  async createScheduledReport(
    organizationId: string,
    userId: string,
    data: {
      report_id: string;
      name: string;
      parameters: Record<string, any>;
      frequency: Exclude<ScheduledReport['frequency'], 'custom'>;
      cronExpression?: string;
      timezone?: string;
      delivery: ScheduledReport['delivery'];
    },
    access?: ReportAccessContext,
  ): Promise<ScheduledReport> {
    const report = access
      ? await this.getAccessibleReportDefinition(data.report_id, organizationId, access)
      : await this.getReportDefinition(data.report_id, organizationId);
    if (!report.permissions?.schedule_allowed) throw new ForbiddenException('Scheduling is not enabled for this report');
    if (typeof data.name !== 'string' || !data.name.trim() || data.name.length > 200) {
      throw new BadRequestException('Scheduled report name is required and must be at most 200 characters');
    }
    const resolvedParameters = this.resolveReportParameters(report, data.parameters || {});
    if (!['daily', 'weekly', 'monthly', 'quarterly'].includes(data.frequency)) {
      throw new BadRequestException('Schedule frequency must be daily, weekly, monthly, or quarterly');
    }
    if (data.cronExpression || data.timezone && data.timezone !== 'UTC') {
      throw new BadRequestException('Custom cron expressions and timezones are not supported; schedules run in UTC');
    }
    const methods = data.delivery?.methods;
    const formats = data.delivery?.formats;
    if (!data.delivery || typeof data.delivery !== 'object' || Array.isArray(data.delivery) ||
      Buffer.byteLength(JSON.stringify(data.delivery), 'utf8') > 10_000 ||
      !Array.isArray(methods) || methods.length !== 1 || methods[0] !== 'portal' ||
      !Array.isArray(formats) || formats.length !== 1 || formats[0] !== 'json') {
      throw new BadRequestException('Scheduled delivery supports JSON reports in the workspace portal');
    }
    const nextRun = this.calculateNextRun(data.frequency, data.cronExpression, data.timezone);

    const scheduled = this.scheduledReportRepo.create({
      ...data,
      parameters: resolvedParameters,
      organization_id: organizationId,
      timezone: data.timezone || 'UTC',
      next_run: nextRun,
      created_by: userId,
      is_active: true,
    });

    return this.scheduledReportRepo.save(scheduled);
  }

  async getScheduledReports(organizationId: string, access?: ReportAccessContext): Promise<ScheduledReport[]> {
    const schedules = await this.scheduledReportRepo.find({
      where: { organization_id: organizationId },
      order: { next_run: 'ASC' },
    });
    return access && !this.isPrivilegedReportingRole(access.role)
      ? schedules.filter((schedule) => schedule.created_by === access.userId)
      : schedules;
  }

  async runScheduledReport(scheduleId: string, organizationId: string, access?: ReportAccessContext): Promise<ReportExecution> {
    const schedule = await this.scheduledReportRepo.findOne({
      where: { id: scheduleId, organization_id: organizationId },
    });
    if (!schedule) throw new NotFoundException('Scheduled report not found');
    if (access && !this.isPrivilegedReportingRole(access.role) && schedule.created_by !== access.userId) {
      throw new NotFoundException('Scheduled report not found');
    }
    const claimedAt = new Date();
    const claim = await this.scheduledReportRepo.createQueryBuilder()
      .update(ScheduledReport)
      .set({ locked_until: new Date(claimedAt.getTime() + 30 * 60 * 1000) })
      .where('id = :scheduleId AND organization_id = :organizationId AND is_active = :active', {
        scheduleId, organizationId, active: true,
      })
      .andWhere('(locked_until IS NULL OR locked_until < :claimedAt)', { claimedAt })
      .execute();
    if (!claim.affected) throw new ConflictException('Scheduled report is already running');

    try {
      const execution = await this.executeReport(organizationId, schedule.created_by, {
        report_id: schedule.report_id,
        parameters: schedule.parameters,
        triggered_by: 'scheduled',
      }, access);
      schedule.last_run = claimedAt;
      schedule.run_count = (schedule.run_count || 0) + 1;
      schedule.next_run = this.calculateNextRun(schedule.frequency, schedule.cron_expression, schedule.timezone);
      schedule.locked_until = null;
      await this.scheduledReportRepo.save(schedule);
      return execution;
    } catch (error) {
      schedule.failure_count = (schedule.failure_count || 0) + 1;
      schedule.last_failure = new Date();
      schedule.last_error = error instanceof Error ? error.message.slice(0, 2_000) : 'Scheduled report failed';
      schedule.locked_until = null;
      await this.scheduledReportRepo.save(schedule);
      throw error;
    }
  }

  // ==================== REPORT SUBSCRIPTIONS ====================

  async subscribeToReport(
    organizationId: string,
    userId: string,
    data: {
      reportId?: string;
      dashboardId?: string;
      subscriptionType: ReportSubscription['subscription_type'];
      preferences: ReportSubscription['preferences'];
    },
    access?: ReportAccessContext,
  ): Promise<ReportSubscription> {
    if (Boolean(data.reportId) === Boolean(data.dashboardId)) {
      throw new BadRequestException('A subscription must reference exactly one report or dashboard');
    }
    if (data.reportId) {
      if (access) await this.getAccessibleReportDefinition(data.reportId, organizationId, access);
      else await this.getReportDefinition(data.reportId, organizationId);
    }
    if (data.dashboardId) {
      const dashboard = await this.getDashboardDefinition(data.dashboardId, organizationId);
      if (access && !this.canViewDashboard(dashboard, access.userId, access.role, access.teamId)) {
        throw new NotFoundException('Dashboard not found');
      }
    }
    if (!['favorite', 'scheduled', 'alert', 'digest'].includes(data.subscriptionType)) {
      throw new BadRequestException('Unsupported report subscription type');
    }
    if (!data.preferences || typeof data.preferences !== 'object' || Array.isArray(data.preferences) ||
      Buffer.byteLength(JSON.stringify(data.preferences), 'utf8') > 50_000) {
      throw new BadRequestException('Subscription preferences must be a bounded object');
    }
    const targetWhere = data.reportId ? { report_id: data.reportId } : { dashboard_id: data.dashboardId };
    const existing = await this.subscriptionRepo.findOne({
      where: { organization_id: organizationId, user_id: userId, subscription_type: data.subscriptionType, ...targetWhere },
    });
    if (existing) {
      existing.preferences = data.preferences;
      existing.is_active = true;
      return this.subscriptionRepo.save(existing);
    }
    const subscription = this.subscriptionRepo.create({
      organization_id: organizationId,
      user_id: userId,
      report_id: data.reportId || null,
      dashboard_id: data.dashboardId || null,
      subscription_type: data.subscriptionType,
      preferences: data.preferences,
      is_active: true,
    });

    return this.subscriptionRepo.save(subscription);
  }

  async getUserSubscriptions(organizationId: string, userId: string, access?: ReportAccessContext): Promise<ReportSubscription[]> {
    const subscriptions = await this.subscriptionRepo.find({
      where: { organization_id: organizationId, user_id: userId, is_active: true },
      relations: ['report', 'dashboard'],
    });
    if (!access) return subscriptions;
    return subscriptions.filter((subscription) => {
      if (subscription.report) return this.canViewReport(subscription.report, access);
      return Boolean(subscription.dashboard && this.canViewDashboard(subscription.dashboard, access.userId, access.role, access.teamId));
    });
  }

  async unsubscribe(organizationId: string, userId: string, subscriptionId: string): Promise<void> {
    const subscription = await this.subscriptionRepo.findOne({
      where: { id: subscriptionId, organization_id: organizationId, user_id: userId },
    });
    if (!subscription) throw new NotFoundException('Subscription not found');
    if (subscription.dashboard_id && subscription.subscription_type === 'favorite') {
      await this.dashboardRepo.createQueryBuilder()
        .update(Dashboard)
        .set({ favorite_count: () => 'CASE WHEN favorite_count > 0 THEN favorite_count - 1 ELSE 0 END' })
        .where('id = :dashboardId AND organization_id = :organizationId', {
          dashboardId: subscription.dashboard_id, organizationId,
        })
        .execute();
    }
    await this.subscriptionRepo.remove(subscription);
  }

  // ==================== HELPER METHODS ====================

  private validateReportDefinition(report: Partial<ReportDefinition>): void {
    if (typeof report.code !== 'string' || !/^[A-Za-z0-9][A-Za-z0-9_-]{0,49}$/.test(report.code)) {
      throw new BadRequestException('Report code must be 1–50 letters, numbers, underscores, or hyphens');
    }
    if (typeof report.name !== 'string' || !report.name.trim() || report.name.length > 200) {
      throw new BadRequestException('Report name is required and must be at most 200 characters');
    }
    const allowedCategories = ['financial', 'procurement', 'inventory', 'supplier', 'operations', 'quality', 'risk', 'compliance', 'esg', 'executive', 'custom'];
    const allowedTypes = ['tabular', 'pivot', 'chart', 'dashboard', 'kpi', 'scorecard', 'trend', 'comparison', 'drill_down', 'custom'];
    if (!allowedCategories.includes(report.category) || !allowedTypes.includes(report.report_type)) {
      throw new BadRequestException('Report category or type is not supported');
    }
    if (report.description !== undefined && (typeof report.description !== 'string' || report.description.length > 5_000)) {
      throw new BadRequestException('Report description must be at most 5,000 characters');
    }
    const dataSource = report.data_source;
    if (!dataSource || typeof dataSource !== 'object' || Array.isArray(dataSource)) throw new BadRequestException('Report data source is required');
    const joins = dataSource.joins ?? [];
    const filters = dataSource.filters ?? [];
    const groupBy = dataSource.group_by ?? [];
    const orderBy = dataSource.order_by ?? [];
    if (!Array.isArray(joins) || joins.length > 10 || !Array.isArray(filters) ||
      !Array.isArray(groupBy) || groupBy.length > 50 || !Array.isArray(orderBy) || orderBy.length > 50) {
      throw new BadRequestException('Report joins, filters, grouping, and sorting must use bounded lists');
    }
    if (dataSource.limit !== undefined && (!Number.isInteger(dataSource.limit) || dataSource.limit < 1 || dataSource.limit > MAX_REPORT_ROWS)) {
      throw new BadRequestException(`Report row limit must be an integer from 1 to ${MAX_REPORT_ROWS}`);
    }
    const source = this.getReportableMetadata(dataSource.primary_entity);
    const aliases = new Map<string, { alias: string; metadata: any }>([['t', { alias: 't', metadata: source }]]);
    const joinedRelations = new Set<string>();
    for (const [index, join] of joins.entries()) {
      if (!join || typeof join.entity !== 'string') throw new BadRequestException('Report joins must name a mapped relationship');
      if (join.join_type !== 'left' && join.join_type !== 'inner') {
        throw new BadRequestException('Only inner and left relationship joins are supported');
      }
      if (join.on?.trim()) throw new BadRequestException('Raw join conditions are not supported; select a mapped entity relationship');
      const relation = source.findRelationWithPropertyPath(join.entity);
      if (!relation || relation.isManyToMany || joinedRelations.has(join.entity) || !this.isReportableMetadata(relation.inverseEntityMetadata)) {
        throw new BadRequestException(`Join "${join.entity}" is not an available organization-scoped relationship`);
      }
      joinedRelations.add(join.entity);
      aliases.set(relation.propertyPath, { alias: `r${index}`, metadata: relation.inverseEntityMetadata });
    }

    if (!Array.isArray(report.columns) || report.columns.length === 0 || report.columns.length > 50) {
      throw new BadRequestException('Select between 1 and 50 report columns');
    }
    for (const column of report.columns) {
      if (!column || typeof column !== 'object') throw new BadRequestException('Report columns must be valid column definitions');
      this.resolveReportField(column.field, aliases);
      if (typeof column.label !== 'string' || column.label.length > 120) {
        throw new BadRequestException('Report column labels must be at most 120 characters');
      }
      if (column.aggregation && !['sum', 'avg', 'min', 'max', 'count', 'count_distinct'].includes(column.aggregation)) {
        throw new BadRequestException(`Unsupported report aggregation "${column.aggregation}"`);
      }
    }
    const reportParameters = report.parameters ?? [];
    if (!Array.isArray(reportParameters) || reportParameters.length > 50) {
      throw new BadRequestException('Reports may define at most 50 parameters');
    }
    const parameterNames = new Set<string>();
    for (const parameter of reportParameters) {
      if (!parameter || typeof parameter.name !== 'string' || !/^[A-Za-z_][A-Za-z0-9_]{0,49}$/.test(parameter.name) || parameterNames.has(parameter.name) ||
        typeof parameter.label !== 'string' || parameter.label.length > 120 ||
        typeof parameter.required !== 'boolean' ||
        !['string', 'number', 'date', 'datetime', 'boolean', 'select', 'multi_select'].includes(parameter.data_type) ||
        parameter.options !== undefined && (!Array.isArray(parameter.options) || parameter.options.length > 100)) {
        throw new BadRequestException('Report parameter definitions are invalid or duplicated');
      }
      parameterNames.add(parameter.name);
    }
    for (const field of groupBy) this.resolveReportField(field, aliases);
    for (const order of orderBy) {
      if (!order || typeof order !== 'object') throw new BadRequestException('Report sort entries must be valid objects');
      this.resolveReportField(order.field, aliases);
      if (order.direction !== 'asc' && order.direction !== 'desc') {
        throw new BadRequestException('Report sort direction must be asc or desc');
      }
    }
    if (filters.length > MAX_REPORT_FILTERS) {
      throw new BadRequestException(`A report can contain at most ${MAX_REPORT_FILTERS} filters`);
    }
    const allowedOperators = ['equals', 'not_equals', 'greater_than', 'less_than', 'between', 'in', 'not_in', 'like', 'is_null', 'is_not_null'];
    for (const filter of filters) {
      if (!filter || typeof filter !== 'object' || !allowedOperators.includes(filter.operator)) {
        throw new BadRequestException('Report filters must use a supported operator');
      }
      this.resolveReportField(filter.field, aliases);
      if (filter.is_parameter !== undefined && typeof filter.is_parameter !== 'boolean') {
        throw new BadRequestException('Filter parameter flags must be boolean');
      }
      if (filter.is_parameter) {
        if (typeof filter.parameter_name !== 'string' || !/^[A-Za-z_][A-Za-z0-9_]{0,49}$/.test(filter.parameter_name)) {
          throw new BadRequestException('Parameterized filters must name a valid parameter');
        }
        if (!parameterNames.has(filter.parameter_name)) throw new BadRequestException(`Filter parameter "${filter.parameter_name}" is not defined by the report`);
      } else if (!['is_null', 'is_not_null'].includes(filter.operator) &&
        filter.value !== null && !['string', 'number', 'boolean'].includes(typeof filter.value) && !Array.isArray(filter.value)) {
        throw new BadRequestException('Report filter values must be scalar values or bounded lists');
      }
      if (Array.isArray(filter.value) && filter.value.length > 500) {
        throw new BadRequestException('Report filter lists may contain at most 500 values');
      }
    }
    if (report.visualizations !== undefined && (!Array.isArray(report.visualizations) || report.visualizations.length > 20)) {
      throw new BadRequestException('Reports may define at most 20 visualizations');
    }
    if (report.permissions !== undefined) {
      const permissions = report.permissions as any;
      if (!permissions || typeof permissions !== 'object' || Array.isArray(permissions) ||
        !['is_public', 'export_allowed', 'schedule_allowed', 'modify_allowed'].every((key) => permissions[key] === undefined || typeof permissions[key] === 'boolean') ||
        ['roles', 'users', 'teams'].some((key) => permissions[key] !== undefined && (!Array.isArray(permissions[key]) || permissions[key].length > 100 || permissions[key].some((item: unknown) => typeof item !== 'string' || item.length > 100)))) {
        throw new BadRequestException('Report permissions must be a bounded access-control object');
      }
    }
  }

  private isPrivilegedReportingRole(role?: string): boolean {
    return ['owner', 'super_admin', 'org_admin', 'workspace_owner'].includes(String(role || ''));
  }

  private canViewReport(report: ReportDefinition, access: ReportAccessContext): boolean {
    const permissions = report.permissions || ({} as ReportDefinition['permissions']);
    return Boolean(
      this.isPrivilegedReportingRole(access.role) || report.created_by === access.userId || permissions.is_public ||
      permissions.roles?.includes(access.role || '') || permissions.users?.includes(access.userId) ||
      (access.teamId && permissions.teams?.includes(access.teamId)),
    );
  }

  private assertCanModifyReport(report: ReportDefinition, access?: ReportAccessContext): void {
    if (!access || this.isPrivilegedReportingRole(access.role) || report.created_by === access.userId) return;
    if (report.permissions?.modify_allowed && this.canViewReport(report, access)) return;
    throw new ForbiddenException('You do not have permission to modify this report');
  }

  private validateReportParameters(parameters: Record<string, any>): void {
    if (!parameters || typeof parameters !== 'object' || Array.isArray(parameters) || Object.keys(parameters).length > 50) {
      throw new BadRequestException('Report parameters must be an object with at most 50 fields');
    }
    for (const [key, value] of Object.entries(parameters)) {
      if (!/^[A-Za-z_][A-Za-z0-9_]{0,49}$/.test(key)) throw new BadRequestException('Report parameter names must be identifiers');
      if (Array.isArray(value)) {
        if (value.length > 500 || value.some((item) => !this.isReportScalar(item))) {
          throw new BadRequestException(`Report parameter "${key}" must be a scalar or a bounded scalar list`);
        }
      } else if (!this.isReportScalar(value)) {
        throw new BadRequestException(`Report parameter "${key}" must be a scalar or a bounded scalar list`);
      }
      if (typeof value === 'string' && value.length > 10_000) throw new BadRequestException(`Report parameter "${key}" is too large`);
    }
    if (Buffer.byteLength(JSON.stringify(parameters), 'utf8') > 100_000) {
      throw new BadRequestException('Report parameters exceed 100 KB');
    }
  }

  private resolveReportParameters(report: ReportDefinition, input: Record<string, any>): Record<string, any> {
    this.validateReportParameters(input);
    const definitions = report.parameters || [];
    const byName = new Map(definitions.map((parameter) => [parameter.name, parameter]));
    for (const key of Object.keys(input)) {
      if (!byName.has(key)) throw new BadRequestException(`Report parameter "${key}" is not defined`);
    }

    const resolved: Record<string, any> = {};
    for (const definition of definitions) {
      let value = input[definition.name];
      if (value === undefined) value = definition.default_value;
      if (value === undefined || value === null) {
        if (definition.required) throw new BadRequestException(`Report parameter "${definition.name}" is required`);
        continue;
      }

      const validScalar = this.isReportScalar(value);
      const valid = (() => {
        switch (definition.data_type) {
          case 'string': return typeof value === 'string';
          case 'number': return typeof value === 'number' && Number.isFinite(value);
          case 'boolean': return typeof value === 'boolean';
          case 'date':
          case 'datetime': return typeof value === 'string' && value.length <= 100 && Number.isFinite(Date.parse(value));
          case 'select':
            return validScalar && (!definition.options?.length || definition.options.some((option) => Object.is(option.value, value)));
          case 'multi_select':
            return Array.isArray(value) && value.length <= 500 &&
              value.every((item) => this.isReportScalar(item)) &&
              (!definition.options?.length || value.every((item) => definition.options.some((option) => Object.is(option.value, item))));
          default: return false;
        }
      })();
      if (!valid) throw new BadRequestException(`Report parameter "${definition.name}" does not match its declared type`);
      resolved[definition.name] = value;
    }
    this.validateReportParameters(resolved);
    return resolved;
  }

  private isReportScalar(value: unknown): boolean {
    return value === null || typeof value === 'string' || typeof value === 'boolean' ||
      (typeof value === 'number' && Number.isFinite(value));
  }

  private validateResolvedFilterValue(operator: string, value: unknown): void {
    if (operator === 'is_null' || operator === 'is_not_null') return;
    if (operator === 'between') {
      if (!Array.isArray(value) || value.length !== 2 || value.some((item) => !this.isReportScalar(item))) {
        throw new BadRequestException('between filters require exactly two scalar values');
      }
      return;
    }
    if (operator === 'in' || operator === 'not_in') {
      if (!Array.isArray(value) || value.length < 1 || value.length > 500 || value.some((item) => !this.isReportScalar(item))) {
        throw new BadRequestException(`${operator} filters require between 1 and 500 scalar values`);
      }
      return;
    }
    if (operator === 'like') {
      if (typeof value !== 'string' || value.length > 160) throw new BadRequestException('like filters require a string of at most 160 characters');
      return;
    }
    if (!this.isReportScalar(value)) throw new BadRequestException('Report filters require scalar values');
  }

  private async buildAndExecuteQuery(
    reportDef: ReportDefinition,
    parameters: Record<string, any>,
    organizationId: string,
  ): Promise<{ data: any[]; columns: string[]; rowCount: number }> {
    const definition = reportDef.data_source;
    const primary = this.getReportableMetadata(definition?.primary_entity);
    const query = this.dataSource.createQueryBuilder().from(primary.target, 't');
    query.andWhere('t.organization_id = :reportOrganizationId', { reportOrganizationId: organizationId });
    const aliases = new Map<string, { alias: string; metadata: any }>([
      ['t', { alias: 't', metadata: primary }],
    ]);

    for (const [index, join] of (definition.joins || []).entries()) {
      if (join.join_type !== 'inner' && join.join_type !== 'left') {
        throw new BadRequestException('Only inner and left relationship joins are supported');
      }
      if (join.on?.trim()) throw new BadRequestException('Raw join conditions are not supported; use a mapped entity relationship');
      const relation = primary.findRelationWithPropertyPath(join.entity);
      if (!relation || relation.isManyToMany) {
        throw new BadRequestException(`Join "${join.entity}" is not a supported relation on ${primary.name}`);
      }
      const metadata = relation.inverseEntityMetadata;
      if (!this.isReportableMetadata(metadata)) {
        throw new BadRequestException(`Join target "${metadata.name}" is not an organization-scoped report source`);
      }
      const alias = `r${index}`;
      const tenantCondition = `${alias}.organization_id = :reportOrganizationId`;
      const tenantParameters = { reportOrganizationId: organizationId };
      if (join.join_type === 'inner') query.innerJoin(`t.${relation.propertyPath}`, alias, tenantCondition, tenantParameters);
      else query.leftJoin(`t.${relation.propertyPath}`, alias, tenantCondition, tenantParameters);
      aliases.set(relation.propertyPath, { alias, metadata });
    }

    const filters = definition.filters || [];
    if (!Array.isArray(filters) || filters.length > MAX_REPORT_FILTERS) {
      throw new BadRequestException(`A report can contain at most ${MAX_REPORT_FILTERS} filters`);
    }
    for (const [index, filter] of filters.entries()) {
      const value = filter.is_parameter ? parameters?.[filter.parameter_name] : filter.value;
      if (value === undefined && !['is_null', 'is_not_null'].includes(filter.operator)) continue;
      const field = this.resolveReportField(filter.field, aliases);
      this.validateResolvedFilterValue(filter.operator, value);
      this.applyFilter(query, field, filter.operator, value, index);
    }

    const visibleColumns = (reportDef.columns || []).filter((column) => column.visible);
    if (visibleColumns.length === 0 || visibleColumns.length > 50) {
      throw new BadRequestException('A report must select between 1 and 50 visible columns');
    }
    const groupFields = (definition.group_by || []).map((field) => this.resolveReportField(field, aliases));
    const hasAggregates = visibleColumns.some((column) => column.aggregation);
    if (hasAggregates && visibleColumns.some((column) => !column.aggregation && !groupFields.includes(this.resolveReportField(column.field, aliases)))) {
      throw new BadRequestException('Every non-aggregated selected column must appear in group_by');
    }

    query.select([]);
    const selections = visibleColumns.map((column, index) => {
      const field = this.resolveReportField(column.field, aliases);
      const alias = `report_column_${index}`;
      const aggregate = column.aggregation;
      if (!aggregate) query.addSelect(field, alias);
      else if (aggregate === 'count_distinct') query.addSelect(`COUNT(DISTINCT ${field})`, alias);
      else if (['sum', 'avg', 'min', 'max', 'count'].includes(aggregate)) {
        query.addSelect(`${aggregate.toUpperCase()}(${field})`, alias);
      } else throw new BadRequestException(`Unsupported aggregation "${aggregate}"`);
      return { field: column.field, alias };
    });

    for (const field of groupFields) query.addGroupBy(field);
    for (const order of definition.order_by || []) {
      if (order.direction !== 'asc' && order.direction !== 'desc') {
        throw new BadRequestException('Report sort direction must be asc or desc');
      }
      query.addOrderBy(this.resolveReportField(order.field, aliases), order.direction.toUpperCase() as 'ASC' | 'DESC');
    }
    const requestedLimit = Number(definition.limit);
    const limit = Number.isFinite(requestedLimit) && requestedLimit > 0
      ? Math.min(Math.floor(requestedLimit), MAX_REPORT_ROWS)
      : MAX_REPORT_ROWS;
    query.limit(limit);

    const rawRows = await query.getRawMany();
    const data = rawRows.map((row) => Object.fromEntries(selections.map(({ field, alias }) => [field, row[alias]])));
    if (Buffer.byteLength(JSON.stringify(data), 'utf8') > 10 * 1024 * 1024) {
      throw new BadRequestException('Report result exceeds the 10 MB response limit; narrow the report filters');
    }
    return { data, columns: selections.map(({ field }) => field), rowCount: data.length };
  }

  private getReportableMetadata(entity: string): any {
    if (typeof entity !== 'string' || !entity) throw new BadRequestException('A report data source is required');
    const metadata = this.dataSource.entityMetadatas.find((item) => item.name === entity || item.tableName === entity);
    if (!metadata || !this.isReportableMetadata(metadata)) {
      throw new BadRequestException(`"${entity}" is not an available organization-scoped report source`);
    }
    return metadata;
  }

  private isReportableMetadata(metadata: any): boolean {
    return Boolean(
      metadata?.columns.some((column) => column.propertyName === 'organization_id') &&
      !FORBIDDEN_REPORT_SOURCE.test(`${metadata.name} ${metadata.tableName}`),
    );
  }

  private isReportableColumn(column: any): boolean {
    return column.propertyName !== 'organization_id' && !column.isVirtual && column.isSelect !== false && !FORBIDDEN_REPORT_COLUMN.test(column.propertyName);
  }

  private resolveReportField(field: string, aliases: Map<string, { alias: string; metadata: any }>): string {
    if (typeof field !== 'string' || field.length > 160) throw new BadRequestException('Invalid report field');
    const parts = field.split('.');
    if (parts.length > 2) throw new BadRequestException(`Invalid report field "${field}"`);
    const reference = parts.length === 2 ? aliases.get(parts[0]) : aliases.get('t');
    if (!reference) throw new BadRequestException(`Report field "${field}" does not use an allowed source or relation`);
    const property = parts.at(-1)!;
    const column = reference.metadata.columns.find((item) => item.propertyName === property);
    if (!column || !this.isReportableColumn(column)) throw new BadRequestException(`Report field "${field}" is not available`);
    return `${reference.alias}.${column.propertyName}`;
  }

  private applyFilter(query: any, column: string, operator: string, value: any, index: number): void {
    const parameter = `reportFilter${index}`;
    switch (operator) {
      case 'equals': query.andWhere(`${column} = :${parameter}`, { [parameter]: value }); break;
      case 'not_equals': query.andWhere(`${column} != :${parameter}`, { [parameter]: value }); break;
      case 'greater_than': query.andWhere(`${column} > :${parameter}`, { [parameter]: value }); break;
      case 'less_than': query.andWhere(`${column} < :${parameter}`, { [parameter]: value }); break;
      case 'between':
        if (!Array.isArray(value) || value.length !== 2) throw new BadRequestException('between filters require exactly two values');
        query.andWhere(`${column} BETWEEN :${parameter}Start AND :${parameter}End`, { [`${parameter}Start`]: value[0], [`${parameter}End`]: value[1] });
        break;
      case 'in':
      case 'not_in':
        if (!Array.isArray(value) || value.length === 0 || value.length > 500) throw new BadRequestException(`${operator} filters require between 1 and 500 values`);
        query.andWhere(`${column} ${operator === 'in' ? 'IN' : 'NOT IN'} (:...${parameter})`, { [parameter]: value });
        break;
      case 'like':
        if (typeof value !== 'string' || value.length > 160) throw new BadRequestException('like filters require a string of at most 160 characters');
        query.andWhere(`LOWER(${column}) LIKE LOWER(:${parameter})`, { [parameter]: `%${value}%` });
        break;
      case 'is_null': query.andWhere(`${column} IS NULL`); break;
      case 'is_not_null': query.andWhere(`${column} IS NOT NULL`); break;
      default: throw new BadRequestException(`Unsupported report filter operator "${operator}"`);
    }
  }

  private toCsv(data: any[], fields: string[], definitions: ReportDefinition['columns']): string {
    const escapeCell = (value: unknown): string => {
      let text = value === null || value === undefined ? '' : String(value);
      if (typeof value === 'string' && /^[\s]*[=+@\-\t\r]/.test(value)) text = `'${text}`;
      return `"${text.replace(/"/g, '""')}"`;
    };
    const labels = new Map((definitions || []).map((column) => [column.field, column.label || column.field]));
    return [
      fields.map((field) => escapeCell(labels.get(field) || field)).join(','),
      ...data.map((row) => fields.map((field) => escapeCell(row[field])).join(',')),
    ].join('\r\n');
  }

  private validateKPIFormulaDefinition(formula: KPIDefinition['formula']): void {
    if (formula?.type !== 'expression' || typeof formula.expression !== 'string' || !formula.expression.trim() || formula.expression.length > 256) {
      throw new BadRequestException('KPI expressions must contain between 1 and 256 characters');
    }
    const parameters = formula.parameters ?? [];
    if (!Array.isArray(parameters) || parameters.length > 20) {
      throw new BadRequestException('KPI formulas may define at most 20 parameters');
    }
    const variables: Record<string, number> = { period_days: 1 };
    const names = new Set<string>();
    for (const parameter of parameters) {
      if (!parameter || !/^[A-Za-z_][A-Za-z0-9_]{0,49}$/.test(parameter.name) || names.has(parameter.name) || parameter.name === 'period_days') {
        throw new BadRequestException('KPI formula parameter names must be unique identifiers');
      }
      if (parameter.type !== undefined && !['number', 'aggregate'].includes(parameter.type)) {
        throw new BadRequestException(`KPI parameter "${parameter.name}" type is not supported`);
      }
      names.add(parameter.name);
      const sourceConfigured = parameter.source_entity !== undefined || parameter.field !== undefined ||
        parameter.aggregation !== undefined || parameter.date_field !== undefined;
      if (sourceConfigured) {
        if (typeof parameter.source_entity !== 'string' || typeof parameter.field !== 'string' ||
          typeof parameter.date_field !== 'string' ||
          !['sum', 'avg', 'min', 'max', 'count', 'count_distinct'].includes(parameter.aggregation)) {
          throw new BadRequestException(`KPI parameter "${parameter.name}" needs a source, field, aggregation, and date field`);
        }
        const metadata = this.getReportableMetadata(parameter.source_entity);
        const aliases = new Map<string, { alias: string; metadata: any }>([['t', { alias: 't', metadata }]]);
        const metricField = this.resolveReportField(parameter.field, aliases);
        const timeField = this.resolveReportField(parameter.date_field, aliases);
        const metricColumn = metadata.columns.find((column) => `t.${column.propertyName}` === metricField);
        const timeColumn = metadata.columns.find((column) => `t.${column.propertyName}` === timeField);
        if (!timeColumn || !/(date|time|timestamp)/i.test(String(timeColumn.type))) {
          throw new BadRequestException(`KPI parameter "${parameter.name}" must use a date or timestamp column for its period`);
        }
        if (parameter.aggregation !== 'count' && parameter.aggregation !== 'count_distinct' &&
          !/(int|numeric|decimal|float|double|real|number|money)/i.test(String(metricColumn?.type))) {
          throw new BadRequestException(`KPI parameter "${parameter.name}" aggregation requires a numeric source column`);
        }
        if (parameter.default !== undefined && !Number.isFinite(Number(parameter.default))) {
          throw new BadRequestException(`KPI parameter "${parameter.name}" fallback must be a finite number`);
        }
        variables[parameter.name] = parameter.default === undefined ? 0 : Number(parameter.default);
      } else {
        const value = Number(parameter.default);
        if (parameter.default === undefined || String(parameter.default).trim() === '' || !Number.isFinite(value)) {
          throw new BadRequestException(`KPI parameter "${parameter.name}" needs a finite numeric default or data source`);
        }
        variables[parameter.name] = value;
      }
    }
    try {
      evaluateNumericExpression(formula.expression, variables);
    } catch (error) {
      throw new BadRequestException(error instanceof Error ? error.message : 'KPI formula could not be evaluated');
    }
  }

  private async executeKPIFormula(
    kpi: KPIDefinition,
    periodStart: Date,
    periodEnd: Date,
    organizationId: string,
  ): Promise<number> {
    const formula = kpi.formula;

    if (formula?.type !== 'expression') {
      throw new BadRequestException('KPI formulas must use the safe arithmetic expression type; SQL and arbitrary functions are disabled');
    }
    if (!(periodStart instanceof Date) || !(periodEnd instanceof Date) || !Number.isFinite(periodStart.getTime()) || !Number.isFinite(periodEnd.getTime()) || periodEnd < periodStart) {
      throw new BadRequestException('KPI period boundaries are invalid');
    }
    this.validateKPIFormulaDefinition(formula);
    const variables: Record<string, number> = {
      period_days: Math.floor((periodEnd.getTime() - periodStart.getTime()) / 86_400_000) + 1,
    };
    for (const parameter of formula.parameters || []) {
      if (!/^[A-Za-z_][A-Za-z0-9_]*$/.test(parameter.name) || parameter.name in variables) {
        throw new BadRequestException('KPI formula parameter names must be unique identifiers');
      }
      let value: number;
      if (parameter.source_entity) {
        const metadata = this.getReportableMetadata(parameter.source_entity);
        const aliases = new Map<string, { alias: string; metadata: any }>([['t', { alias: 't', metadata }]]);
        const metricField = this.resolveReportField(parameter.field, aliases);
        const timeField = this.resolveReportField(parameter.date_field, aliases);
        const aggregation = parameter.aggregation;
        if (!['sum', 'avg', 'min', 'max', 'count', 'count_distinct'].includes(aggregation)) {
          throw new BadRequestException(`KPI parameter "${parameter.name}" aggregation is not supported`);
        }
        const aggregateExpression = aggregation === 'count_distinct'
          ? `COUNT(DISTINCT ${metricField})`
          : `${aggregation.toUpperCase()}(${metricField})`;
        const raw = await this.dataSource.createQueryBuilder()
          .select(aggregateExpression, 'kpi_value')
          .from(metadata.target, 't')
          .where('t.organization_id = :kpiOrganizationId', { kpiOrganizationId: organizationId })
          .andWhere(`${timeField} >= :kpiPeriodStart AND ${timeField} <= :kpiPeriodEnd`, { kpiPeriodStart: periodStart, kpiPeriodEnd: periodEnd })
          .getRawOne();
        value = raw?.kpi_value === null || raw?.kpi_value === undefined
          ? Number(parameter.default ?? 0)
          : Number(raw.kpi_value);
      } else {
        value = Number(parameter.default);
      }
      if (!Number.isFinite(value)) throw new BadRequestException(`KPI parameter "${parameter.name}" did not produce a finite number`);
      variables[parameter.name] = value;
    }
    try {
      return evaluateNumericExpression(formula.expression, variables);
    } catch (error) {
      throw new BadRequestException(error instanceof Error ? error.message : 'KPI formula could not be evaluated');
    }
  }

  private calculateTrend(values: number[]): 'up' | 'down' | 'stable' {
    if (values.length < 2) return 'stable';
    const recentValues = values.slice(0, 3);
    const olderValues = values.slice(-3);
    const recent = recentValues.reduce((a, b) => a + b, 0) / recentValues.length;
    const older = olderValues.reduce((a, b) => a + b, 0) / olderValues.length;
    if (older === 0) return recent > 0 ? 'up' : recent < 0 ? 'down' : 'stable';
    const change = (recent - older) / Math.abs(older);
    if (change > 0.05) return 'up';
    if (change < -0.05) return 'down';
    return 'stable';
  }

  private calculateNextRun(frequency: string, cronExpression?: string, timezone = 'UTC'): Date {
    if (cronExpression) throw new BadRequestException('Custom cron expressions are not supported');
    if (timezone !== 'UTC') throw new BadRequestException('Report schedules currently use UTC');
    const now = new Date();
    switch (frequency) {
      case 'daily': {
        const next = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate(), 6));
        if (next <= now) next.setUTCDate(next.getUTCDate() + 1);
        return next;
      }
      case 'weekly': return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + 7, 6));
      case 'monthly': return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 1, 6));
      case 'quarterly': {
        const nextQuarterMonth = (Math.floor(now.getUTCMonth() / 3) + 1) * 3;
        return new Date(Date.UTC(now.getUTCFullYear(), nextQuarterMonth, 1, 6));
      }
      default: throw new BadRequestException('Schedule frequency must be daily, weekly, monthly, or quarterly');
    }
  }

  // ==================== SCHEDULED TASKS ====================

  @Cron(CronExpression.EVERY_HOUR)
  async runScheduledReports(): Promise<void> {
    const now = new Date();
    const schedules = await this.scheduledReportRepo.find({
      where: { is_active: true, next_run: LessThan(now) },
      order: { next_run: 'ASC' },
      take: 50,
    });

    for (const schedule of schedules) {
      try {
        await this.runScheduledReport(schedule.id, schedule.organization_id);
      } catch (error) {
        if (!(error instanceof ConflictException)) this.logger.error(`Scheduled report ${schedule.id} failed:`, error);
      }
    }
  }

  @Cron(CronExpression.EVERY_DAY_AT_1AM)
  async calculateDailyKPIs(): Promise<void> {
    const today = new Date();
    const periodStart = new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate() - 1));
    const periodEnd = new Date(periodStart.getTime() + 86_400_000 - 1);
    const period = periodStart.toISOString().slice(0, 10);
    const kpis = await this.kpiDefRepo.find({ where: { is_active: true } });

    for (const kpi of kpis) {
      if (kpi.calculation?.frequency !== 'daily') continue;
      try {
        await this.calculateKPIValue(kpi.organization_id, kpi.id, period, periodStart, periodEnd);
      } catch (error) {
        this.logger.warn(`Daily KPI ${kpi.code} was not calculated: ${error instanceof Error ? error.message : 'unknown error'}`);
      }
    }
  }
}

export * from './advanced-reporting.service';
