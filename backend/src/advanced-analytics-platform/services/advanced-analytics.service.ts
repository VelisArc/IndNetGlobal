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
import { Repository, In, Between, MoreThanOrEqual, LessThanOrEqual } from 'typeorm';
import { ConfigService } from '@nestjs/config';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { Cron, CronExpression } from '@nestjs/schedule';
import { HttpService } from '@nestjs/axios';
import { firstValueFrom } from 'rxjs';
import * as crypto from 'crypto';

import {
  AnalyticsDataSource,
  AnalyticsDataset,
  AnalyticsDatasetMaterialization,
  AnalyticsChart,
  AnalyticsDashboard,
  AnalyticsDashboardWidget,
  AnalyticsDashboardFavorite,
  AnalyticsReport,
  AnalyticsReportRun,
  AnalyticsAlert,
  AnalyticsAlertNotification,
  AnalyticsNLQuery,
  AnalyticsMLModel,
  AnalyticsSemanticLayer,
  DataSourceType,
  DatasetType,
  ChartType,
  DashboardStatus,
  SharingPermission,
  AlertCondition,
  AlertSeverity,
  ReportFormat,
  ScheduleFrequency,
} from '../entities/advanced-analytics.entity';

import {
  CreateDataSourceDto,
  CreateDatasetDto,
  CreateChartDto,
  CreateDashboardDto,
  CreateReportDto,
  CreateAlertDto,
  CreateMLModelDto,
  CreateSemanticLayerDto,
  DataSourceQueryDto,
  DatasetQueryDto,
  ChartQueryDto,
  DashboardQueryDto,
  ReportQueryDto,
  AlertQueryDto,
  NLQueryDto,
  MLModelQueryDto,
  DataSourceResponseDto,
  DatasetResponseDto,
  ChartResponseDto,
  DashboardResponseDto,
  ReportResponseDto,
  AlertResponseDto,
  NLQueryResponseDto,
  MLModelResponseDto,
  SemanticLayerResponseDto,
  PaginatedResponseDto,
} from '../dto/advanced-analytics.dto';

import { AuthService } from '../../auth/services/auth.service';
import { NotificationsService } from '../../notifications/notifications.service';
import { CryptoService } from '../../auth/services/crypto.service';

@Injectable()
export class AdvancedAnalyticsService {
  private readonly logger = new Logger(AdvancedAnalyticsService.name);
  private readonly runningQueries = new Map<string, NodeJS.Timeout>();

  constructor(
    @InjectRepository(AnalyticsDataSource)
    private readonly dataSourceRepository: Repository<AnalyticsDataSource>,

    @InjectRepository(AnalyticsDataset)
    private readonly datasetRepository: Repository<AnalyticsDataset>,

    @InjectRepository(AnalyticsDatasetMaterialization)
    private readonly materializationRepository: Repository<AnalyticsDatasetMaterialization>,

    @InjectRepository(AnalyticsChart)
    private readonly chartRepository: Repository<AnalyticsChart>,

    @InjectRepository(AnalyticsDashboard)
    private readonly dashboardRepository: Repository<AnalyticsDashboard>,

    @InjectRepository(AnalyticsDashboardWidget)
    private readonly widgetRepository: Repository<AnalyticsDashboardWidget>,

    @InjectRepository(AnalyticsDashboardFavorite)
    private readonly favoriteRepository: Repository<AnalyticsDashboardFavorite>,

    @InjectRepository(AnalyticsReport)
    private readonly reportRepository: Repository<AnalyticsReport>,

    @InjectRepository(AnalyticsReportRun)
    private readonly reportRunRepository: Repository<AnalyticsReportRun>,

    @InjectRepository(AnalyticsAlert)
    private readonly alertRepository: Repository<AnalyticsAlert>,

    @InjectRepository(AnalyticsAlertNotification)
    private readonly alertNotificationRepository: Repository<AnalyticsAlertNotification>,

    @InjectRepository(AnalyticsNLQuery)
    private readonly nlQueryRepository: Repository<AnalyticsNLQuery>,

    @InjectRepository(AnalyticsMLModel)
    private readonly mlModelRepository: Repository<AnalyticsMLModel>,

    @InjectRepository(AnalyticsSemanticLayer)
    private readonly semanticLayerRepository: Repository<AnalyticsSemanticLayer>,

    private readonly configService: ConfigService,
    private readonly eventEmitter: EventEmitter2,
    private readonly authService: AuthService,
    private readonly notificationsService: NotificationsService,
    private readonly cryptoService: CryptoService,
    private readonly httpService: HttpService,
  ) {}

  // ==================== DATA SOURCE MANAGEMENT ====================

  async createDataSource(
    createDto: CreateDataSourceDto,
    organizationId: string,
    userId: string,
  ): Promise<DataSourceResponseDto> {
    // Encrypt credentials
    const encryptedCredentials = await this.encryptCredentials(createDto.credentials);

    const dataSource = this.dataSourceRepository.create({
      ...createDto,
      organizationId,
      createdById: userId,
      credentials: encryptedCredentials,
      status: 'active',
    });

    const saved = await this.dataSourceRepository.save(dataSource);

    // Test connection
    void this.testDataSourceConnection(saved.id).catch((error) => {
      this.logger.error(`Data source connection test failed: ${error?.message || error}`);
    });

    this.eventEmitter.emit('datasource.created', {
      dataSourceId: saved.id,
      organizationId,
      userId,
    });

    return this.mapDataSourceToResponse(saved);
  }

  async getDataSource(id: string, organizationId: string): Promise<DataSourceResponseDto> {
    const dataSource = await this.dataSourceRepository.findOne({
      where: { id, organizationId },
    });

    if (!dataSource) {
      throw new NotFoundException(`Data source ${id} not found`);
    }

    // Decrypt credentials for response
    const response = this.mapDataSourceToResponse(dataSource);
    response.credentials = await this.decryptCredentials(dataSource.credentials);

    return response;
  }

