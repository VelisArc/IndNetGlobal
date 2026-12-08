import {
  Injectable,
  Logger,
  NotFoundException,
  BadRequestException,
  ForbiddenException,
  ConflictException,
  Inject,
  forwardRef,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, In, Between, MoreThanOrEqual, LessThanOrEqual, Not } from 'typeorm';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { Cron, CronExpression } from '@nestjs/schedule';
import { ConfigService } from '@nestjs/config';
import { v4 as uuidv4 } from 'uuid';

import {
  AnalyticsDashboard,
  DashboardWidget,
  DataSource,
  DataSourceQuery,
  DashboardShare,
  DashboardSnapshot,
  WidgetDataSnapshot,
  AnalyticsAlert,
  AnalyticsReportSchedule,
  AnalyticsExport,
  AnalyticsAnnotation,
  DashboardType,
  WidgetType,
  DataSourceType,
  RefreshInterval,
  AlertSeverity,
  AlertStatus,
} from '../entities/advanced-analytics-dashboard.entity';

import {
  CreateDashboardDto,
  UpdateDashboardDto,
  DashboardQueryDto,
  CreateWidgetDto,
  UpdateWidgetDto,
  CreateDataSourceDto,
  UpdateDataSourceDto,
  TestDataSourceDto,
  ExecuteQueryDto,
  ShareDashboardDto,
  CreateSnapshotDto,
  CreateAlertDto,
  UpdateAlertDto,
  CreateReportScheduleDto,
  UpdateReportScheduleDto,
  CreateExportDto,
  CreateAnnotationDto,
} from '../dto/advanced-analytics-dashboard.dto';

import { Organization } from '../../iam/entities/organization.entity';
import { User } from '../../iam/entities/user.entity';
import { NotificationsService } from '../../notifications/notifications.service';

@Injectable()
export class AdvancedAnalyticsDashboardService {
  private readonly logger = new Logger(AdvancedAnalyticsDashboardService.name);
  private readonly realTimeConnections = new Map<string, Set<any>>();

  constructor(
    @InjectRepository(AnalyticsDashboard)
    private readonly dashboardRepository: Repository<AnalyticsDashboard>,

    @InjectRepository(DashboardWidget)
    private readonly widgetRepository: Repository<DashboardWidget>,

    @InjectRepository(DataSource)
    private readonly dataSourceRepository: Repository<DataSource>,

    @InjectRepository(DataSourceQuery)
    private readonly queryRepository: Repository<DataSourceQuery>,

    @InjectRepository(DashboardShare)
    private readonly shareRepository: Repository<DashboardShare>,

    @InjectRepository(DashboardSnapshot)
    private readonly snapshotRepository: Repository<DashboardSnapshot>,

    @InjectRepository(WidgetDataSnapshot)
    private readonly widgetSnapshotRepository: Repository<WidgetDataSnapshot>,

    @InjectRepository(AnalyticsAlert)
    private readonly alertRepository: Repository<AnalyticsAlert>,

    @InjectRepository(AnalyticsReportSchedule)
    private readonly reportScheduleRepository: Repository<AnalyticsReportSchedule>,

    @InjectRepository(AnalyticsExport)
    private readonly exportRepository: Repository<AnalyticsExport>,

    @InjectRepository(AnalyticsAnnotation)
    private readonly annotationRepository: Repository<AnalyticsAnnotation>,

    private readonly configService: ConfigService,
    private readonly eventEmitter: EventEmitter2,
    private readonly notificationsService: NotificationsService,
  ) {}

  // ==================== DASHBOARD MANAGEMENT ====================

  async createDashboard(
    createDashboardDto: CreateDashboardDto,
    organizationId: string,
    userId: string,
  ): Promise<AnalyticsDashboard> {
    const dashboard = this.dashboardRepository.create({
      ...createDashboardDto,
      organizationId,
      createdById: userId,
      layout: createDashboardDto.layout || { widgets: [], grid: { cols: 12, rowHeight: 60 } },
      theme: createDashboardDto.theme || { mode: 'light', colors: {} },
      filters: createDashboardDto.filters || {},
      variables: createDashboardDto.variables || {},
      metadata: createDashboardDto.metadata || {},
    });

    const savedDashboard = await this.dashboardRepository.save(dashboard);

    this.eventEmitter.emit('dashboard.created', {
      dashboardId: savedDashboard.id,
      organizationId,
      userId,
    });

    this.logger.log(`Created dashboard ${savedDashboard.id} for organization ${organizationId}`);
    return savedDashboard;
  }

  async getDashboard(id: string, organizationId?: string): Promise<AnalyticsDashboard> {
    const query = this.dashboardRepository.createQueryBuilder('dashboard')
      .leftJoinAndSelect('dashboard.organization', 'organization')
      .where('dashboard.id = :id', { id });

    if (organizationId) {
      query.andWhere('(dashboard.organizationId = :organizationId OR dashboard.isPublic = true)', { organizationId });
    }

    const dashboard = await query.getOne();

    if (!dashboard) {
      throw new NotFoundException(`Dashboard ${id} not found`);
    }

    return dashboard;
  }

