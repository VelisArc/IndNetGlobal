import {
  Injectable,
  NotFoundException,
  BadRequestException,
  Logger,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, In } from 'typeorm';
import {
  BIDashboard,
  BIWidget,
  BIDataSource,
  BIReport,
  BIAlert,
  BIWidgetType,
  BIChartType,
  BIDashboardStatus,
} from '../entities/bi-dashboard.entity';

@Injectable()
export class BIDashboardService {
  private readonly logger = new Logger(BIDashboardService.name);

  constructor(
    @InjectRepository(BIDashboard)
    private readonly dashboardRepo: Repository<BIDashboard>,
    @InjectRepository(BIWidget)
    private readonly widgetRepo: Repository<BIWidget>,
    @InjectRepository(BIDataSource)
    private readonly dataSourceRepo: Repository<BIDataSource>,
    @InjectRepository(BIReport)
    private readonly reportRepo: Repository<BIReport>,
    @InjectRepository(BIAlert)
    private readonly alertRepo: Repository<BIAlert>,
  ) {}

  // ============================================================
  // DASHBOARD MANAGEMENT
  // ============================================================

  async createDashboard(
    organizationId: string,
    ownerId: string,
    data: {
      name: string;
      description?: string;
      layout?: Record<string, any>;
      filters?: Record<string, any>;
      theme?: Record<string, any>;
      tags?: string[];
      isPublic?: boolean;
      refreshInterval?: string;
    },
  ): Promise<BIDashboard> {
    const dashboard = this.dashboardRepo.create({
      organization_id: organizationId,
      name: data.name,
      description: data.description || null,
      owner_id: ownerId,
      status: 'draft',
      layout: data.layout || {},
      filters: data.filters || {},
      theme: data.theme || {},
      tags: data.tags || [],
      is_public: data.isPublic ?? false,
      refresh_interval: data.refreshInterval || null,
    });

    return this.dashboardRepo.save(dashboard);
  }

  async listDashboards(
    organizationId: string,
    options: {
      status?: BIDashboardStatus | string;
      ownerId?: string;
      tags?: string[];
      search?: string;
      limit?: number;
      page?: number;
    } = {},
  ): Promise<{
    dashboards: BIDashboard[];
    total: number;
    page: number;
    limit: number;
    totalPages: number;
  }> {
    const qb = this.dashboardRepo
      .createQueryBuilder('dashboard')
      .where('dashboard.organization_id = :orgId', { orgId: organizationId });

    if (options.status) {
      qb.andWhere('dashboard.status = :status', { status: options.status });
    }
    if (options.ownerId) {
      qb.andWhere('dashboard.owner_id = :ownerId', { ownerId: options.ownerId });
    }
    if (options.tags && options.tags.length > 0) {
      qb.andWhere('dashboard.tags && :tags', { tags: options.tags });
    }
    if (options.search) {
      const term = `%${options.search}%`;
      qb.andWhere(
        '(dashboard.name ILIKE :term OR dashboard.description ILIKE :term)',
        { term },
      );
    }

    const [dashboards, total] = await qb
      .orderBy('dashboard.created_at', 'DESC')
      .skip((options.page || 1 - 1) * (options.limit || 25))
      .take(options.limit || 25)
      .getManyAndCount();

    return {
      dashboards,
      total,
      page: options.page || 1,
      limit: options.limit || 25,
      totalPages: Math.max(Math.ceil(total / (options.limit || 25)), 1),
    };
  }

  async getDashboard(
    dashboardId: string,
    organizationId: string,
    includeWidgets: boolean = true,
  ): Promise<BIDashboard & { widgets?: BIWidget[] } | null> {
    const dashboard = await this.dashboardRepo.findOne({
      where: { id: dashboardId, organization_id: organizationId },
    });

    if (!dashboard) return null;

    if (includeWidgets) {
      const widgets = await this.widgetRepo.find({
        where: { dashboard_id: dashboardId },
        order: { order_index: 'ASC' },
      });
      return { ...dashboard, widgets };
    }

    return dashboard;
  }

  async updateDashboard(
    dashboardId: string,
    organizationId: string,
    updates: Partial<{
      name: string;
      description: string;
      layout: Record<string, any>;
      filters: Record<string, any>;
      theme: Record<string, any>;
      tags: string[];
      isPublic: boolean;
      isFavorite: boolean;
      refreshInterval: string;
      status: BIDashboardStatus;
    }>,
  ): Promise<BIDashboard> {
    const dashboard = await this.dashboardRepo.findOne({
      where: { id: dashboardId, organization_id: organizationId },
    });
    if (!dashboard) throw new NotFoundException('Dashboard not found');

    Object.assign(dashboard, updates);
    return this.dashboardRepo.save(dashboard);
  }