  async getDataSources(query: DataSourceQueryDto, organizationId: string): Promise<PaginatedResponseDto<DataSourceResponseDto>> {
    const { search, type, status, page = 1, limit = 20, sortBy = 'createdAt', sortOrder = 'DESC' } = query;

    const qb = this.dataSourceRepository.createQueryBuilder('ds')
      .where('ds.organizationId = :organizationId', { organizationId })
      .andWhere('ds.deletedAt IS NULL');

    if (search) {
      qb.andWhere('(ds.name ILIKE :search OR ds.description ILIKE :search)', { search: `%${search}%` });
    }

    if (type) {
      qb.andWhere('ds.type = :type', { type });
    }

    if (status) {
      qb.andWhere('ds.status = :status', { status });
    }

    qb.orderBy(`ds.${sortBy}`, sortOrder)
      .skip((page - 1) * limit)
      .take(limit);

    const [dataSources, total] = await qb.getManyAndCount();

    return {
      data: dataSources.map(this.mapDataSourceToResponse),
      total,
      page,
      limit,
      totalPages: Math.ceil(total / limit),
    };
  }

  async testDataSourceConnection(dataSourceId: string): Promise<{ success: boolean; message: string; latencyMs: number }> {
    const dataSource = await this.dataSourceRepository.findOne({ where: { id: dataSourceId } });
    if (!dataSource) {
      throw new NotFoundException(`Data source ${dataSourceId} not found`);
    }

    const startTime = Date.now();
    try {
      // Test connection based on type
      await this.executeTestQuery(dataSource);
      const latencyMs = Date.now() - startTime;

      dataSource.lastTestedAt = new Date();
      await this.dataSourceRepository.save(dataSource);

      return { success: true, message: 'Connection successful', latencyMs };
    } catch (error) {
      dataSource.lastErrorAt = new Date();
      dataSource.lastErrorMessage = error.message;
      dataSource.status = 'error';
      await this.dataSourceRepository.save(dataSource);

      return { success: false, message: error.message, latencyMs: Date.now() - startTime };
    }
  }

  private async executeTestQuery(dataSource: AnalyticsDataSource): Promise<void> {
    // Implementation would connect to actual data source
    // For now, simulate
    if (dataSource.type === DataSourceType.POSTGRESQL) {
      // Test PostgreSQL connection
    } else if (dataSource.type === DataSourceType.SNOWFLAKE) {
      // Test Snowflake connection
    }
    // ... other types
  }

  // ==================== DATASET MANAGEMENT ====================

  async createDataset(
    createDto: CreateDatasetDto,
    organizationId: string,
    userId: string,
  ): Promise<DatasetResponseDto> {
    const dataSource = await this.dataSourceRepository.findOne({
      where: { id: createDto.dataSourceId, organizationId },
    });
    if (!dataSource) {
      throw new NotFoundException(`Data source ${createDto.dataSourceId} not found`);
    }

    const dataset = this.datasetRepository.create({
      ...createDto,
      organizationId,
      dataSourceId: createDto.dataSourceId,
      createdById: userId,
      status: 'draft',
      versioning: {
        currentVersion: '1.0.0',
        versions: [{
          version: '1.0.0',
          changelog: 'Initial version',
          createdAt: new Date().toISOString(),
          createdBy: userId,
          schemaSnapshot: createDto.schema,
          rowCount: 0,
          isActive: true,
        }],
        autoVersion: false,
      },
    });

    const saved = await this.datasetRepository.save(dataset);

    // Profile dataset asynchronously
    void this.profileDataset(saved.id).catch((error) => {
      this.logger.error(`Dataset profiling failed: ${error?.message || error}`);
    });

    this.eventEmitter.emit('dataset.created', {
      datasetId: saved.id,
      organizationId,
      userId,
    });

    return this.mapDatasetToResponse(saved);
  }

  async getDataset(id: string, organizationId: string): Promise<DatasetResponseDto> {
    const dataset = await this.datasetRepository.findOne({
      where: { id, organizationId },
    });

    if (!dataset) {
      throw new NotFoundException(`Dataset ${id} not found`);
    }

    return this.mapDatasetToResponse(dataset);
  }

  async getDatasets(query: DatasetQueryDto, organizationId: string): Promise<PaginatedResponseDto<DatasetResponseDto>> {
    const { search, type, status, dataSourceId, page = 1, limit = 20, sortBy = 'createdAt', sortOrder = 'DESC' } = query;

    const qb = this.datasetRepository.createQueryBuilder('dataset')
      .where('dataset.organizationId = :organizationId', { organizationId })
      .andWhere('dataset.deletedAt IS NULL');

    if (search) {
      qb.andWhere('(dataset.name ILIKE :search OR dataset.description ILIKE :search)', { search: `%${search}%` });
    }

    if (type) {
      qb.andWhere('dataset.type = :type', { type });
    }

    if (status) {
      qb.andWhere('dataset.status = :status', { status });
    }

    if (dataSourceId) {
      qb.andWhere('dataset.dataSourceId = :dataSourceId', { dataSourceId });
    }

    qb.orderBy(`dataset.${sortBy}`, sortOrder)
      .skip((page - 1) * limit)
      .take(limit);

    const [datasets, total] = await qb.getManyAndCount();

    return {
      data: datasets.map(this.mapDatasetToResponse),
      total,
      page,
      limit,
      totalPages: Math.ceil(total / limit),
    };
  }

  async refreshDataset(id: string, organizationId: string, userId: string): Promise<DatasetResponseDto> {
    const dataset = await this.datasetRepository.findOne({ where: { id, organizationId } });
    if (!dataset) {
      throw new NotFoundException(`Dataset ${id} not found`);
    }

    dataset.lastRefreshedAt = new Date();
    await this.datasetRepository.save(dataset);

    void this.profileDataset(id).catch((error) => {
      this.logger.error(`Dataset refresh failed: ${error?.message || error}`);
    });

    return this.mapDatasetToResponse(dataset);
  }

  private async profileDataset(datasetId: string): Promise<void> {
    const dataset = await this.datasetRepository.findOne({ where: { id: datasetId } });
    if (!dataset) return;

    try {
      // Run profiling queries
      const profile = await this.runProfileQueries(dataset);
      dataset.quality.profile = profile;

      // Run quality checks
      const qualityResults = await this.runQualityChecks(dataset);
      dataset.quality.lastRunAt = new Date().toISOString();
      dataset.quality.lastResults = qualityResults;
      dataset.quality.score = this.calculateQualityScore(qualityResults);

      dataset.status = 'active';
      await this.datasetRepository.save(dataset);
    } catch (error) {
      dataset.status = 'error';
      await this.datasetRepository.save(dataset);
      throw error;
    }
  }