  async getDashboardWithWidgets(id: string, organizationId?: string): Promise<AnalyticsDashboard> {
    const query = this.dashboardRepository.createQueryBuilder('dashboard')
      .leftJoinAndSelect('dashboard.organization', 'organization')
      .leftJoinAndSelect('dashboard.widgets', 'widgets')
      .leftJoinAndSelect('widgets.dataSource', 'dataSource')
      .where('dashboard.id = :id', { id });

    if (organizationId) {
      query.andWhere('(dashboard.organizationId = :organizationId OR dashboard.isPublic = true)', { organizationId });
    }

    const dashboard = await query.getOne();

    if (!dashboard) {
      throw new NotFoundException(`Dashboard ${id} not found`);
    }

    return dashboard;
  }

  async getDashboards(query: DashboardQueryDto, organizationId?: string): Promise<{ data: AnalyticsDashboard[]; total: number }> {
    const qb = this.dashboardRepository.createQueryBuilder('dashboard')
      .leftJoinAndSelect('dashboard.organization', 'organization')
      .where('dashboard.deletedAt IS NULL');

    if (organizationId) {
      qb.andWhere('(dashboard.organizationId = :organizationId OR dashboard.isPublic = true)', { organizationId });
    }

    if (query.search) {
      qb.andWhere('(dashboard.name ILIKE :search OR dashboard.description ILIKE :search)', { search: `%${query.search}%` });
    }

    if (query.type) {
      qb.andWhere('dashboard.type = :type', { type: query.type });
    }

    if (query.isPublic !== undefined) {
      qb.andWhere('dashboard.isPublic = :isPublic', { isPublic: query.isPublic });
    }

    if (query.isFavorite !== undefined) {
      qb.andWhere('dashboard.isFavorite = :isFavorite', { isFavorite: query.isFavorite });
    }

    if (query.createdById) {
      qb.andWhere('dashboard.createdById = :createdById', { createdById: query.createdById });
    }

    const sortBy = query.sortBy || 'updatedAt';
    const sortOrder = query.sortOrder || 'DESC';
    qb.orderBy(`dashboard.${sortBy}`, sortOrder);

    const page = query.page || 1;
    const limit = query.limit || 20;
    qb.skip((page - 1) * limit).take(limit);

    const [dashboards, total] = await qb.getManyAndCount();

    return { data: dashboards, total };
  }

  async updateDashboard(
    id: string,
    updateDashboardDto: UpdateDashboardDto,
    organizationId: string,
    userId: string,
  ): Promise<AnalyticsDashboard> {
    const dashboard = await this.getDashboard(id, organizationId);

    if (dashboard.organizationId !== organizationId) {
      throw new ForbiddenException('Not authorized to update this dashboard');
    }

    Object.assign(dashboard, updateDashboardDto);
    const savedDashboard = await this.dashboardRepository.save(dashboard);

    this.eventEmitter.emit('dashboard.updated', {
      dashboardId: savedDashboard.id,
      organizationId,
      userId,
      changes: updateDashboardDto,
    });

    return savedDashboard;
  }

  async deleteDashboard(id: string, organizationId: string, userId: string): Promise<void> {
    const dashboard = await this.getDashboard(id, organizationId);

    if (dashboard.organizationId !== organizationId) {
      throw new ForbiddenException('Not authorized to delete this dashboard');
    }

    await this.dashboardRepository.remove(dashboard);

    this.eventEmitter.emit('dashboard.deleted', {
      dashboardId: id,
      organizationId,
      userId,
    });
  }

  async duplicateDashboard(id: string, organizationId: string, userId: string, name?: string): Promise<AnalyticsDashboard> {
    const dashboard = await this.getDashboardWithWidgets(id, organizationId);

    const newDashboard = this.dashboardRepository.create({
      name: name || `${dashboard.name} (Copy)`,
      description: dashboard.description,
      type: dashboard.type,
      layout: dashboard.layout,
      theme: dashboard.theme,
      filters: dashboard.filters,
      variables: dashboard.variables,
      metadata: { ...dashboard.metadata, duplicatedFrom: dashboard.id },
      organizationId,
      createdById: userId,
    });

    const savedDashboard = await this.dashboardRepository.save(newDashboard);

    // Duplicate widgets
    for (const widget of dashboard.widgets) {
      const newWidget = this.widgetRepository.create({
        ...widget,
        id: undefined,
        dashboardId: savedDashboard.id,
        dataSourceId: widget.dataSourceId,
        createdAt: undefined,
        updatedAt: undefined,
      });
      await this.widgetRepository.save(newWidget);
    }

    this.eventEmitter.emit('dashboard.duplicated', {
      originalId: dashboard.id,
      newId: savedDashboard.id,
      organizationId,
      userId,
    });

    return savedDashboard;
  }

  // ==================== WIDGET MANAGEMENT ====================