  async deleteDashboard(
    dashboardId: string,
    organizationId: string,
  ): Promise<void> {
    const result = await this.dashboardRepo.delete({
      id: dashboardId,
      organization_id: organizationId,
    });
    if (result.affected === 0) {
      throw new NotFoundException('Dashboard not found');
    }
  }

  async publishDashboard(
    dashboardId: string,
    organizationId: string,
  ): Promise<BIDashboard> {
    const dashboard = await this.dashboardRepo.findOne({
      where: { id: dashboardId, organization_id: organizationId },
    });
    if (!dashboard) throw new NotFoundException('Dashboard not found');

    dashboard.status = 'published';
    return this.dashboardRepo.save(dashboard);
  }

  async archiveDashboard(
    dashboardId: string,
    organizationId: string,
  ): Promise<BIDashboard> {
    const dashboard = await this.dashboardRepo.findOne({
      where: { id: dashboardId, organization_id: organizationId },
    });
    if (!dashboard) throw new NotFoundException('Dashboard not found');

    dashboard.status = 'archived';
    return this.dashboardRepo.save(dashboard);
  }

  // ============================================================
  // WIDGET MANAGEMENT
  // ============================================================

  async createWidget(
    dashboardId: string,
    organizationId: string,
    data: {
      name: string;
      description?: string;
      widgetType: BIWidgetType;
      chartType: BIChartType;
      config?: Record<string, any>;
      dataSource?: Record<string, any>;
      position?: Record<string, any>;
      orderIndex?: number;
    },
  ): Promise<BIWidget> {
    // Verify dashboard exists and belongs to organization
    const dashboard = await this.dashboardRepo.findOne({
      where: { id: dashboardId, organization_id: organizationId },
    });
    if (!dashboard) throw new NotFoundException('Dashboard not found');

    const widget = this.widgetRepo.create({
      dashboard_id: dashboardId,
      name: data.name,
      description: data.description || null,
      widget_type: data.widgetType,
      chart_type: data.chartType,
      config: data.config || {},
      data_source: data.dataSource || {},
      position: data.position || { x: 0, y: 0, width: 4, height: 3 },
      order_index: data.orderIndex ?? 0,
    });

    return this.widgetRepo.save(widget);
  }

  async listWidgets(dashboardId: string): Promise<BIWidget[]> {
    return this.widgetRepo.find({
      where: { dashboard_id: dashboardId },
      order: { order_index: 'ASC' },
    });
  }

  async updateWidget(
    widgetId: string,
    dashboardId: string,
    organizationId: string,
    updates: Partial<{
      name: string;
      description: string;
      widgetType: BIWidgetType;
      chartType: BIChartType;
      config: Record<string, any>;
      dataSource: Record<string, any>;
      position: Record<string, any>;
      orderIndex: number;
      status: 'active' | 'inactive' | 'error';
    }>,
  ): Promise<BIWidget> {
    const widget = await this.widgetRepo.findOne({
      where: { id: widgetId, dashboard_id: dashboardId },
    });
    if (!widget) throw new NotFoundException('Widget not found');

    // Verify dashboard belongs to organization
    const dashboard = await this.dashboardRepo.findOne({
      where: { id: dashboardId, organization_id: organizationId },
    });
    if (!dashboard) throw new NotFoundException('Dashboard not found');

    Object.assign(widget, updates);
    return this.widgetRepo.save(widget);
  }

  async deleteWidget(widgetId: string): Promise<void> {
    const result = await this.widgetRepo.delete(widgetId);
    if (result.affected === 0) {
      throw new NotFoundException('Widget not found');
    }
  }

  async executeWidgetQuery(
    widgetId: string,
    organizationId: string,
  ): Promise<{
    data: any[];
    columns: string[];
    rowCount: number;
    executionTimeMs: number;
  }> {
    const widget = await this.widgetRepo.findOne({
      where: { id: widgetId },
      relations: ['dashboard'],
    });
    if (!widget) throw new NotFoundException('Widget not found');

    // Verify organization (use snake_case matching entity column names)
    const dashboard = widget.dashboard as BIDashboard;
    if (dashboard.organization_id !== organizationId) {
      throw new BadRequestException('Unauthorized access to widget');
    }

    const startTime = Date.now();

    // In a real implementation, this would connect to actual data sources
    // For now, return mock data based on widget type
    const data = this.generateMockData(widget.widget_type, widget.chart_type);

    const executionTimeMs = Date.now() - startTime;

    return {
      data: data.data,
      columns: data.columns,
      rowCount: data.data.length,
      executionTimeMs,
    };
  }