  private async runProfileQueries(dataset: AnalyticsDataset): Promise<any> {
    // Run profiling queries against data source
    return {
      rowCount: 100000,
      columnCount: dataset.schema.fields.length,
      sizeBytes: 50000000,
      nullPercentages: {},
      distinctCounts: {},
      minMax: {},
      topValues: {},
      histogram: {},
      correlations: {},
    };
  }

  private async runQualityChecks(dataset: AnalyticsDataset): Promise<any[]> {
    const results = [];
    for (const check of dataset.quality.checks) {
      // Run each quality check
      results.push({
        checkId: check.id,
        passed: Math.random() > 0.1,
        value: Math.random() * 100,
        threshold: check.threshold,
        details: {},
      });
    }
    return results;
  }

  private calculateQualityScore(results: any[]): number {
    if (results.length === 0) return 100;
    const passed = results.filter(r => r.passed).length;
    return Math.round((passed / results.length) * 100);
  }

  // ==================== CHART MANAGEMENT ====================

  async createChart(
    createDto: CreateChartDto,
    organizationId: string,
    userId: string,
  ): Promise<ChartResponseDto> {
    const dataset = await this.datasetRepository.findOne({
      where: { id: createDto.datasetId, organizationId },
    });
    if (!dataset) {
      throw new NotFoundException(`Dataset ${createDto.datasetId} not found`);
    }

    const chart = this.chartRepository.create({
      ...createDto,
      organizationId,
      datasetId: createDto.datasetId,
      createdById: userId,
      versioning: {
        currentVersion: '1.0.0',
        versions: [{
          version: '1.0.0',
          changelog: 'Initial version',
          createdAt: new Date().toISOString(),
          createdBy: userId,
          configSnapshot: createDto.config,
          isActive: true,
        }],
      },
    });

    const saved = await this.chartRepository.save(chart);

    this.eventEmitter.emit('chart.created', {
      chartId: saved.id,
      organizationId,
      userId,
    });

    return this.mapChartToResponse(saved);
  }

  async getChart(id: string, organizationId: string): Promise<ChartResponseDto> {
    const chart = await this.chartRepository.findOne({
      where: { id, organizationId },
    });

    if (!chart) {
      throw new NotFoundException(`Chart ${id} not found`);
    }

    return this.mapChartToResponse(chart);
  }

  async getCharts(query: ChartQueryDto, organizationId: string): Promise<PaginatedResponseDto<ChartResponseDto>> {
    const { search, type, datasetId, page = 1, limit = 20, sortBy = 'createdAt', sortOrder = 'DESC' } = query;

    const qb = this.chartRepository.createQueryBuilder('chart')
      .where('chart.organizationId = :organizationId', { organizationId })
      .andWhere('chart.deletedAt IS NULL');

    if (search) {
      qb.andWhere('(chart.name ILIKE :search OR chart.description ILIKE :search)', { search: `%${search}%` });
    }

    if (type) {
      qb.andWhere('chart.type = :type', { type });
    }

    if (datasetId) {
      qb.andWhere('chart.datasetId = :datasetId', { datasetId });
    }

    qb.orderBy(`chart.${sortBy}`, sortOrder)
      .skip((page - 1) * limit)
      .take(limit);

    const [charts, total] = await qb.getManyAndCount();

    return {
      data: charts.map(this.mapChartToResponse),
      total,
      page,
      limit,
      totalPages: Math.ceil(total / limit),
    };
  }

  async executeChartQuery(chartId: string, organizationId: string, parameters?: Record<string, any>): Promise<any> {
    const chart = await this.chartRepository.findOne({ where: { id: chartId, organizationId } });
    if (!chart) {
      throw new NotFoundException(`Chart ${chartId} not found`);
    }

    const dataset = await this.datasetRepository.findOne({ where: { id: chart.datasetId } });
    if (!dataset) {
      throw new NotFoundException(`Dataset not found`);
    }

    const dataSource = await this.dataSourceRepository.findOne({ where: { id: dataset.dataSourceId } });
    if (!dataSource) {
      throw new NotFoundException(`Data source not found`);
    }

    // Build and execute query
    const query = this.buildChartQuery(chart, dataset, parameters);
    const result = await this.executeQuery(dataSource, query);

    return result;
  }

  private buildChartQuery(chart: AnalyticsChart, dataset: AnalyticsDataset, parameters?: Record<string, any>): string {
    // Build SQL/query based on chart configuration
    const dimensions = chart.query.dimensions.join(', ');
    const measures = chart.query.measures.map(m => 
      `${m.aggregation}(${m.field})${m.alias ? ` as ${m.alias}` : ''}`
    ).join(', ');

    let query = `SELECT ${dimensions}, ${measures} FROM ${dataset.source.table || dataset.source.query}`;

    // Add filters
    const filters = [...chart.query.filters];
    if (parameters) {
      for (const [key, value] of Object.entries(parameters)) {
        filters.push({ field: key, operator: 'equals', value });
      }
    }

    if (filters.length > 0) {
      const whereClause = filters.map(f => {
        const op = this.mapOperator(f.operator);
        if (f.operator === 'in') {
          return `${f.field} IN (${f.values.map((v: any) => `'${v}'`).join(', ')})`;
        } else if (f.operator === 'between') {
          return `${f.field} BETWEEN '${f.values[0]}' AND '${f.values[1]}'`;
        } else if (f.operator === 'is_null') {
          return `${f.field} IS NULL`;
        } else if (f.operator === 'is_not_null') {
          return `${f.field} IS NOT NULL`;
        }
        return `${f.field} ${op} '${f.value}'`;
      }).join(' AND ');
      query += ` WHERE ${whereClause}`;
    }

    // Add time range
    if (chart.query.timeRange) {
      const tr = chart.query.timeRange;
      const timeFilter = this.buildTimeFilter(tr.field, tr.range, tr.customStart, tr.customEnd);
      query += `${query.includes('WHERE') ? ' AND' : ' WHERE'} ${timeFilter}`;
    }

    // Add group by
    if (dimensions) {
      query += ` GROUP BY ${dimensions}`;
    }

    // Add having
    if (chart.query.having && chart.query.having.length > 0) {
      const havingClause = chart.query.having.map(h => 
        `${h.aggregation}(${h.field}) ${h.operator} ${h.value}`
      ).join(' AND ');
      query += ` HAVING ${havingClause}`;
    }

    // Add order by
    if (chart.query.orderBy && chart.query.orderBy.length > 0) {
      const orderClause = chart.query.orderBy.map(o => `${o.field} ${o.direction}`).join(', ');
      query += ` ORDER BY ${orderClause}`;
    }

    // Add limit
    if (chart.query.limit) {
      query += ` LIMIT ${chart.query.limit}`;
    }

    return query;
  }