  async createWidget(
    dashboardId: string,
    createWidgetDto: CreateWidgetDto,
    organizationId: string,
    userId: string,
  ): Promise<DashboardWidget> {
    const dashboard = await this.getDashboard(dashboardId, organizationId);

    if (dashboard.organizationId !== organizationId) {
      throw new ForbiddenException('Not authorized to add widgets to this dashboard');
    }

    const widget = this.widgetRepository.create({
      ...createWidgetDto,
      dashboardId,
      visualizationConfig: createWidgetDto.visualizationConfig || {},
      queryConfig: createWidgetDto.queryConfig || {},
      transformConfig: createWidgetDto.transformConfig || {},
      displayConfig: createWidgetDto.displayConfig || {},
      drillDownConfig: createWidgetDto.drillDownConfig || {},
      alertConfig: createWidgetDto.alertConfig || {},
      cacheConfig: createWidgetDto.cacheConfig || { ttl: 60000 },
      metadata: createWidgetDto.metadata || {},
      position: createWidgetDto.position || { x: 0, y: 0, w: 6, h: 4 },
      zIndex: createWidgetDto.zIndex || 0,
      enabled: createWidgetDto.enabled !== false,
      isFullWidth: createWidgetDto.isFullWidth || false,
      refreshIntervalMs: createWidgetDto.refreshIntervalMs || 30000,
    });

    const savedWidget = await this.widgetRepository.save(widget);

    this.eventEmitter.emit('widget.created', {
      widgetId: savedWidget.id,
      dashboardId,
      organizationId,
      userId,
    });

    return savedWidget;
  }

  async getWidget(widgetId: string, organizationId?: string): Promise<DashboardWidget> {
    const query = this.widgetRepository.createQueryBuilder('widget')
      .leftJoinAndSelect('widget.dashboard', 'dashboard')
      .leftJoinAndSelect('widget.dataSource', 'dataSource')
      .where('widget.id = :widgetId', { widgetId });

    if (organizationId) {
      query.andWhere('(dashboard.organizationId = :organizationId OR dashboard.isPublic = true)', { organizationId });
    }

    const widget = await query.getOne();

    if (!widget) {
      throw new NotFoundException(`Widget ${widgetId} not found`);
    }

    return widget;
  }

  async getWidgets(dashboardId: string, organizationId: string): Promise<DashboardWidget[]> {
    await this.getDashboard(dashboardId, organizationId);
    return this.widgetRepository.find({
      where: { dashboardId },
      relations: ['dataSource'],
      order: { zIndex: 'ASC', createdAt: 'ASC' },
    });
  }

  async updateWidget(
    widgetId: string,
    updateWidgetDto: UpdateWidgetDto,
    organizationId: string,
  ): Promise<DashboardWidget> {
    const widget = await this.getWidget(widgetId, organizationId);

    if (widget.dashboard.organizationId !== organizationId) {
      throw new ForbiddenException('Not authorized to update this widget');
    }

    Object.assign(widget, updateWidgetDto);
    const savedWidget = await this.widgetRepository.save(widget);

    this.eventEmitter.emit('widget.updated', {
      widgetId: savedWidget.id,
      dashboardId: widget.dashboardId,
      organizationId,
    });

    return savedWidget;
  }

  async deleteWidget(widgetId: string, organizationId: string): Promise<void> {
    const widget = await this.getWidget(widgetId, organizationId);

    if (widget.dashboard.organizationId !== organizationId) {
      throw new ForbiddenException('Not authorized to delete this widget');
    }

    await this.widgetRepository.remove(widget);

    this.eventEmitter.emit('widget.deleted', {
      widgetId,
      dashboardId: widget.dashboardId,
      organizationId,
    });
  }

  async refreshWidget(widgetId: string, organizationId: string): Promise<{ data: any; error: any }> {
    const widget = await this.getWidget(widgetId, organizationId);

    if (!widget.enabled) {
      throw new BadRequestException('Widget is disabled');
    }

    try {
      const result = await this.executeWidgetQuery(widget);

      // Update widget with new data
      widget.lastRefreshedAt = new Date();
      widget.lastData = result.data;
      widget.lastError = null;
      await this.widgetRepository.save(widget);

      // Create snapshot
      await this.createWidgetSnapshot(widget.id, result.data);

      // Emit real-time update
      this.emitRealTimeUpdate(widget.dashboardId, widgetId, result.data);

      // Check alerts
      await this.checkWidgetAlerts(widget, result.data);

      return { data: result.data, error: null };
    } catch (error) {
      widget.lastError = { message: error.message, stack: error.stack, timestamp: new Date() };
      await this.widgetRepository.save(widget);

      return { data: null, error: { message: error.message } };
    }
  }

  async refreshDashboardWidgets(dashboardId: string, organizationId: string): Promise<any[]> {
    const widgets = await this.getWidgets(dashboardId, organizationId);
    const results = await Promise.allSettled(
      widgets.map(w => this.refreshWidget(w.id, organizationId)),
    );

    return results.map((result, index) => ({
      widgetId: widgets[index].id,
      status: result.status,
      data: result.status === 'fulfilled' ? result.value.data : null,
      error: result.status === 'rejected' ? result.reason : (result.status === 'fulfilled' ? result.value.error : null),
    }));
  }

  // ==================== DATA SOURCE MANAGEMENT ====================