  private generateMockData(
    widgetType: BIWidgetType,
    chartType: BIChartType,
  ): { data: any[]; columns: string[] } {
    // Generate realistic mock data based on chart type
    const labels = ['Q1', 'Q2', 'Q3', 'Q4'];
    const values = [12500, 15800, 18200, 21400];

    switch (chartType) {
      case 'bar':
      case 'line':
      case 'area':
        return {
          columns: ['period', 'value'],
          data: labels.map((label, i) => ({ period: label, value: values[i] })),
        };
      case 'pie':
      case 'donut':
        return {
          columns: ['category', 'value'],
          data: [
            { category: 'Revenue', value: 45 },
            { category: 'Costs', value: 30 },
            { category: 'Profit', value: 25 },
          ],
        };
      case 'gauge':
        return {
          columns: ['metric', 'value', 'target'],
          data: [{ metric: 'Performance', value: 78, target: 100 }],
        };
      case 'heatmap':
        return {
          columns: ['x', 'y', 'intensity'],
          data: [
            { x: 'A', y: '1', intensity: 10 },
            { x: 'B', y: '1', intensity: 30 },
            { x: 'A', y: '2', intensity: 50 },
            { x: 'B', y: '2', intensity: 70 },
          ],
        };
      default:
        return {
          columns: ['period', 'value'],
          data: labels.map((label, i) => ({ period: label, value: values[i] })),
        };
    }
  }

  // ============================================================
  // DATA SOURCE MANAGEMENT
  // ============================================================

  async createDataSource(
    organizationId: string,
    ownerId: string,
    data: {
      name: string;
      description: string;
      type: 'database' | 'api' | 'file' | 'stream' | 'warehouse';
      connectionConfig: Record<string, any>;
    },
  ): Promise<BIDataSource> {
    const dataSource = this.dataSourceRepo.create({
      organization_id: organizationId,
      name: data.name,
      description: data.description,
      type: data.type,
      connection_config: data.connectionConfig,
      status: 'active',
    });

    return this.dataSourceRepo.save(dataSource);
  }

  async listDataSources(organizationId: string): Promise<BIDataSource[]> {
    return this.dataSourceRepo.find({
      where: { organization_id: organizationId },
      order: { created_at: 'DESC' },
    });
  }

  async testDataSourceConnection(
    dataSourceId: string,
    organizationId: string,
  ): Promise<{ success: boolean; latencyMs?: number; error?: string }> {
    const dataSource = await this.dataSourceRepo.findOne({
      where: { id: dataSourceId, organization_id: organizationId },
    });
    if (!dataSource) throw new NotFoundException('Data source not found');

    const startTime = Date.now();

    try {
      // In a real implementation, this would test actual database connections
      await new Promise((resolve) => setTimeout(resolve, 100));

      dataSource.status = 'active';
      dataSource.last_synced_at = new Date();
      await this.dataSourceRepo.save(dataSource);

      return {
        success: true,
        latencyMs: Date.now() - startTime,
      };
    } catch (error) {
      dataSource.status = 'error';
      dataSource.sync_error = error.message;
      await this.dataSourceRepo.save(dataSource);

      return {
        success: false,
        error: error.message,
      };
    }
  }

  // ============================================================
  // REPORT MANAGEMENT
  // ============================================================

  async createReport(
    organizationId: string,
    ownerId: string,
    data: {
      name: string;
      description?: string;
      dashboardId?: string;
      queryConfig: Record<string, any>;
      schedule?: string;
      recipients?: string[];
      isEnabled?: boolean;
    },
  ): Promise<BIReport> {
    const report = this.reportRepo.create({
      organization_id: organizationId,
      name: data.name,
      description: data.description || null,
      owner_id: ownerId,
      dashboard_id: data.dashboardId || null,
      query_config: data.queryConfig,
      schedule: data.schedule || null,
      recipients: data.recipients || [],
      is_enabled: data.isEnabled ?? true,
    });

    return this.reportRepo.save(report);
  }

  async listReports(organizationId: string): Promise<BIReport[]> {
    return this.reportRepo.find({
      where: { organization_id: organizationId },
      order: { created_at: 'DESC' },
    });
  }