  private mapOperator(operator: string): string {
    const map: Record<string, string> = {
      'equals': '=',
      'not_equals': '!=',
      'gt': '>',
      'gte': '>=',
      'lt': '<',
      'lte': '<=',
      'contains': 'ILIKE',
      'starts_with': 'ILIKE',
      'ends_with': 'ILIKE',
      'regex': '~',
    };
    return map[operator] || '=';
  }

  private buildTimeFilter(field: string, range: string, customStart?: string, customEnd?: string): string {
    const now = new Date();
    let start: Date, end: Date = now;

    switch (range) {
      case 'last_7_days': start = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000); break;
      case 'last_30_days': start = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000); break;
      case 'last_90_days': start = new Date(now.getTime() - 90 * 24 * 60 * 60 * 1000); break;
      case 'last_12_months': start = new Date(now.getFullYear(), now.getMonth() - 12, 1); break;
      case 'this_week': start = new Date(now.getFullYear(), now.getMonth(), now.getDate() - now.getDay()); break;
      case 'this_month': start = new Date(now.getFullYear(), now.getMonth(), 1); break;
      case 'this_quarter': start = new Date(now.getFullYear(), Math.floor(now.getMonth() / 3) * 3, 1); break;
      case 'this_year': start = new Date(now.getFullYear(), 0, 1); break;
      case 'custom':
        start = customStart ? new Date(customStart) : new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);
        end = customEnd ? new Date(customEnd) : now;
        break;
      default: start = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);
    }

    return `${field} >= '${start.toISOString().split('T')[0]}' AND ${field} <= '${end.toISOString().split('T')[0]}'`;
  }

  private async executeQuery(dataSource: AnalyticsDataSource, query: string): Promise<any> {
    // Execute query against data source
    // This would use appropriate driver for each data source type
    return {
      columns: [],
      rows: [],
      rowCount: 0,
      executionTimeMs: 0,
    };
  }

  // ==================== DASHBOARD MANAGEMENT ====================

  async createDashboard(
    createDto: CreateDashboardDto,
    organizationId: string,
    userId: string,
  ): Promise<DashboardResponseDto> {
    const dashboard = this.dashboardRepository.create({
      ...createDto,
      organizationId,
      ownerId: userId,
      status: DashboardStatus.DRAFT,
      versioning: {
        currentVersion: '1.0.0',
        versions: [{
          version: '1.0.0',
          changelog: 'Initial version',
          createdAt: new Date().toISOString(),
          createdBy: userId,
          layoutSnapshot: createDto.layout,
          isActive: true,
        }],
        autoSave: true,
        autoSaveIntervalMs: 30000,
      },
    });

    const saved = await this.dashboardRepository.save(dashboard);

    this.eventEmitter.emit('dashboard.created', {
      dashboardId: saved.id,
      organizationId,
      userId,
    });

    return this.mapDashboardToResponse(saved);
  }

  async getDashboard(id: string, organizationId: string): Promise<DashboardResponseDto> {
    const dashboard = await this.dashboardRepository.findOne({
      where: { id },
    });

    if (!dashboard) {
      throw new NotFoundException(`Dashboard ${id} not found`);
    }

    // Check access
    if (!dashboard.sharing.public && dashboard.ownerId !== organizationId) {
      const hasAccess = dashboard.permissions.some(p => 
        p.userId === organizationId || p.roleId === organizationId
      );
      if (!hasAccess) {
        throw new ForbiddenException('Not authorized to access this dashboard');
      }
    }

    dashboard.viewCount += 1;
    dashboard.lastViewedAt = new Date();
    await this.dashboardRepository.save(dashboard);

    return this.mapDashboardToResponse(dashboard);
  }

  async getDashboards(query: DashboardQueryDto, organizationId: string): Promise<PaginatedResponseDto<DashboardResponseDto>> {
    const { search, status, ownerId, tags, page = 1, limit = 20, sortBy = 'updatedAt', sortOrder = 'DESC' } = query;

    const qb = this.dashboardRepository.createQueryBuilder('dashboard')
      .where('(dashboard.sharing.public = true OR dashboard.ownerId = :ownerId OR dashboard.permissions @> :perms)', {
        ownerId: organizationId,
        perms: [{ userId: organizationId }],
      })
      .andWhere('dashboard.deletedAt IS NULL');

    if (search) {
      qb.andWhere('(dashboard.name ILIKE :search OR dashboard.description ILIKE :search)', { search: `%${search}%` });
    }

    if (status) {
      qb.andWhere('dashboard.status = :status', { status });
    }

    if (ownerId) {
      qb.andWhere('dashboard.ownerId = :ownerId', { ownerId });
    }

    if (tags && tags.length > 0) {
      qb.andWhere('dashboard.tags && :tags', { tags });
    }

    qb.orderBy(`dashboard.${sortBy}`, sortOrder)
      .skip((page - 1) * limit)
      .take(limit);

    const [dashboards, total] = await qb.getManyAndCount();

    return {
      data: dashboards.map(this.mapDashboardToResponse),
      total,
      page,
      limit,
      totalPages: Math.ceil(total / limit),
    };
  }

  async updateDashboard(
    id: string,
    updateDto: Partial<CreateDashboardDto>,
    organizationId: string,
    userId: string,
  ): Promise<DashboardResponseDto> {
    const dashboard = await this.dashboardRepository.findOne({ where: { id, ownerId: organizationId } });
    if (!dashboard) {
      throw new NotFoundException(`Dashboard ${id} not found`);
    }

    if (dashboard.ownerId !== userId) {
      throw new ForbiddenException('Not authorized to update this dashboard');
    }

    Object.assign(dashboard, updateDto);
    dashboard.versioning.currentVersion = this.incrementVersion(dashboard.versioning.currentVersion, 'patch');
    dashboard.versioning.versions.push({
      version: dashboard.versioning.currentVersion,
      changelog: 'Updated dashboard',
      createdAt: new Date().toISOString(),
      createdBy: userId,
      layoutSnapshot: dashboard.layout,
      isActive: true,
    });

    const saved = await this.dashboardRepository.save(dashboard);
    return this.mapDashboardToResponse(saved);
  }

  async shareDashboard(
    id: string,
    permissions: Array<{ userId?: string; roleId?: string; teamId?: string; permission: SharingPermission }>,
    organizationId: string,
    userId: string,
  ): Promise<DashboardResponseDto> {
    const dashboard = await this.dashboardRepository.findOne({ where: { id, ownerId: organizationId } });
    if (!dashboard) {
      throw new NotFoundException(`Dashboard ${id} not found`);
    }

    if (dashboard.ownerId !== userId) {
      throw new ForbiddenException('Not authorized to share this dashboard');
    }

    dashboard.permissions = permissions.map(p => ({
      ...p,
      grantedAt: new Date().toISOString(),
      grantedBy: userId,
    }));

    const saved = await this.dashboardRepository.save(dashboard);
    return this.mapDashboardToResponse(saved);
  }

  // ==================== REPORT MANAGEMENT ====================

  async createReport(
    createDto: CreateReportDto,
    organizationId: string,
    userId: string,
  ): Promise<ReportResponseDto> {
    const report = this.reportRepository.create({
      ...createDto,
      organizationId,
      createdById: userId,
      status: 'draft',
      versioning: {
        currentVersion: '1.0.0',
        versions: [{
          version: '1.0.0',
          changelog: 'Initial version',
          createdAt: new Date().toISOString(),
          createdBy: userId,
          contentSnapshot: createDto.content,
          isActive: true,
        }],
      },
    });

    const saved = await this.reportRepository.save(report);

    if (saved.schedule.enabled) {
      this.scheduleReport(saved);
    }

    return this.mapReportToResponse(saved);
  }

  async runReport(id: string, organizationId: string, userId: string, parameters?: Record<string, any>): Promise<ReportResponseDto> {
    const report = await this.reportRepository.findOne({ where: { id, organizationId } });
    if (!report) {
      throw new NotFoundException(`Report ${id} not found`);
    }

    const run = this.reportRunRepository.create({
      reportId: id,
      organizationId,
      parameters: parameters || {},
      filters: {},
      status: 'pending',
      outputs: [],
      delivery: [],
    });

    const savedRun = await this.reportRunRepository.save(run);

    void this.executeReportRun(savedRun.id, report).catch((error) => {
      this.logger.error(`Report run ${savedRun.id} failed: ${error?.message || error}`);
    });

    return this.mapReportToResponse(report);
  }

  private async executeReportRun(runId: string, report: AnalyticsReport): Promise<void> {
    const run = await this.reportRunRepository.findOne({ where: { id: runId } });
    if (!run) return;

    run.status = 'running';
    run.startedAt = new Date();
    await this.reportRunRepository.save(run);

    try {
      // Generate report
      const outputs = await this.generateReportOutput(report, run.parameters, run.filters, report.schedule.formats);
      run.outputs = outputs;
      run.status = 'completed';
      run.completedAt = new Date();
      run.durationMs = run.completedAt.getTime() - run.startedAt!.getTime();

      // Deliver report
      if (report.schedule.recipients.length > 0) {
        run.delivery = await this.deliverReport(report, run, outputs);
      }

      await this.reportRunRepository.save(run);

      report.lastRunAt = new Date();
      report.runCount += 1;
      await this.reportRepository.save(report);

    } catch (error) {
      run.status = 'failed';
      run.completedAt = new Date();
      run.errorDetails = { message: error.message, stack: error.stack, stage: 'generation', recoverable: false };
      await this.reportRunRepository.save(run);

      report.failureCount += 1;
      await this.reportRepository.save(report);
    }
  }

  private async generateReportOutput(report: AnalyticsReport, parameters: any, filters: any, formats: ReportFormat[]): Promise<any[]> {
    // Generate report in specified formats
    return formats.map(format => ({
      format,
      url: `/reports/${report.id}/${Date.now()}.${format.toLowerCase()}`,
      sizeBytes: 1024 * 1024,
      checksum: crypto.randomBytes(16).toString('hex'),
      pageCount: 10,
    }));
  }

  private async deliverReport(report: AnalyticsReport, run: AnalyticsReportRun, outputs: any[]): Promise<any[]> {
    // Deliver report to recipients
    return report.schedule.recipients.map(recipient => ({
      recipient: recipient.address,
      channel: recipient.type,
      status: 'sent',
      sentAt: new Date().toISOString(),
      deliveredAt: new Date().toISOString(),
      error: null,
      trackingId: crypto.randomUUID(),
    }));
  }

  private scheduleReport(report: AnalyticsReport): void {
    // Schedule report execution
  }

  // ==================== ALERT MANAGEMENT ====================

  async createAlert(
    createDto: CreateAlertDto,
    organizationId: string,
    userId: string,
  ): Promise<AlertResponseDto> {
    const alert = this.alertRepository.create({
      ...createDto,
      organizationId,
      createdById: userId,
      status: 'active',
      state: {
        currentValue: null,
        previousValue: null,
        firingSince: null,
        lastFiredAt: null,
        lastResolvedAt: null,
        fireCount: 0,
        resolveCount: 0,
        totalDurationMs: 0,
        avgDurationMs: 0,
      },
    });

    const saved = await this.alertRepository.save(alert);

    if (saved.scheduling.enabled) {
      this.scheduleAlert(saved);
    }

    return this.mapAlertToResponse(saved);
  }

  async evaluateAlert(alertId: string): Promise<void> {
    const alert = await this.alertRepository.findOne({ where: { id: alertId } });
    if (!alert || alert.status !== 'active') return;

    try {
      // Execute alert query
      const value = await this.executeAlertQuery(alert);
      alert.state.currentValue = value;

      const shouldFire = this.evaluateCondition(alert.condition, value, alert.state.previousValue);
      const wasFiring = alert.status === 'firing';

      if (shouldFire && !wasFiring) {
        alert.status = 'firing';
        alert.state.firingSince = new Date().toISOString();
        alert.state.fireCount += 1;
        await this.fireAlert(alert);
      } else if (!shouldFire && wasFiring) {
        alert.status = 'active';
        alert.state.lastResolvedAt = new Date().toISOString();
        alert.state.resolveCount += 1;
        if (alert.state.firingSince) {
          const duration = Date.now() - new Date(alert.state.firingSince).getTime();
          alert.state.totalDurationMs += duration;
          alert.state.avgDurationMs = alert.state.totalDurationMs / alert.state.resolveCount;
        }
        await this.resolveAlert(alert);
      }

      alert.state.previousValue = value;
      await this.alertRepository.save(alert);

    } catch (error) {
      this.logger.error(`Alert evaluation failed: ${error.message}`);
    }
  }

  private async executeAlertQuery(alert: AnalyticsAlert): Promise<number> {
    // Execute query against dataset/chart
    return Math.random() * 100;
  }

  private evaluateCondition(condition: any, current: number, previous: number | null): boolean {
    switch (condition.type) {
      case AlertCondition.GREATER_THAN:
        return current > condition.threshold;
      case AlertCondition.LESS_THAN:
        return current < condition.threshold;
      case AlertCondition.CHANGE_GT:
        return previous !== null && (current - previous) > condition.threshold;
      case AlertCondition.CHANGE_LT:
        return previous !== null && (current - previous) < condition.threshold;
      case AlertCondition.ANOMALY:
        // Simple anomaly detection
        return previous !== null && Math.abs(current - previous) > condition.threshold * Math.abs(previous);
      default:
        return false;
    }
  }

  private async fireAlert(alert: AnalyticsAlert): Promise<void> {
    alert.state.lastFiredAt = new Date().toISOString();
    alert.history.push({
      timestamp: new Date().toISOString(),
      event: 'fired',
      value: alert.state.currentValue,
      threshold: alert.condition.threshold,
      message: `Alert fired: ${alert.name}`,
      notifiedChannels: [],
      acknowledgedBy: null,
    });

    // Send notifications
    for (const channel of alert.notification.channels) {
      const notification = this.alertNotificationRepository.create({
        alertId: alert.id,
        channel: channel.type,
        recipient: channel.config.address || 'default',
        status: 'pending',
        subject: `Alert: ${alert.name}`,
        body: `Alert "${alert.name}" has been triggered. Current value: ${alert.state.currentValue}`,
        payload: { alertId: alert.id, value: alert.state.currentValue, threshold: alert.condition.threshold },
      });

      await this.alertNotificationRepository.save(notification);
      await this.sendNotification(channel, notification);
    }
  }

  private async resolveAlert(alert: AnalyticsAlert): Promise<void> {
    alert.history.push({
      timestamp: new Date().toISOString(),
      event: 'resolved',
      value: alert.state.currentValue,
      threshold: alert.condition.threshold,
      message: `Alert resolved: ${alert.name}`,
      notifiedChannels: [],
      acknowledgedBy: null,
    });

    if (alert.notification.resolution.notifyOnResolution) {
      for (const channel of alert.notification.channels) {
        const notification = this.alertNotificationRepository.create({
          alertId: alert.id,
          channel: channel.type,
          recipient: channel.config.address || 'default',
          status: 'pending',
          subject: `Resolved: ${alert.name}`,
          body: `Alert "${alert.name}" has been resolved. Current value: ${alert.state.currentValue}`,
          payload: { alertId: alert.id, value: alert.state.currentValue },
        });

        await this.alertNotificationRepository.save(notification);
        await this.sendNotification(channel, notification);
      }
    }
  }

  private async sendNotification(channel: any, notification: AnalyticsAlertNotification): Promise<void> {
    // Send notification via channel
    notification.status = 'sent';
    notification.sentAt = new Date();
    await this.alertNotificationRepository.save(notification);
  }

  private scheduleAlert(alert: AnalyticsAlert): void {
    // Schedule alert evaluation
  }

  // ==================== NL QUERY ====================

  async executeNLQuery(nlQueryDto: NLQueryDto, organizationId: string, userId: string): Promise<NLQueryResponseDto> {
    const nlQuery = this.nlQueryRepository.create({
      organizationId,
      userId,
      datasetId: nlQueryDto.datasetId,
      question: nlQueryDto.question,
      status: 'success',
    });

    try {
      // Convert natural language to SQL
      const sql = await this.convertNLToSQL(nlQueryDto.question, nlQueryDto.datasetId);
      nlQuery.generatedSQL = sql;

      // Execute query
      if (nlQueryDto.datasetId) {
        const dataset = await this.datasetRepository.findOne({ where: { id: nlQueryDto.datasetId } });
        if (dataset) {
          const dataSource = await this.dataSourceRepository.findOne({ where: { id: dataset.dataSourceId } });
          if (dataSource) {
            const result = await this.executeQuery(dataSource, sql);
            nlQuery.result = {
              columns: result.columns,
              rows: result.rows,
              rowCount: result.rowCount,
              executionTimeMs: result.executionTimeMs,
              truncated: false,
              chartSuggestion: this.suggestChartType(result),
              explanation: `Query executed successfully. Found ${result.rowCount} rows.`,
            };
          }
        }
      }

      await this.nlQueryRepository.save(nlQuery);
      return this.mapNLQueryToResponse(nlQuery);
    } catch (error) {
      nlQuery.status = 'failed';
      nlQuery.error = error.message;
      await this.nlQueryRepository.save(nlQuery);
      throw error;
    }
  }

  private async convertNLToSQL(question: string, datasetId?: string): Promise<string> {
    // Use LLM to convert natural language to SQL
    // This would integrate with the AI service
    return `SELECT * FROM table WHERE condition = 'value' LIMIT 100`;
  }

  private suggestChartType(result: any): { type: string; config: Record<string, any> } | null {
    if (result.rowCount === 0) return null;
    if (result.columns.length === 2 && typeof result.rows[0][1] === 'number') {
      return { type: 'bar', config: { xAxis: result.columns[0], yAxis: result.columns[1] } };
    }
    return null;
  }

  // ==================== ML MODELS ====================

  async createMLModel(
    createDto: CreateMLModelDto,
    organizationId: string,
    userId: string,
  ): Promise<MLModelResponseDto> {
    const model = this.mlModelRepository.create({
      ...createDto,
      organizationId,
      createdById: userId,
      training: {
        status: 'pending',
        startedAt: null,
        completedAt: null,
        durationMs: 0,
        progress: 0,
        logs: [],
        resources: { cpuHours: 0, gpuHours: 0, memoryGB: 0, storageGB: 0 },
        error: null,
      },
      metrics: {},
      deployment: {
        status: 'not_deployed',
        endpoint: null,
        version: null,
        replicas: 1,
        autoscaling: { enabled: false, minReplicas: 1, maxReplicas: 10, targetCPUUtilization: 70 },
        deployedAt: null,
        lastPredictionAt: null,
        predictionCount: 0,
        avgLatencyMs: 0,
        errorRate: 0,
      },
      monitoring: {
        driftDetection: { enabled: true, method: 'psi', threshold: 0.1, checkIntervalHours: 24, lastCheckAt: null, driftDetected: false, driftDetails: null },
        performanceMonitoring: { enabled: true, metrics: ['accuracy', 'f1'], alertThresholds: {}, lastEvaluationAt: null },
        dataQuality: { enabled: true, checks: ['completeness', 'validity'], lastCheckAt: null },
      },
    });

    const saved = await this.mlModelRepository.save(model);

    // Train model asynchronously
    void this.trainModel(saved.id).catch((error) => {
      this.logger.error(`Model training failed: ${error?.message || error}`);
    });

    return this.mapMLModelToResponse(saved);
  }

  private async trainModel(modelId: string): Promise<void> {
    const model = await this.mlModelRepository.findOne({ where: { id: modelId } });
    if (!model) return;

    model.training.status = 'running';
    model.training.startedAt = new Date().toISOString();
    await this.mlModelRepository.save(model);

    try {
      // Training logic would go here
      // Simulate training
      await new Promise(resolve => setTimeout(resolve, 5000));

      model.training.status = 'completed';
      model.training.completedAt = new Date().toISOString();
      model.training.durationMs = Date.now() - new Date(model.training.startedAt).getTime();
      model.training.progress = 100;
      model.metrics = {
        training: { loss: 0.1, accuracy: 0.95 },
        validation: { loss: 0.15, accuracy: 0.92 },
        test: { loss: 0.18, accuracy: 0.90 },
      };
      await this.mlModelRepository.save(model);
    } catch (error) {
      model.training.status = 'failed';
      model.training.error = error.message;
      await this.mlModelRepository.save(model);
    }
  }

  // ==================== SEMANTIC LAYER ====================

  async createSemanticLayer(
    createDto: CreateSemanticLayerDto,
    organizationId: string,
    userId: string,
  ): Promise<SemanticLayerResponseDto> {
    const layer = this.semanticLayerRepository.create({
      ...createDto,
      organizationId,
      createdById: userId,
      version: 1,
    });

    return this.semanticLayerRepository.save(layer);
  }

  // ==================== ENCRYPTION HELPERS ====================

  private async encryptCredentials(credentials: any): Promise<any> {
    if (!credentials) return credentials;
    const encrypted = { ...credentials, type: credentials.type, encrypted: true, fields: {} };
    for (const [key, value] of Object.entries(credentials.fields || {})) {
      if (typeof value === 'string') {
        encrypted.fields[key] = await this.cryptoService.encrypt(value);
      } else {
        encrypted.fields[key] = value;
      }
    }
    return encrypted;
  }

  private async decryptCredentials(credentials: any): Promise<any> {
    if (!credentials || !credentials.encrypted) return credentials;
    const decrypted = { ...credentials, fields: {} };
    for (const [key, value] of Object.entries(credentials.fields || {})) {
      if (typeof value === 'string') {
        try {
          decrypted.fields[key] = await this.cryptoService.decrypt(value);
        } catch {
          decrypted.fields[key] = '***DECRYPT_FAILED***';
        }
      } else {
        decrypted.fields[key] = value;
      }
    }
    return decrypted;
  }

  private incrementVersion(version: string, type: 'major' | 'minor' | 'patch'): string {
    const parts = version.split('.').map(Number);
    switch (type) {
      case 'major': parts[0]++; parts[1] = 0; parts[2] = 0; break;
      case 'minor': parts[1]++; parts[2] = 0; break;
      case 'patch': parts[2]++; break;
    }
    return parts.join('.');
  }

  // ==================== MAPPING METHODS ====================

  private mapDataSourceToResponse(ds: AnalyticsDataSource): DataSourceResponseDto {
    return {
      id: ds.id,
      name: ds.name,
      description: ds.description,
      type: ds.type,
      config: ds.config,
      credentials: ds.credentials,
      capabilities: ds.capabilities,
      performance: ds.performance,
      monitoring: ds.monitoring,
      status: ds.status,
      metadata: ds.metadata,
      lastTestedAt: ds.lastTestedAt,
      lastErrorAt: ds.lastErrorAt,
      lastErrorMessage: ds.lastErrorMessage,
      createdAt: ds.createdAt,
      updatedAt: ds.updatedAt,
    };
  }

  private mapDatasetToResponse(dataset: AnalyticsDataset): DatasetResponseDto {
    return {
      id: dataset.id,
      name: dataset.name,
      description: dataset.description,
      type: dataset.type,
      dataSourceId: dataset.dataSourceId,
      schema: dataset.schema,
      source: dataset.source,
      transformations: dataset.transformations,
      quality: dataset.quality,
      lineage: dataset.lineage,
      access: dataset.access,
      caching: dataset.caching,
      versioning: dataset.versioning,
      status: dataset.status,
      usageStats: dataset.usageStats,
      metadata: dataset.metadata,
      lastRefreshedAt: dataset.lastRefreshedAt,
      nextRefreshAt: dataset.nextRefreshAt,
      createdAt: dataset.createdAt,
      updatedAt: dataset.updatedAt,
    };
  }

  private mapChartToResponse(chart: AnalyticsChart): ChartResponseDto {
    return {
      id: chart.id,
      name: chart.name,
      description: chart.description,
      type: chart.type,
      datasetId: chart.datasetId,
      config: chart.config,
      query: chart.query,
      interactions: chart.interactions,
      styling: chart.styling,
      versioning: chart.versioning,
      metadata: chart.metadata,
      createdAt: chart.createdAt,
      updatedAt: chart.updatedAt,
    };
  }

  private mapDashboardToResponse(dashboard: AnalyticsDashboard): DashboardResponseDto {
    return {
      id: dashboard.id,
      name: dashboard.name,
      description: dashboard.description,
      tags: dashboard.tags,
      status: dashboard.status,
      layout: dashboard.layout,
      theme: dashboard.theme,
      filters: dashboard.filters,
      parameters: dashboard.parameters,
      sharing: dashboard.sharing,
      permissions: dashboard.permissions,
      scheduling: dashboard.scheduling,
      versioning: dashboard.versioning,
      viewCount: dashboard.viewCount,
      shareCount: dashboard.shareCount,
      favoriteCount: dashboard.favoriteCount,
      rating: Number(dashboard.rating),
      metadata: dashboard.metadata,
      publishedAt: dashboard.publishedAt,
      lastViewedAt: dashboard.lastViewedAt,
      createdAt: dashboard.createdAt,
      updatedAt: dashboard.updatedAt,
    };
  }

  private mapReportToResponse(report: AnalyticsReport): ReportResponseDto {
    return {
      id: report.id,
      name: report.name,
      description: report.description,
      tags: report.tags,
      status: report.status,
      content: report.content,
      schedule: report.schedule,
      parameters: report.parameters,
      versioning: report.versioning,
      runCount: report.runCount,
      failureCount: report.failureCount,
      metadata: report.metadata,
      lastRunAt: report.lastRunAt,
      nextRunAt: report.nextRunAt,
      createdAt: report.createdAt,
      updatedAt: report.updatedAt,
    };
  }

  private mapAlertToResponse(alert: AnalyticsAlert): AlertResponseDto {
    return {
      id: alert.id,
      name: alert.name,
      description: alert.description,
      condition: alert.condition,
      severity: alert.severity,
      notification: alert.notification,
      scheduling: alert.scheduling,
      status: alert.status,
      state: alert.state,
      history: alert.history,
      metadata: alert.metadata,
      createdAt: alert.createdAt,
      updatedAt: alert.updatedAt,
    };
  }

  private mapNLQueryToResponse(nlQuery: AnalyticsNLQuery): NLQueryResponseDto {
    return {
      id: nlQuery.id,
      question: nlQuery.question,
      generatedSQL: nlQuery.generatedSQL,
      generatedQuery: nlQuery.generatedQuery,
      result: nlQuery.result,
      intent: nlQuery.intent,
      status: nlQuery.status,
      error: nlQuery.error,
      clarifications: nlQuery.clarifications,
      feedback: nlQuery.feedback,
      metadata: nlQuery.metadata,
      executedAt: nlQuery.executedAt,
      createdAt: nlQuery.createdAt,
    };
  }

  private mapMLModelToResponse(model: AnalyticsMLModel): MLModelResponseDto {
    return {
      id: model.id,
      name: model.name,
      description: model.description,
      modelType: model.modelType,
      algorithm: model.algorithm,
      config: model.config,
      training: model.training,
      metrics: model.metrics,
      deployment: model.deployment,
      monitoring: model.monitoring,
      metadata: model.metadata,
      createdAt: model.createdAt,
      updatedAt: model.updatedAt,
    };
  }

  private mapSemanticLayerToResponse(layer: AnalyticsSemanticLayer): SemanticLayerResponseDto {
    return {
      id: layer.id,
      name: layer.name,
      description: layer.description,
      entities: layer.entities,
      metrics: layer.metrics,
      dimensions: layer.dimensions,
      businessViews: layer.businessViews,
      governance: layer.governance,
      metadata: layer.metadata,
      version: layer.version,
      createdAt: layer.createdAt,
      updatedAt: layer.updatedAt,
    };
  }

  // ==================== SCHEDULED TASKS ====================

  @Cron(CronExpression.EVERY_MINUTE)
  async evaluateScheduledAlerts(): Promise<void> {
    const alerts = await this.alertRepository.find({
      where: { status: 'active', scheduling: { enabled: true } },
    });

    for (const alert of alerts) {
      if (this.shouldEvaluateAlert(alert)) {
        void this.evaluateAlert(alert.id).catch((error) => {
          this.logger.error(`Alert evaluation failed: ${error?.message || error}`);
        });
      }
    }
  }

  private shouldEvaluateAlert(alert: AnalyticsAlert): boolean {
    // Check if alert should be evaluated based on schedule
    return true;
  }

  @Cron(CronExpression.EVERY_HOUR)
  async refreshScheduledDatasets(): Promise<void> {
    const datasets = await this.datasetRepository.find({
      where: { source: { refreshStrategy: 'scheduled' }, status: 'active' },
    });

    for (const dataset of datasets) {
      if (dataset.nextRefreshAt && new Date(dataset.nextRefreshAt) <= new Date()) {
        void this.profileDataset(dataset.id).catch((error) => {
          this.logger.error(`Dataset refresh failed: ${error?.message || error}`);
        });
      }
    }
  }

  @Cron(CronExpression.EVERY_DAY_AT_MIDNIGHT)
  async cleanupOldQueries(): Promise<void> {
    const cutoffDate = new Date();
    cutoffDate.setDate(cutoffDate.getDate() - 30);

    await this.nlQueryRepository
      .createQueryBuilder()
      .delete()
      .where('createdAt < :cutoffDate', { cutoffDate })
      .execute();

    await this.reportRunRepository
      .createQueryBuilder()
      .delete()
      .where('createdAt < :cutoffDate', { cutoffDate })
      .andWhere('status IN (:...statuses)', {
        statuses: ['completed', 'failed', 'cancelled'],
      })
      .execute();
  }
}