  async createDataSource(
    createDataSourceDto: CreateDataSourceDto,
    organizationId: string,
    userId: string,
  ): Promise<DataSource> {
    const dataSource = this.dataSourceRepository.create({
      ...createDataSourceDto,
      organizationId,
      createdById: userId,
      status: 'inactive',
      connectionConfig: createDataSourceDto.connectionConfig || {},
      credentials: createDataSourceDto.credentials || {},
      sslConfig: createDataSourceDto.sslConfig || {},
      metadata: createDataSourceDto.metadata || {},
      queryTimeoutMs: createDataSourceDto.queryTimeoutMs || 30000,
      maxConnections: createDataSourceDto.maxConnections || 100,
      readOnly: createDataSourceDto.readOnly || false,
    });

    const savedDataSource = await this.dataSourceRepository.save(dataSource);

    this.eventEmitter.emit('datasource.created', {
      dataSourceId: savedDataSource.id,
      organizationId,
      userId,
    });

    return savedDataSource;
  }

  async getDataSource(id: string, organizationId?: string): Promise<DataSource> {
    const query = this.dataSourceRepository.createQueryBuilder('ds')
      .leftJoinAndSelect('ds.organization', 'organization')
      .where('ds.id = :id', { id });

    if (organizationId) {
      query.andWhere('ds.organizationId = :organizationId', { organizationId });
    }

    const dataSource = await query.getOne();

    if (!dataSource) {
      throw new NotFoundException(`Data source ${id} not found`);
    }

    return dataSource;
  }

  async getDataSources(organizationId: string, type?: DataSourceType): Promise<DataSource[]> {
    const query = this.dataSourceRepository.createQueryBuilder('ds')
      .where('ds.organizationId = :organizationId', { organizationId });

    if (type) {
      query.andWhere('ds.type = :type', { type });
    }

    return query.orderBy('ds.createdAt', 'DESC').getMany();
  }

  async updateDataSource(
    id: string,
    updateDataSourceDto: UpdateDataSourceDto,
    organizationId: string,
  ): Promise<DataSource> {
    const dataSource = await this.getDataSource(id, organizationId);

    if (dataSource.organizationId !== organizationId) {
      throw new ForbiddenException('Not authorized to update this data source');
    }

    Object.assign(dataSource, updateDataSourceDto);
    return this.dataSourceRepository.save(dataSource);
  }

  async deleteDataSource(id: string, organizationId: string): Promise<void> {
    const dataSource = await this.getDataSource(id, organizationId);

    if (dataSource.organizationId !== organizationId) {
      throw new ForbiddenException('Not authorized to delete this data source');
    }

    // Check if used by widgets
    const widgetCount = await this.widgetRepository.count({ where: { dataSourceId: id } });
    if (widgetCount > 0) {
      throw new ConflictException(`Data source is used by ${widgetCount} widgets. Remove them first.`);
    }

    await this.dataSourceRepository.remove(dataSource);

    this.eventEmitter.emit('datasource.deleted', {
      dataSourceId: id,
      organizationId,
    });
  }

  async testDataSource(testDto: TestDataSourceDto): Promise<{ success: boolean; result: any }> {
    // This would test the actual connection
    // For now, return a mock result
    return {
      success: true,
      result: {
        message: 'Connection successful',
        schema: { tables: [] },
        latency: 50,
      },
    };
  }

  async saveDataSourceTestResult(id: string, result: any): Promise<DataSource> {
    const dataSource = await this.dataSourceRepository.findOne({ where: { id } });
    if (!dataSource) {
      throw new NotFoundException(`Data source ${id} not found`);
    }

    dataSource.lastTestedAt = new Date();
    dataSource.lastTestResult = result;
    dataSource.status = result.success ? 'active' : 'error';
    return this.dataSourceRepository.save(dataSource);
  }

  // ==================== QUERY EXECUTION ====================

  async executeQuery(dataSourceId: string, executeQueryDto: ExecuteQueryDto, organizationId: string): Promise<any> {
    const dataSource = await this.getDataSource(dataSourceId, organizationId);

    if (dataSource.organizationId !== organizationId) {
      throw new ForbiddenException('Not authorized to query this data source');
    }

    // This would execute the actual query against the data source
    // For now, return mock result
    return {
      columns: ['id', 'name', 'value'],
      rows: [
        ['1', 'Item 1', 100],
        ['2', 'Item 2', 200],
        ['3', 'Item 3', 300],
      ],
      rowCount: 3,
      executionTimeMs: 45,
      schema: { id: 'string', name: 'string', value: 'number' },
    };
  }

  async executeWidgetQuery(widget: DashboardWidget): Promise<{ data: any }> {
    if (!widget.dataSourceId) {
      throw new BadRequestException('Widget has no data source configured');
    }

    const dataSource = await this.dataSourceRepository.findOne({ where: { id: widget.dataSourceId } });
    if (!dataSource) {
      throw new NotFoundException('Data source not found');
    }

    // Build query from widget config
    const query = widget.queryConfig?.query || 'SELECT 1 as test';
    const parameters = { ...widget.queryConfig?.parameters, ...widget.dashboard?.variables };

    // Execute query (simplified)
    const result = await this.executeQuery(dataSource.id, { query, parameters }, dataSource.organizationId);

    // Apply transformations
    let data = this.transformData(result, widget.transformConfig);

    // Apply display config
    data = this.applyDisplayConfig(data, widget.displayConfig);

    return { data };
  }