  async executeReport(reportId: string): Promise<{
    data: any[];
    columns: string[];
    executionTimeMs: number;
    status: 'success' | 'failed';
    error?: string;
  }> {
    const report = await this.reportRepo.findOne({ where: { id: reportId } });
    if (!report) throw new NotFoundException('Report not found');

    const startTime = Date.now();

    try {
      // Execute the report query
      const data = this.generateMockData('chart', 'bar');

      report.last_run_at = new Date();
      report.last_run_status = 'success';
      report.last_run_error = null;
      await this.reportRepo.save(report);

      return {
        data: data.data,
        columns: data.columns,
        executionTimeMs: Date.now() - startTime,
        status: 'success',
      };
    } catch (error) {
      report.last_run_at = new Date();
      report.last_run_status = 'failed';
      report.last_run_error = error.message;
      await this.reportRepo.save(report);

      return {
        data: [],
        columns: [],
        executionTimeMs: Date.now() - startTime,
        status: 'failed',
        error: error.message,
      };
    }
  }

  // ============================================================
  // ALERT MANAGEMENT
  // ============================================================

  async createAlert(
    organizationId: string,
    data: {
      name: string;
      description?: string;
      dashboardId: string;
      widgetId?: string;
      condition: string;
      notificationConfig: Record<string, any>;
    },
  ): Promise<BIAlert> {
    const alert = this.alertRepo.create({
      organization_id: organizationId,
      name: data.name,
      description: data.description || null,
      dashboard_id: data.dashboardId,
      widget_id: data.widgetId || null,
      condition: data.condition,
      notification_config: data.notificationConfig,
      status: 'active',
    });

    return this.alertRepo.save(alert);
  }

  async listAlerts(organizationId: string): Promise<BIAlert[]> {
    return this.alertRepo.find({
      where: { organization_id: organizationId },
      order: { created_at: 'DESC' },
    });
  }

  async checkAlerts(dashboardId: string): Promise<{
    triggered: BIAlert[];
    checked: number;
  }> {
    const alerts = await this.alertRepo.find({
      where: { dashboard_id: dashboardId, status: 'active' },
    });

    const triggered: BIAlert[] = [];

    for (const alert of alerts) {
      try {
        // In a real implementation, this would evaluate the alert condition
        // against actual data
        const shouldTrigger = Math.random() > 0.9; // 10% chance for demo

        if (shouldTrigger) {
          alert.status = 'triggered';
          alert.trigger_count = (alert.trigger_count || 0) + 1;
          alert.last_triggered_at = new Date();
          alert.last_trigger_value = 'threshold_exceeded';
          triggered.push(alert);
        }
      } catch (error) {
        this.logger.error(`Alert check failed for ${alert.id}: ${error.message}`);
      }
    }

    if (triggered.length > 0) {
      await this.alertRepo.save(triggered);
    }

    return { triggered, checked: alerts.length };
  }

  // ============================================================
  // ANALYTICS & INSIGHTS
  // ============================================================

  async getDashboardAnalytics(
    organizationId: string,
    daysBack: number = 30,
  ): Promise<{
    totalDashboards: number;
    activeDashboards: number;
    totalWidgets: number;
    totalReports: number;
    totalAlerts: number;
    avgExecutionTimeMs: number;
    topDashboards: Array<{ id: string; name: string; viewCount: number }>;
    activityByDay: Array<{ date: string; count: number }>;
  }> {
    const dashboards = await this.dashboardRepo.find({
      where: { organization_id: organizationId },
    });

    const widgets = await this.widgetRepo.find({
      where: { dashboard_id: In(dashboards.map((d) => d.id)) },
    });

    const reports = await this.reportRepo.find({
      where: { organization_id: organizationId },
    });

    const alerts = await this.alertRepo.find({
      where: { organization_id: organizationId },
    });

    return {
      totalDashboards: dashboards.length,
      activeDashboards: dashboards.filter((d) => d.status === 'published').length,
      totalWidgets: widgets.length,
      totalReports: reports.length,
      totalAlerts: alerts.length,
      avgExecutionTimeMs: 0,
      topDashboards: dashboards
        .sort((a, b) => b.view_count - a.view_count)
        .slice(0, 5)
        .map((d) => ({ id: d.id, name: d.name, viewCount: d.view_count })),
      activityByDay: [],
    };
  }

  async incrementViewCount(dashboardId: string): Promise<void> {
    await this.dashboardRepo.increment({ id: dashboardId }, 'view_count', 1);
    await this.dashboardRepo.update({ id: dashboardId }, { last_viewed_at: new Date() });
  }
}