  private transformData(data: any, transformConfig?: Record<string, any>): any {
    if (!transformConfig || !transformConfig.operations) return data;

    let result = data.rows || data;

    for (const op of transformConfig.operations) {
      switch (op.type) {
        case 'filter':
          result = result.filter((row: any) => this.evaluateCondition(row, op.condition));
          break;
        case 'map':
          result = result.map((row: any) => this.applyMapping(row, op.mapping));
          break;
        case 'aggregate':
          result = this.aggregateData(result, op.config);
          break;
        case 'sort':
          result = result.sort((a: any, b: any) => this.compareRows(a, b, op.field, op.order));
          break;
        case 'limit':
          result = result.slice(0, op.limit);
          break;
        case 'pivot':
          result = this.pivotData(result, op.config);
          break;
      }
    }

    return { ...data, rows: result };
  }

  private evaluateCondition(row: any, condition: any): boolean {
    // Simplified condition evaluation
    return true;
  }

  private applyMapping(row: any, mapping: Record<string, string>): any {
    const newRow = { ...row };
    for (const [target, source] of Object.entries(mapping)) {
      newRow[target] = row[source];
    }
    return newRow;
  }

  private aggregateData(data: any[], config: any): any[] {
    // Simplified aggregation
    return data;
  }

  private compareRows(a: any, b: any, field: string, order: string): number {
    const valA = a[field];
    const valB = b[field];
    const comparison = valA < valB ? -1 : valA > valB ? 1 : 0;
    return order === 'desc' ? -comparison : comparison;
  }

  private pivotData(data: any[], config: any): any[] {
    // Simplified pivot
    return data;
  }

  private applyDisplayConfig(data: any, displayConfig?: Record<string, any>): any {
    if (!displayConfig) return data;
    // Apply formatting, conditional formatting, etc.
    return data;
  }

  // ==================== SHARING ====================

  async shareDashboard(
    dashboardId: string,
    shareDto: ShareDashboardDto,
    organizationId: string,
    userId: string,
  ): Promise<DashboardShare> {
    const dashboard = await this.getDashboard(dashboardId, organizationId);

    if (dashboard.organizationId !== organizationId) {
      throw new ForbiddenException('Not authorized to share this dashboard');
    }

    // Check if already shared
    const existingShare = await this.shareRepository.findOne({
      where: {
        dashboardId,
        ...(shareDto.sharedWithUserId ? { sharedWithUserId: shareDto.sharedWithUserId } : {}),
        ...(shareDto.sharedWithOrganizationId ? { sharedWithOrganizationId: shareDto.sharedWithOrganizationId } : {}),
      },
    });

    if (existingShare) {
      throw new ConflictException('Dashboard already shared with this user/organization');
    }

    const share = this.shareRepository.create({
      ...shareDto,
      dashboardId,
      sharedById: userId,
    });

    const savedShare = await this.shareRepository.save(share);
    await this.dashboardRepository.increment({ id: dashboardId }, 'shareCount', 1);

    this.eventEmitter.emit('dashboard.shared', {
      dashboardId,
      shareId: savedShare.id,
      organizationId,
      userId,
    });

    return savedShare;
  }

  async getShares(dashboardId: string, organizationId: string): Promise<DashboardShare[]> {
    await this.getDashboard(dashboardId, organizationId);
    return this.shareRepository.find({ where: { dashboardId } });
  }

  async revokeShare(dashboardId: string, shareId: string, organizationId: string): Promise<void> {
    await this.getDashboard(dashboardId, organizationId);

    const share = await this.shareRepository.findOne({ where: { id: shareId, dashboardId } });
    if (!share) {
      throw new NotFoundException('Share not found');
    }

    await this.shareRepository.remove(share);
    await this.dashboardRepository.decrement({ id: dashboardId }, 'shareCount', 1);
  }

  // ==================== SNAPSHOTS ====================

  async createSnapshot(
    dashboardId: string,
    createSnapshotDto: CreateSnapshotDto,
    organizationId: string,
    userId: string,
  ): Promise<DashboardSnapshot> {
    const dashboard = await this.getDashboardWithWidgets(dashboardId, organizationId);

    // Refresh all widgets to get latest data
    const widgetData: Record<string, any> = {};
    for (const widget of dashboard.widgets) {
      try {
        const result = await this.executeWidgetQuery(widget);
        widgetData[widget.id] = result.data;
      } catch (error) {
        widgetData[widget.id] = { error: error.message };
      }
    }

    const snapshot = this.snapshotRepository.create({
      ...createSnapshotDto,
      dashboardId,
      layout: dashboard.layout,
      widgetData,
      filters: dashboard.filters,
      variables: dashboard.variables,
      createdById: userId,
    });

    const savedSnapshot = await this.snapshotRepository.save(snapshot);

    this.eventEmitter.emit('dashboard.snapshot.created', {
      snapshotId: savedSnapshot.id,
      dashboardId,
      organizationId,
      userId,
    });

    return savedSnapshot;
  }

  async getSnapshots(dashboardId: string, organizationId: string): Promise<DashboardSnapshot[]> {
    await this.getDashboard(dashboardId, organizationId);
    return this.snapshotRepository.find({
      where: { dashboardId },
      order: { createdAt: 'DESC' },
    });
  }

  async restoreSnapshot(snapshotId: string, organizationId: string, userId: string): Promise<AnalyticsDashboard> {
    const snapshot = await this.snapshotRepository.findOne({ where: { id: snapshotId } });
    if (!snapshot) {
      throw new NotFoundException(`Snapshot ${snapshotId} not found`);
    }

    const dashboard = await this.getDashboard(snapshot.dashboardId, organizationId);
    if (dashboard.organizationId !== organizationId) {
      throw new ForbiddenException('Not authorized to restore this dashboard');
    }

    dashboard.layout = snapshot.layout;
    dashboard.filters = snapshot.filters;
    dashboard.variables = snapshot.variables;
    return this.dashboardRepository.save(dashboard);
  }

  private async createWidgetSnapshot(widgetId: string, data: any): Promise<void> {
    const snapshot = this.widgetSnapshotRepository.create({
      widgetId,
      data,
      metadata: { timestamp: new Date() },
    });

    await this.widgetSnapshotRepository.save(snapshot);

    // Keep only last 100 snapshots per widget
    const count = await this.widgetSnapshotRepository.count({ where: { widgetId } });
    if (count > 100) {
      const oldSnapshots = await this.widgetSnapshotRepository.find({
        where: { widgetId },
        order: { createdAt: 'ASC' },
        take: count - 100,
      });
      await this.widgetSnapshotRepository.remove(oldSnapshots);
    }
  }

  // ==================== ALERTS ====================

  async createAlert(
    createAlertDto: CreateAlertDto,
    organizationId: string,
    userId: string,
  ): Promise<AnalyticsAlert> {
    const alert = this.alertRepository.create({
      ...createAlertDto,
      organizationId,
      condition: createAlertDto.condition || {},
      severity: createAlertDto.severity || AlertSeverity.WARNING,
      status: AlertStatus.ACTIVE,
      threshold: createAlertDto.threshold || {},
      metadata: createAlertDto.metadata || {},
    });

    return this.alertRepository.save(alert);
  }

  async getAlerts(organizationId: string, status?: AlertStatus, widgetId?: string): Promise<AnalyticsAlert[]> {
    const query = this.alertRepository.createQueryBuilder('alert')
      .where('alert.organizationId = :organizationId', { organizationId });

    if (status) {
      query.andWhere('alert.status = :status', { status });
    }

    if (widgetId) {
      query.andWhere('alert.widgetId = :widgetId', { widgetId });
    }

    return query.orderBy('alert.createdAt', 'DESC').getMany();
  }

  async updateAlert(alertId: string, updateAlertDto: UpdateAlertDto, organizationId: string): Promise<AnalyticsAlert> {
    const alert = await this.alertRepository.findOne({ where: { id: alertId } });

    if (!alert) {
      throw new NotFoundException(`Alert ${alertId} not found`);
    }

    if (alert.organizationId !== organizationId) {
      throw new ForbiddenException('Not authorized to update this alert');
    }

    Object.assign(alert, updateAlertDto);

    if (updateAlertDto.status === AlertStatus.ACKNOWLEDGED && !alert.acknowledgedAt) {
      alert.acknowledgedAt = new Date();
    }

    if (updateAlertDto.status === AlertStatus.RESOLVED && !alert.resolvedAt) {
      alert.resolvedAt = new Date();
    }

    return this.alertRepository.save(alert);
  }

  async deleteAlert(alertId: string, organizationId: string): Promise<void> {
    const alert = await this.alertRepository.findOne({ where: { id: alertId } });

    if (!alert) {
      throw new NotFoundException(`Alert ${alertId} not found`);
    }

    if (alert.organizationId !== organizationId) {
      throw new ForbiddenException('Not authorized to delete this alert');
    }

    await this.alertRepository.remove(alert);
  }

  private async checkWidgetAlerts(widget: DashboardWidget, data: any): Promise<void> {
    if (!widget.alertConfig?.enabled) return;

    const alerts = await this.alertRepository.find({
      where: { widgetId: widget.id, status: AlertStatus.ACTIVE },
    });

    for (const alert of alerts) {
      const triggered = this.evaluateAlertCondition(alert, data);
      if (triggered) {
        await this.triggerAlert(alert, data);
      }
    }
  }

  private evaluateAlertCondition(alert: AnalyticsAlert, data: any): boolean {
    if (!alert.condition) return false;

    // Simplified condition evaluation
    const { metric, operator, threshold } = alert.condition;
    const currentValue = data?.[metric];

    if (currentValue === undefined) return false;

    switch (operator) {
      case '>': return currentValue > threshold;
      case '>=': return currentValue >= threshold;
      case '<': return currentValue < threshold;
      case '<=': return currentValue <= threshold;
      case '==': return currentValue === threshold;
      case '!=': return currentValue !== threshold;
      default: return false;
    }
  }

  private async triggerAlert(alert: AnalyticsAlert, currentValue: any): Promise<void> {
    alert.status = AlertStatus.ACTIVE;
    alert.triggeredAt = new Date();
    alert.currentValue = currentValue;
    alert.notificationCount += 1;
    alert.lastNotifiedAt = new Date();

    await this.alertRepository.save(alert);

    // Send notifications
    await this.notificationsService.createNotification({
      type: 'analytics_alert',
      title: `Alert: ${alert.name}`,
      body: alert.description || `Alert triggered for ${alert.widgetId}`,
      userId: 'all', // Would be specific users
      action_data: { alertId: alert.id, widgetId: alert.widgetId, dashboardId: alert.dashboardId },
    });

    this.eventEmitter.emit('alert.triggered', {
      alertId: alert.id,
      widgetId: alert.widgetId,
      dashboardId: alert.dashboardId,
      severity: alert.severity,
      currentValue,
    });
  }

  // ==================== REPORT SCHEDULES ====================

  async createReportSchedule(
    createReportScheduleDto: CreateReportScheduleDto,
    organizationId: string,
    userId: string,
  ): Promise<AnalyticsReportSchedule> {
    const schedule = this.reportScheduleRepository.create({
      ...createReportScheduleDto,
      organizationId,
      createdById: userId,
      deliveryConfig: createReportScheduleDto.deliveryConfig || {},
      filters: createReportScheduleDto.filters || {},
      variables: createReportScheduleDto.variables || {},
      metadata: createReportScheduleDto.metadata || {},
      nextRunAt: this.calculateNextRun(createReportScheduleDto.frequency, createReportScheduleDto.cronExpression),
    });

    return this.reportScheduleRepository.save(schedule);
  }

  async getReportSchedules(organizationId: string, dashboardId?: string): Promise<AnalyticsReportSchedule[]> {
    const query = this.reportScheduleRepository.createQueryBuilder('schedule')
      .where('schedule.organizationId = :organizationId', { organizationId });

    if (dashboardId) {
      query.andWhere('schedule.dashboardId = :dashboardId', { dashboardId });
    }

    return query.orderBy('schedule.nextRunAt', 'ASC').getMany();
  }

  async updateReportSchedule(
    scheduleId: string,
    updateReportScheduleDto: UpdateReportScheduleDto,
    organizationId: string,
  ): Promise<AnalyticsReportSchedule> {
    const schedule = await this.reportScheduleRepository.findOne({ where: { id: scheduleId } });

    if (!schedule) {
      throw new NotFoundException(`Report schedule ${scheduleId} not found`);
    }

    if (schedule.organizationId !== organizationId) {
      throw new ForbiddenException('Not authorized to update this schedule');
    }

    Object.assign(schedule, updateReportScheduleDto);

    if (updateReportScheduleDto.frequency || updateReportScheduleDto.cronExpression) {
      schedule.nextRunAt = this.calculateNextRun(
        updateReportScheduleDto.frequency || schedule.frequency,
        updateReportScheduleDto.cronExpression || schedule.cronExpression,
      );
    }

    return this.reportScheduleRepository.save(schedule);
  }

  async deleteReportSchedule(scheduleId: string, organizationId: string): Promise<void> {
    const schedule = await this.reportScheduleRepository.findOne({ where: { id: scheduleId } });

    if (!schedule) {
      throw new NotFoundException(`Report schedule ${scheduleId} not found`);
    }

    if (schedule.organizationId !== organizationId) {
      throw new ForbiddenException('Not authorized to delete this schedule');
    }

    await this.reportScheduleRepository.remove(schedule);
  }

  private calculateNextRun(frequency: string, cronExpression?: string): Date {
    const now = new Date();
    switch (frequency) {
      case 'once': return new Date(now.getTime() + 60000);
      case 'daily': return new Date(now.getTime() + 24 * 60 * 60 * 1000);
      case 'weekly': return new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000);
      case 'monthly': return new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000);
      case 'quarterly': return new Date(now.getTime() + 90 * 24 * 60 * 60 * 1000);
      case 'cron': return cronExpression ? this.parseCronNextRun(cronExpression) : new Date(now.getTime() + 24 * 60 * 60 * 1000);
      default: return new Date(now.getTime() + 24 * 60 * 60 * 1000);
    }
  }

  private parseCronNextRun(cronExpression: string): Date {
    // Simplified - would use a cron parser library
    return new Date(Date.now() + 60 * 60 * 1000);
  }

  // ==================== EXPORTS ====================

  async createExport(
    createExportDto: CreateExportDto,
    organizationId: string,
    userId: string,
  ): Promise<AnalyticsExport> {
    const exportRecord = this.exportRepository.create({
      ...createExportDto,
      organizationId,
      userId,
      filters: createExportDto.filters || {},
      variables: createExportDto.variables || {},
      metadata: createExportDto.metadata || {},
      status: 'pending',
    });

    const savedExport = await this.exportRepository.save(exportRecord);

    // Process export asynchronously
    this.processExport(savedExport.id);

    return savedExport;
  }

  async getExports(organizationId: string, userId?: string): Promise<AnalyticsExport[]> {
    const query = this.exportRepository.createQueryBuilder('export')
      .where('export.organizationId = :organizationId', { organizationId });

    if (userId) {
      query.andWhere('export.userId = :userId', { userId });
    }

    return query.orderBy('export.createdAt', 'DESC').getMany();
  }

  private async processExport(exportId: string): Promise<void> {
    const exportRecord = await this.exportRepository.findOne({ where: { id: exportId } });
    if (!exportRecord) return;

    try {
      exportRecord.status = 'processing';
      await this.exportRepository.save(exportRecord);

      // Generate export based on format
      // This would generate actual files
      exportRecord.downloadUrl = `https://storage.example.com/exports/${exportId}.${exportRecord.format}`;
      exportRecord.expiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000);
      exportRecord.status = 'completed';

      await this.exportRepository.save(exportRecord);

      this.eventEmitter.emit('export.completed', {
        exportId,
        downloadUrl: exportRecord.downloadUrl,
      });
    } catch (error) {
      exportRecord.status = 'failed';
      exportRecord.error = { message: error.message, stack: error.stack };
      await this.exportRepository.save(exportRecord);
    }
  }

  // ==================== ANNOTATIONS ====================

  async createAnnotation(
    createAnnotationDto: CreateAnnotationDto,
    organizationId: string,
    userId: string,
  ): Promise<AnalyticsAnnotation> {
    const annotation = this.annotationRepository.create({
      ...createAnnotationDto,
      organizationId,
      createdById: userId,
      timeRange: createAnnotationDto.timeRange || {},
      tags: createAnnotationDto.tags || [],
      metadata: createAnnotationDto.metadata || {},
    });

    return this.annotationRepository.save(annotation);
  }

  async getAnnotations(organizationId: string, dashboardId?: string, widgetId?: string): Promise<AnalyticsAnnotation[]> {
    const query = this.annotationRepository.createQueryBuilder('annotation')
      .where('annotation.organizationId = :organizationId', { organizationId });

    if (dashboardId) {
      query.andWhere('annotation.dashboardId = :dashboardId', { dashboardId });
    }

    if (widgetId) {
      query.andWhere('annotation.widgetId = :widgetId', { widgetId });
    }

    return query.orderBy('annotation.createdAt', 'DESC').getMany();
  }

  async deleteAnnotation(annotationId: string, organizationId: string): Promise<void> {
    const annotation = await this.annotationRepository.findOne({ where: { id: annotationId } });

    if (!annotation) {
      throw new NotFoundException(`Annotation ${annotationId} not found`);
    }

    if (annotation.organizationId !== organizationId) {
      throw new ForbiddenException('Not authorized to delete this annotation');
    }

    await this.annotationRepository.remove(annotation);
  }

  // ==================== REAL-TIME UPDATES ====================

  registerRealTimeConnection(dashboardId: string, connection: any): void {
    if (!this.realTimeConnections.has(dashboardId)) {
      this.realTimeConnections.set(dashboardId, new Set());
    }
    this.realTimeConnections.get(dashboardId)!.add(connection);
  }

  unregisterRealTimeConnection(dashboardId: string, connection: any): void {
    const connections = this.realTimeConnections.get(dashboardId);
    if (connections) {
      connections.delete(connection);
      if (connections.size === 0) {
        this.realTimeConnections.delete(dashboardId);
      }
    }
  }

  private emitRealTimeUpdate(dashboardId: string, widgetId: string, data: any): void {
    const connections = this.realTimeConnections.get(dashboardId);
    if (connections) {
      const message = JSON.stringify({
        type: 'widget_update',
        widgetId,
        data,
        timestamp: new Date(),
      });
      for (const connection of connections) {
        try {
          connection.send(message);
        } catch (error) {
          connections.delete(connection);
        }
      }
    }
  }

  // ==================== SCHEDULED TASKS ====================

  @Cron(CronExpression.EVERY_30_SECONDS)
  async refreshRealTimeWidgets(): Promise<void> {
    const realTimeWidgets = await this.widgetRepository
      .createQueryBuilder('widget')
      .innerJoin('widget.dashboard', 'dashboard')
      .where('widget.enabled = true')
      .andWhere('widget.refreshIntervalMs <= 30000')
      .andWhere('dashboard.isPublic = true')
      .getMany();

    for (const widget of realTimeWidgets) {
      try {
        await this.refreshWidget(widget.id, widget.dashboard.organizationId);
      } catch (error) {
        this.logger.error(`Failed to refresh widget ${widget.id}: ${error.message}`);
      }
    }
  }

  @Cron(CronExpression.EVERY_MINUTE)
  async checkReportSchedules(): Promise<void> {
    const dueSchedules = await this.reportScheduleRepository.find({
      where: {
        status: 'active',
        nextRunAt: LessThanOrEqual(new Date()),
      },
    });

    for (const schedule of dueSchedules) {
      try {
        await this.generateReport(schedule);
      } catch (error) {
        this.logger.error(`Failed to generate report ${schedule.id}: ${error.message}`);
      }
    }
  }

  private async generateReport(schedule: AnalyticsReportSchedule): Promise<void> {
    schedule.lastRunAt = new Date();
    schedule.nextRunAt = this.calculateNextRun(schedule.frequency, schedule.cronExpression);
    await this.reportScheduleRepository.save(schedule);

    // Generate and deliver report
    this.eventEmitter.emit('report.generated', {
      scheduleId: schedule.id,
      dashboardId: schedule.dashboardId,
    });
  }
}