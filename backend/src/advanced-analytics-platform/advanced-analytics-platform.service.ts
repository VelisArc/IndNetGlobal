import {
  Injectable,
  Logger,
  BadRequestException,
  NotFoundException,
  ForbiddenException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, In, LessThan, MoreThan, Between, IsNull, Not } from 'typeorm';
import { Cron, CronExpression } from '@nestjs/schedule';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { ConfigService } from '@nestjs/config';
import { HttpService } from '@nestjs/axios';
import { firstValueFrom } from 'rxjs';
import * as crypto from 'crypto';

import { Organization } from '../iam/entities/organization.entity';
import { User } from '../iam/entities/user.entity';

import {
  AnalyticsDataSource,
  DataSourceType,
  AnalyticsDataset,
  AnalyticsDashboard,
  DashboardType,
  VisualizationType,
  QueryStatus,
  AnalyticsQuery,
  AnalyticsScheduledReport,
  ScheduleFrequency,
  AnalyticsAlert,
  AlertCondition,
  AlertSeverity,
  AnalyticsAlertHistory,
  AnalyticsDataLineage,
  AnalyticsUsageAnalytics,
  AnalyticsAnnotation,
  AnalyticsDashboardVersion,
} from './entities';

import { AuditService } from '../audit/audit.service';
import { NotificationsService } from '../notifications/services/notification.service';
import { CryptoService } from '../auth/services/crypto.service';

@Injectable()
export class AdvancedAnalyticsPlatformService {
  private readonly logger = new Logger(AdvancedAnalyticsPlatformService.name);
  private queryEngines = new Map<DataSourceType, any>();

  constructor(
    @InjectRepository(AnalyticsDataSource)
    private readonly dataSourceRepo: Repository<AnalyticsDataSource>,
    @InjectRepository(AnalyticsDataset)
    private readonly datasetRepo: Repository<AnalyticsDataset>,
    @InjectRepository(AnalyticsDashboard)
    private readonly dashboardRepo: Repository<AnalyticsDashboard>,
    @InjectRepository(AnalyticsDashboardVersion)
    private readonly dashboardVersionRepo: Repository<AnalyticsDashboardVersion>,
    @InjectRepository(AnalyticsQuery)
    private readonly queryRepo: Repository<AnalyticsQuery>,
    @InjectRepository(AnalyticsScheduledReport)
    private readonly scheduledReportRepo: Repository<AnalyticsScheduledReport>,
    @InjectRepository(AnalyticsAlert)
    private readonly alertRepo: Repository<AnalyticsAlert>,
    @InjectRepository(AnalyticsAlertHistory)
    private readonly alertHistoryRepo: Repository<AnalyticsAlertHistory>,
    @InjectRepository(AnalyticsDataLineage)
    private readonly lineageRepo: Repository<AnalyticsDataLineage>,
    @InjectRepository(AnalyticsUsageAnalytics)
    private readonly usageAnalyticsRepo: Repository<AnalyticsUsageAnalytics>,
    @InjectRepository(AnalyticsAnnotation)
    private readonly annotationRepo: Repository<AnalyticsAnnotation>,
    @InjectRepository(Organization)
    private readonly orgRepo: Repository<Organization>,
    @InjectRepository(User)
    private readonly userRepo: Repository<User>,
    private readonly auditService: AuditService,
    private readonly notificationsService: NotificationsService,
    private readonly cryptoService: CryptoService,
    private readonly configService: ConfigService,
    private readonly httpService: HttpService,
    private readonly eventEmitter: EventEmitter2,
  ) {
    this.initializeQueryEngines();
  }

  private initializeQueryEngines(): void {
    this.queryEngines.set(DataSourceType.POSTGRESQL, { name: 'PostgreSQL', driver: 'pg' });
    this.queryEngines.set(DataSourceType.MYSQL, { name: 'MySQL', driver: 'mysql2' });
    this.queryEngines.set(DataSourceType.SQL_SERVER, { name: 'SQL Server', driver: 'mssql' });
    this.queryEngines.set(DataSourceType.ORACLE, { name: 'Oracle', driver: 'oracledb' });
    this.queryEngines.set(DataSourceType.SNOWFLAKE, { name: 'Snowflake', driver: 'snowflake-sdk' });
    this.queryEngines.set(DataSourceType.BIGQUERY, { name: 'BigQuery', driver: '@google-cloud/bigquery' });
    this.queryEngines.set(DataSourceType.REDSHIFT, { name: 'Redshift', driver: 'pg' });
    this.queryEngines.set(DataSourceType.DATABRICKS, { name: 'Databricks', driver: 'databricks-sql' });
    this.queryEngines.set(DataSourceType.CLICKHOUSE, { name: 'ClickHouse', driver: '@clickhouse/client' });
    this.queryEngines.set(DataSourceType.CSV, { name: 'CSV', driver: 'csv-parser' });
    this.queryEngines.set(DataSourceType.PARQUET, { name: 'Parquet', driver: 'parquetjs' });
    this.queryEngines.set(DataSourceType.API, { name: 'REST API', driver: 'axios' });
  }

  // ==================== DATA SOURCE MANAGEMENT ====================

  async createDataSource(
    organizationId: string,
    userId: string,
    data: {
      name: string;
      description?: string;
      type: DataSourceType;
      connectionConfig: AnalyticsDataSource['connectionConfig'];
      metadata?: AnalyticsDataSource['metadata'];
      accessControl?: AnalyticsDataSource['accessControl'];
      queryTimeoutSeconds?: number;
      maxRowsLimit?: number;
    },
  ): Promise<AnalyticsDataSource> {
    await this.validateOrgAccess(userId, organizationId);

    // Encrypt sensitive connection config
    const encryptedConfig = await this.encryptConnectionConfig(data.connectionConfig);

    const dataSource = this.dataSourceRepo.create({
      organizationId: organizationId,
      name: data.name,
      description: data.description,
      type: data.type,
      connectionConfig: encryptedConfig,
      metadata: data.metadata,
      accessControl: data.accessControl,
      queryTimeoutSeconds: data.queryTimeoutSeconds || 30,
      maxRowsLimit: data.maxRowsLimit || 10000,
      createdById: userId,
    });

    const saved = await this.dataSourceRepo.save(dataSource);

    await this.auditService.log({
      organizationId: organizationId,
      actor_user_id: userId,
      action: 'analytics_data_source_created',
      resourceType: 'analytics_data_source',
      resourceId: saved.id,
      metadata: { name: data.name, type: data.type },
    });

    return saved;
  }

  async getDataSources(
    organizationId: string,
    filters?: { type?: DataSourceType; isActive?: boolean; isShared?: boolean },
  ): Promise<AnalyticsDataSource[]> {
    const qb = this.dataSourceRepo
      .createQueryBuilder('ds')
      .leftJoinAndSelect('ds.createdBy', 'creator')
      .where('ds.organization_id = :orgId', { orgId: organizationId });

    if (filters?.type) qb.andWhere('ds.type = :type', { type: filters.type });
    if (filters?.isActive !== undefined) qb.andWhere('ds.is_active = :isActive', { isActive: filters.isActive });
    if (filters?.isShared !== undefined) qb.andWhere('ds.is_shared = :isShared', { isShared: filters.isShared });

    const sources = await qb.orderBy('ds.created_at', 'DESC').getMany();

    // Mask sensitive data
    return sources.map((s) => ({
      ...s,
      connectionConfig: this.maskConnectionConfig(s.connectionConfig),
    }));
  }

  async getDataSourceById(organizationId: string, dataSourceId: string): Promise<AnalyticsDataSource> {
    const dataSource = await this.dataSourceRepo.findOne({
      where: { id: dataSourceId, organizationId: organizationId },
      relations: ['organization', 'createdBy'],
    });

    if (!dataSource) {
      throw new NotFoundException('Data source not found');
    }

    return {
      ...dataSource,
      connectionConfig: this.maskConnectionConfig(dataSource.connectionConfig),
    };
  }

  async testDataSourceConnection(organizationId: string, dataSourceId: string): Promise<{ success: boolean; message: string; latency_ms?: number }> {
    const dataSource = await this.dataSourceRepo.findOne({
      where: { id: dataSourceId, organizationId: organizationId },
    });

    if (!dataSource) {
      throw new NotFoundException('Data source not found');
    }

    const startTime = Date.now();

    try {
      const decryptedConfig = await this.decryptConnectionConfig(dataSource.connectionConfig);
      const success = await this.executeTestQuery(dataSource.type, decryptedConfig);
      const latency = Date.now() - startTime;

      dataSource.lastTestedAt = new Date();
      dataSource.lastTestStatus = success ? 'success' : 'failed';
      dataSource.lastTestError = success ? null : 'Connection test failed';
      await this.dataSourceRepo.save(dataSource);

      return { success, message: success ? 'Connection successful' : 'Connection failed', latency_ms: latency };
    } catch (error) {
      dataSource.lastTestedAt = new Date();
      dataSource.lastTestStatus = 'failed';
      dataSource.lastTestError = error.message;
      await this.dataSourceRepo.save(dataSource);

      return { success: false, message: error.message };
    }
  }

  private async executeTestQuery(type: DataSourceType, config: any): Promise<boolean> {
    // Simplified test - in production would actually connect and run a test query
    switch (type) {
      case DataSourceType.POSTGRESQL:
      case DataSourceType.MYSQL:
      case DataSourceType.SQL_SERVER:
      case DataSourceType.ORACLE:
      case DataSourceType.REDSHIFT:
        return true; // Would test actual connection
      case DataSourceType.API:
        if (config.api_endpoint) {
          try {
            await firstValueFrom(this.httpService.get(config.api_endpoint, { timeout: 5000 }));
            return true;
          } catch {
            return false;
          }
        }
        return false;
      default:
        return true;
    }
  }

  private async encryptConnectionConfig(config: AnalyticsDataSource['connectionConfig']): Promise<AnalyticsDataSource['connectionConfig']> {
    const encrypted = { ...config };
    if (config.password_encrypted) {
      encrypted.password_encrypted = await this.cryptoService.encrypt(config.password_encrypted);
    }
    if (config.api_key_encrypted) {
      encrypted.api_key_encrypted = await this.cryptoService.encrypt(config.api_key_encrypted);
    }
    return encrypted;
  }

  private async decryptConnectionConfig(config: AnalyticsDataSource['connectionConfig']): Promise<AnalyticsDataSource['connectionConfig']> {
    const decrypted = { ...config };
    if (config.password_encrypted) {
      decrypted.password_encrypted = await this.cryptoService.decrypt(config.password_encrypted);
    }
    if (config.api_key_encrypted) {
      decrypted.api_key_encrypted = await this.cryptoService.decrypt(config.api_key_encrypted);
    }
    return decrypted;
  }

  private maskConnectionConfig(config: AnalyticsDataSource['connectionConfig']): AnalyticsDataSource['connectionConfig'] {
    const masked = { ...config };
    if (config.password_encrypted) masked.password_encrypted = '***ENCRYPTED***';
    if (config.api_key_encrypted) masked.api_key_encrypted = '***ENCRYPTED***';
    return masked;
  }

  // ==================== DATASET MANAGEMENT ====================

  async createDataset(
    organizationId: string,
    userId: string,
    data: {
      dataSourceId: string;
      name: string;
      description?: string;
      queryDefinition: AnalyticsDataset['queryDefinition'];
      schema?: AnalyticsDataset['schema'];
      metricsDefinitions?: AnalyticsDataset['metricsDefinitions'];
      dimensionsDefinitions?: AnalyticsDataset['dimensionsDefinitions'];
      isMaterialized?: boolean;
      materializationConfig?: AnalyticsDataset['materializationConfig'];
    },
  ): Promise<AnalyticsDataset> {
    await this.validateOrgAccess(userId, organizationId);

    const dataSource = await this.dataSourceRepo.findOne({
      where: { id: data.dataSourceId, organizationId: organizationId },
    });
    if (!dataSource) throw new NotFoundException('Data source not found');

    const dataset = this.datasetRepo.create({
      organizationId: organizationId,
      dataSourceId: data.dataSourceId,
      name: data.name,
      description: data.description,
      queryDefinition: data.queryDefinition,
      schema: data.schema,
      metricsDefinitions: data.metricsDefinitions,
      dimensionsDefinitions: data.dimensionsDefinitions,
      isMaterialized: data.isMaterialized || false,
      materializationConfig: data.materializationConfig,
      createdById: userId,
    });

    const saved = await this.datasetRepo.save(dataset);

    // Infer schema if not provided
    if (!data.schema) {
      await this.inferDatasetSchema(saved.id, dataSource);
    }

    await this.auditService.log({
      organizationId: organizationId,
      actor_user_id: userId,
      action: 'analytics_dataset_created',
      resourceType: 'analytics_dataset',
      resourceId: saved.id,
      metadata: { name: data.name, dataSourceId: data.dataSourceId },
    });

    return saved;
  }

  async getDatasets(
    organizationId: string,
    filters?: { dataSourceId?: string; isActive?: boolean; isCertified?: boolean; search?: string },
  ): Promise<AnalyticsDataset[]> {
    const qb = this.datasetRepo
      .createQueryBuilder('d')
      .leftJoinAndSelect('d.dataSource', 'ds')
      .leftJoinAndSelect('d.createdBy', 'creator')
      .where('d.organization_id = :orgId', { orgId: organizationId });

    if (filters?.dataSourceId) qb.andWhere('d.data_source_id = :dataSourceId', { dataSourceId: filters.dataSourceId });
    if (filters?.isActive !== undefined) qb.andWhere('d.is_active = :isActive', { isActive: filters.isActive });
    if (filters?.isCertified !== undefined) qb.andWhere('d.is_certified = :isCertified', { isCertified: filters.isCertified });
    if (filters?.search) {
      qb.andWhere('(d.name ILIKE :search OR d.description ILIKE :search)', { search: `%${filters.search}%` });
    }

    return qb.orderBy('d.created_at', 'DESC').getMany();
  }

  async getDatasetById(organizationId: string, datasetId: string): Promise<AnalyticsDataset> {
    const dataset = await this.datasetRepo.findOne({
      where: { id: datasetId, organizationId: organizationId },
      relations: ['dataSource', 'createdBy'],
    });

    if (!dataset) {
      throw new NotFoundException('Dataset not found');
    }

    return dataset;
  }

  async executeDatasetQuery(
    organizationId: string,
    userId: string,
    datasetId: string,
    query: {
      dimensions: string[];
      measures: string[];
      filters: Array<{ column: string; operator: string; value: any }>;
      sorts: Array<{ column: string; direction: 'asc' | 'desc' }>;
      limit?: number;
      timeRange?: { column: string; preset?: string; start?: string; end?: string };
    },
  ): Promise<{ columns: string[]; rows: any[][]; totalRows: number; executionTimeMs: number }> {
    const dataset = await this.getDatasetById(organizationId, datasetId);
    const dataSource = await this.dataSourceRepo.findOneByOrFail({ id: dataset.dataSourceId });

    const startTime = Date.now();

    const sql = this.buildQuerySQL(dataset, query);
    const result = await this.executeQuery(dataSource, sql);

    const executionTime = Date.now() - startTime;

    // Log query
    await this.logQuery({
      organizationId,
      datasetId,
      userId,
      sql,
      rowsReturned: result.rows.length,
      bytesProcessed: JSON.stringify(result.rows).length,
      executionTimeMs: executionTime,
      status: QueryStatus.COMPLETED,
    });

    return {
      columns: result.columns,
      rows: result.rows,
      totalRows: result.totalRows,
      executionTimeMs: executionTime,
    };
  }

  private buildQuerySQL(dataset: AnalyticsDataset, query: any): string {
    const qd = dataset.queryDefinition;
    const selectCols = [...query.dimensions, ...query.measures].join(', ');
    let sql = `SELECT ${selectCols} FROM ${qd.table_name || qd.view_name || '(SELECT * FROM ' + qd.sql + ') as sub'}`;

    const whereConditions: string[] = [];

    if (qd.filters) {
      for (const f of qd.filters) {
        whereConditions.push(this.buildWhereClause(f.column, f.operator, f.value));
      }
    }

    for (const f of query.filters) {
      whereConditions.push(this.buildWhereClause(f.column, f.operator, f.value));
    }

    if (query.timeRange) {
      const { column, preset, start, end } = query.timeRange;
      const { start: startDate, end: endDate } = this.resolveTimeRange(preset, start, end);
      whereConditions.push(`${column} >= '${startDate}' AND ${column} <= '${endDate}'`);
    }

    if (whereConditions.length > 0) {
      sql += ` WHERE ${whereConditions.join(' AND ')}`;
    }

    if (query.dimensions.length > 0 && query.measures.length > 0) {
      sql += ` GROUP BY ${query.dimensions.join(', ')}`;
    }

    if (query.sorts.length > 0) {
      sql += ` ORDER BY ${query.sorts.map((s: any) => `${s.column} ${s.direction.toUpperCase()}`).join(', ')}`;
    }

    if (query.limit) {
      sql += ` LIMIT ${query.limit}`;
    }

    return sql;
  }

  private buildWhereClause(column: string, operator: string, value: any): string {
    switch (operator) {
      case '=':
        return `${column} = ${this.formatValue(value)}`;
      case '!=':
        return `${column} != ${this.formatValue(value)}`;
      case '>':
        return `${column} > ${this.formatValue(value)}`;
      case '>=':
        return `${column} >= ${this.formatValue(value)}`;
      case '<':
        return `${column} < ${this.formatValue(value)}`;
      case '<=':
        return `${column} <= ${this.formatValue(value)}`;
      case 'IN':
        return `${column} IN (${Array.isArray(value) ? value.map((v) => this.formatValue(v)).join(', ') : this.formatValue(value)})`;
      case 'NOT IN':
        return `${column} NOT IN (${Array.isArray(value) ? value.map((v) => this.formatValue(v)).join(', ') : this.formatValue(value)})`;
      case 'LIKE':
        return `${column} LIKE ${this.formatValue(value)}`;
      case 'ILIKE':
        return `${column} ILIKE ${this.formatValue(value)}`;
      case 'BETWEEN':
        return `${column} BETWEEN ${this.formatValue(value[0])} AND ${this.formatValue(value[1])}`;
      default:
        return `${column} = ${this.formatValue(value)}`;
    }
  }

  private formatValue(value: any): string {
    if (value === null || value === undefined) return 'NULL';
    if (typeof value === 'string') return `'${value.replace(/'/g, "''")}'`;
    if (typeof value === 'boolean') return value ? 'TRUE' : 'FALSE';
    if (value instanceof Date) return `'${value.toISOString()}'`;
    return String(value);
  }

  private resolveTimeRange(preset?: string, start?: string, end?: string): { start: string; end: string } {
    const now = new Date();
    let endDate = end ? new Date(end) : now;

    let startDate: Date;
    if (start) {
      startDate = new Date(start);
    } else {
      switch (preset) {
        case 'last_7_days':
          startDate = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
          break;
        case 'last_30_days':
          startDate = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);
          break;
        case 'last_90_days':
          startDate = new Date(now.getTime() - 90 * 24 * 60 * 60 * 1000);
          break;
        case 'this_month':
          startDate = new Date(now.getFullYear(), now.getMonth(), 1);
          break;
        case 'last_month':
          startDate = new Date(now.getFullYear(), now.getMonth() - 1, 1);
          endDate = new Date(now.getFullYear(), now.getMonth(), 0);
          break;
        case 'this_quarter':
          startDate = new Date(now.getFullYear(), Math.floor(now.getMonth() / 3) * 3, 1);
          break;
        case 'this_year':
          startDate = new Date(now.getFullYear(), 0, 1);
          break;
        default:
          startDate = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);
      }
    }

    return {
      start: startDate.toISOString().split('T')[0],
      end: endDate.toISOString().split('T')[0],
    };
  }

  private async executeQuery(dataSource: AnalyticsDataSource, sql: string): Promise<{ columns: string[]; rows: any[][]; totalRows: number }> {
    // In production, would execute against actual data source
    // For now, return mock data
    return {
      columns: ['id', 'name', 'value', 'date'],
      rows: [
        ['1', 'Item 1', 100, '2024-01-01'],
        ['2', 'Item 2', 200, '2024-01-02'],
        ['3', 'Item 3', 150, '2024-01-03'],
      ],
      totalRows: 3,
    };
  }

  private async inferDatasetSchema(datasetId: string, dataSource: AnalyticsDataSource): Promise<void> {
    // In production, would introspect the data source to infer schema
    // For now, create a basic schema
    const dataset = await this.datasetRepo.findOneByOrFail({ id: datasetId });
    dataset.schema = {
      fields: [],
      primaryKeys: [],
      foreignKeys: [],
      indexes: [],
      partitioning: {
        enabled: false,
        type: 'range',
        fields: [],
        partitions: [],
      },
    };
    await this.datasetRepo.save(dataset);
  }

  private async logQuery(data: {
    organizationId: string;
    datasetId?: string;
    dashboardId?: string;
    widgetId?: string;
    userId: string;
    sql: string;
    parameters?: Record<string, any>;
    rowsReturned: number;
    bytesProcessed: number;
    executionTimeMs: number;
    status: QueryStatus;
    errorMessage?: string;
  }): Promise<void> {
    const query = this.queryRepo.create({
      organizationId: data.organizationId,
      datasetId: data.datasetId,
      dashboardId: data.dashboardId,
      widgetId: data.widgetId,
      sql: data.sql,
      parameters: data.parameters,
      status: data.status,
      rowsReturned: data.rowsReturned,
      bytesProcessed: data.bytesProcessed,
      executionTimeMs: data.executionTimeMs,
      errorMessage: data.errorMessage,
      startedAt: new Date(Date.now() - data.executionTimeMs),
      completedAt: new Date(),
      createdById: data.userId,
    });
    await this.queryRepo.save(query);
  }

  // ==================== DASHBOARD MANAGEMENT ====================

  async createDashboard(
    organizationId: string,
    userId: string,
    data: {
      name: string;
      description?: string;
      type?: DashboardType;
      layout: AnalyticsDashboard['layout'];
      widgets: AnalyticsDashboard['widgets'];
      globalFilters?: AnalyticsDashboard['globalFilters'];
      parameters?: AnalyticsDashboard['parameters'];
      theme?: AnalyticsDashboard['theme'];
      accessControl?: AnalyticsDashboard['accessControl'];
    },
  ): Promise<AnalyticsDashboard> {
    await this.validateOrgAccess(userId, organizationId);

    const dashboard = this.dashboardRepo.create({
      organizationId: organizationId,
      name: data.name,
      description: data.description,
      type: data.type || DashboardType.OPERATIONAL,
      layout: data.layout,
      widgets: data.widgets,
      globalFilters: data.globalFilters,
      parameters: data.parameters,
      theme: data.theme,
      accessControl: data.accessControl,
      createdById: userId,
    });

    const saved = await this.dashboardRepo.save(dashboard);

    // Create initial version
    await this.createDashboardVersion(saved.id, userId, 1, 'Initial version');

    await this.auditService.log({
      organizationId: organizationId,
      actor_user_id: userId,
      action: 'analytics_dashboard_created',
      resourceType: 'analytics_dashboard',
      resourceId: saved.id,
      metadata: { name: data.name, type: data.type },
    });

    return saved;
  }

  async getDashboards(
    organizationId: string,
    filters?: { type?: DashboardType; isPublic?: boolean; search?: string; createdById?: string },
  ): Promise<AnalyticsDashboard[]> {
    const qb = this.dashboardRepo
      .createQueryBuilder('d')
      .leftJoinAndSelect('d.createdBy', 'creator')
      .where('d.organization_id = :orgId', { orgId: organizationId });

    if (filters?.type) qb.andWhere('d.type = :type', { type: filters.type });
    if (filters?.isPublic !== undefined) qb.andWhere('d.is_public = :isPublic', { isPublic: filters.isPublic });
    if (filters?.createdById) qb.andWhere('d.created_by_id = :createdById', { createdById: filters.createdById });
    if (filters?.search) {
      qb.andWhere('(d.name ILIKE :search OR d.description ILIKE :search)', { search: `%${filters.search}%` });
    }

    return qb.orderBy('d.updated_at', 'DESC').getMany();
  }

  async getDashboardById(organizationId: string, dashboardId: string): Promise<AnalyticsDashboard> {
    const dashboard = await this.dashboardRepo.findOne({
      where: { id: dashboardId, organizationId: organizationId },
      relations: ['createdBy'],
    });

    if (!dashboard) {
      throw new NotFoundException('Dashboard not found');
    }

    return dashboard;
  }

  async updateDashboard(
    organizationId: string,
    userId: string,
    dashboardId: string,
    data: Partial<AnalyticsDashboard>,
  ): Promise<AnalyticsDashboard> {
    const dashboard = await this.getDashboardById(organizationId, dashboardId);

    // Create version before update
    const latestVersion = await this.dashboardVersionRepo.findOne({
      where: { dashboardId: dashboardId },
      order: { version: 'DESC' },
    });
    const newVersion = (latestVersion?.version || 0) + 1;
    await this.createDashboardVersion(dashboardId, userId, newVersion, 'Auto-save before update');

    Object.assign(dashboard, data);
    dashboard.updatedById = userId;

    const saved = await this.dashboardRepo.save(dashboard);

    await this.auditService.log({
      organizationId: organizationId,
      actor_user_id: userId,
      action: 'analytics_dashboard_updated',
      resourceType: 'analytics_dashboard',
      resourceId: dashboardId,
      metadata: data,
    });

    return saved;
  }

  private async createDashboardVersion(
    dashboardId: string,
    userId: string,
    version: number,
    changelog: string,
  ): Promise<void> {
    const dashboard = await this.dashboardRepo.findOneByOrFail({ id: dashboardId });
    const versionEntity = this.dashboardVersionRepo.create({
      dashboardId: dashboardId,
      version,
      layout: dashboard.layout,
      widgets: dashboard.widgets,
      globalFilters: dashboard.globalFilters,
      changelog,
      createdBy: userId,
    });
    await this.dashboardVersionRepo.save(versionEntity);
  }

  async getDashboardVersions(organizationId: string, dashboardId: string): Promise<any[]> {
    await this.getDashboardById(organizationId, dashboardId); // Validate access
    return this.dashboardVersionRepo.find({
      where: { dashboardId: dashboardId },
      order: { version: 'DESC' },
    });
  }

  async restoreDashboardVersion(
    organizationId: string,
    userId: string,
    dashboardId: string,
    version: number,
  ): Promise<AnalyticsDashboard> {
    const versionEntity = await this.dashboardVersionRepo.findOne({
      where: { dashboardId: dashboardId, version },
    });
    if (!versionEntity) throw new NotFoundException('Version not found');

    return this.updateDashboard(organizationId, userId, dashboardId, {
      layout: versionEntity.layout as any,
      widgets: versionEntity.widgets as any,
      globalFilters: versionEntity.globalFilters,
    });
  }

  // ==================== SCHEDULED REPORTS ====================

  async createScheduledReport(
    organizationId: string,
    userId: string,
    data: {
      name: string;
      description?: string;
      dashboardId: string;
      filterValues: Record<string, any>;
      frequency: ScheduleFrequency;
      cronExpression?: string;
      timeZone?: string;
      startDate?: Date;
      endDate?: Date;
      delivery: AnalyticsScheduledReport['delivery'];
    },
  ): Promise<AnalyticsScheduledReport> {
    await this.validateOrgAccess(userId, organizationId);

    const dashboard = await this.getDashboardById(organizationId, data.dashboardId);

    const nextRunAt = this.calculateNextRun(data.frequency, data.cronExpression, data.timeZone, data.startDate);

    const report = this.scheduledReportRepo.create({
      organizationId: organizationId,
      name: data.name,
      description: data.description,
      dashboardId: data.dashboardId,
      filterValues: data.filterValues,
      frequency: data.frequency,
      cronExpression: data.cronExpression,
      timeZone: data.timeZone || 'UTC',
      startDate: data.startDate,
      endDate: data.endDate,
      delivery: data.delivery,
      nextRunAt: nextRunAt,
      createdById: userId,
    });

    const saved = await this.scheduledReportRepo.save(report);

    await this.auditService.log({
      organizationId: organizationId,
      actor_user_id: userId,
      action: 'analytics_scheduled_report_created',
      resourceType: 'analytics_scheduled_report',
      resourceId: saved.id,
      metadata: { name: data.name, frequency: data.frequency },
    });

    return saved;
  }

  private calculateNextRun(
    frequency: ScheduleFrequency | AnalyticsScheduledReport['frequency'],
    cronExpression?: string,
    timezone: string = 'UTC',
    startDate?: Date,
  ): Date {
    const now = startDate || new Date();

    if (cronExpression) {
      // Would use cron parser library
      return new Date(now.getTime() + 60 * 60 * 1000); // Placeholder
    }

    switch (frequency) {
      case ScheduleFrequency.MINUTELY:
        return new Date(now.getTime() + 60 * 1000);
      case ScheduleFrequency.HOURLY:
        return new Date(now.getTime() + 60 * 60 * 1000);
      case ScheduleFrequency.DAILY:
        return new Date(now.getTime() + 24 * 60 * 60 * 1000);
      case ScheduleFrequency.WEEKLY:
        return new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000);
      case ScheduleFrequency.MONTHLY:
        return new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000);
      case ScheduleFrequency.QUARTERLY:
        return new Date(now.getTime() + 90 * 24 * 60 * 60 * 1000);
      default:
        return new Date(now.getTime() + 24 * 60 * 60 * 1000);
    }
  }

  // ==================== ALERTS ====================

  async createAlert(
    organizationId: string,
    userId: string,
    data: {
      dashboardId: string;
      widgetId: string;
      name: string;
      description?: string;
      condition: AlertCondition;
      threshold: AnalyticsAlert['threshold'];
      severity: AlertSeverity;
      notificationConfig: AnalyticsAlert['notificationConfig'];
    },
  ): Promise<AnalyticsAlert> {
    await this.validateOrgAccess(userId, organizationId);

    const dashboard = await this.getDashboardById(organizationId, data.dashboardId);

    const alert = this.alertRepo.create({
      organizationId: organizationId,
      dashboardId: data.dashboardId,
      widgetId: data.widgetId,
      name: data.name,
      description: data.description,
      condition: data.condition as any,
      threshold: data.threshold,
      severity: data.severity,
      notificationConfig: data.notificationConfig,
      createdById: userId,
    });

    const saved = await this.alertRepo.save(alert);

    await this.auditService.log({
      organizationId: organizationId,
      actor_user_id: userId,
      action: 'analytics_alert_created',
      resourceType: 'analytics_alert',
      resourceId: saved.id,
      metadata: { name: data.name, condition: data.condition, severity: data.severity },
    });

    return saved;
  }

  async getAlerts(
    organizationId: string,
    filters?: { dashboardId?: string; widgetId?: string; status?: string; severity?: AlertSeverity },
  ): Promise<AnalyticsAlert[]> {
    const qb = this.alertRepo
      .createQueryBuilder('a')
      .leftJoinAndSelect('a.dashboard', 'd')
      .leftJoinAndSelect('a.createdBy', 'creator')
      .where('a.organization_id = :orgId', { orgId: organizationId });

    if (filters?.dashboardId) qb.andWhere('a.dashboard_id = :dashboardId', { dashboardId: filters.dashboardId });
    if (filters?.widgetId) qb.andWhere('a.widget_id = :widgetId', { widgetId: filters.widgetId });
    if (filters?.status) qb.andWhere('a.status = :status', { status: filters.status });
    if (filters?.severity) qb.andWhere('a.severity = :severity', { severity: filters.severity });

    return qb.orderBy('a.created_at', 'DESC').getMany();
  }

  async acknowledgeAlert(
    organizationId: string,
    userId: string,
    alertId: string,
    notes?: string,
  ): Promise<AnalyticsAlert> {
    const alert = await this.alertRepo.findOne({
      where: { id: alertId, organizationId: organizationId },
    });
    if (!alert) throw new NotFoundException('Alert not found');

    if (alert.currentState) {
      alert.currentState.status = 'acknowledged';
      alert.currentState.acknowledgedAt = new Date();
      alert.currentState.acknowledgedBy = userId;
    }

    const history = this.alertHistoryRepo.create({
      alertId: alertId,
      triggerData: alert.currentState ? { value: alert.currentState.value, threshold: alert.threshold.value, condition: alert.condition } : {},
      severity: alert.severity,
      status: 'acknowledged',
      acknowledgedById: userId,
      acknowledgedAt: new Date(),
      resolutionNotes: notes,
    });
    await this.alertHistoryRepo.save(history);

    return this.alertRepo.save(alert);
  }

  // ==================== LINEAGE ====================

  async getLineage(
    organizationId: string,
    resourceId: string,
    resourceType: 'dataset' | 'dashboard' | 'widget' | 'report',
    direction: 'upstream' | 'downstream' | 'both' = 'both',
    depth: number = 3,
  ): Promise<{ nodes: any[]; edges: any[] }> {
    const visited = new Set<string>();
    const nodes: any[] = [];
    const edges: any[] = [];

    const traverse = async (id: string, type: string, currentDepth: number, dir: 'upstream' | 'downstream') => {
      if (currentDepth > depth || visited.has(`${type}:${id}`)) return;
      visited.add(`${type}:${id}`);

      let lineageRecords: AnalyticsDataLineage[];
      if (dir === 'upstream') {
        lineageRecords = await this.lineageRepo.find({
          where: { organizationId: organizationId, downstreamId: id, downstreamType: type as any, isActive: true },
        });
      } else {
        lineageRecords = await this.lineageRepo.find({
          where: { organizationId: organizationId, upstreamId: id, upstreamType: type as any, isActive: true },
        });
      }

      for (const record of lineageRecords) {
        const nextId = dir === 'upstream' ? record.upstreamId : record.downstreamId;
        const nextType = dir === 'upstream' ? record.upstreamType : record.downstreamType;

        nodes.push({ id: nextId, type: nextType });
        edges.push({
          source: dir === 'upstream' ? nextId : id,
          target: dir === 'upstream' ? id : nextId,
          transformation: record.transformation,
        });

        await traverse(nextId, nextType, currentDepth + 1, dir);
      }
    };

    // Start with the resource itself
    nodes.push({ id: resourceId, type: resourceType, isRoot: true });

    if (direction === 'upstream' || direction === 'both') {
      await traverse(resourceId, resourceType, 0, 'upstream');
    }
    if (direction === 'downstream' || direction === 'both') {
      await traverse(resourceId, resourceType, 0, 'downstream');
    }

    return { nodes, edges };
  }

  async recordLineage(
    organizationId: string,
    userId: string,
    data: {
      upstreamId: string;
      upstreamType: 'dataset' | 'dashboard' | 'widget' | 'report' | 'source';
      downstreamId: string;
      downstreamType: 'dataset' | 'dashboard' | 'widget' | 'report';
      transformation?: AnalyticsDataLineage['transformation'];
    },
  ): Promise<AnalyticsDataLineage> {
    await this.validateOrgAccess(userId, organizationId);

    const lineage = this.lineageRepo.create({
      organizationId: organizationId,
      upstreamId: data.upstreamId,
      upstreamType: data.upstreamType,
      downstreamId: data.downstreamId,
      downstreamType: data.downstreamType,
      transformation: data.transformation,
      createdById: userId,
    });

    return this.lineageRepo.save(lineage);
  }

  // ==================== ANNOTATIONS ====================

  async createAnnotation(
    organizationId: string,
    userId: string,
    data: {
      dashboardId?: string;
      widgetId?: string;
      date: Date;
      text: string;
      context?: AnalyticsAnnotation['context'];
    },
  ): Promise<AnalyticsAnnotation> {
    await this.validateOrgAccess(userId, organizationId);

    const annotation = this.annotationRepo.create({
      organizationId: organizationId,
      dashboardId: data.dashboardId,
      widgetId: data.widgetId,
      date: new Date(data.date).toISOString().slice(0, 10),
      text: data.text,
      context: data.context,
      createdBy: userId,
    });

    return this.annotationRepo.save(annotation);
  }

  async getAnnotations(
    organizationId: string,
    filters?: { dashboardId?: string; widgetId?: string; fromDate?: Date; toDate?: Date },
  ): Promise<AnalyticsAnnotation[]> {
    const qb = this.annotationRepo
      .createQueryBuilder('a')
      .leftJoinAndSelect('a.createdBy', 'creator')
      .where('a.organization_id = :orgId', { orgId: organizationId });

    if (filters?.dashboardId) qb.andWhere('a.dashboard_id = :dashboardId', { dashboardId: filters.dashboardId });
    if (filters?.widgetId) qb.andWhere('a.widget_id = :widgetId', { widgetId: filters.widgetId });
    if (filters?.fromDate) qb.andWhere('a.date >= :fromDate', { fromDate: filters.fromDate });
    if (filters?.toDate) qb.andWhere('a.date <= :toDate', { toDate: filters.toDate });

    return qb.orderBy('a.date', 'DESC').getMany();
  }

  // ==================== USAGE ANALYTICS ====================

  async recordUsage(
    organizationId: string,
    data: {
      resourceType: 'dashboard' | 'dataset' | 'query' | 'report' | 'alert';
      resourceId: string;
      userId?: string;
      date: Date;
      viewCount?: number;
      queryCount?: number;
      executionTimeMs?: number;
      bytesProcessed?: number;
      errorCount?: number;
    },
  ): Promise<void> {
    await this.usageAnalyticsRepo.upsert(
      {
        organizationId: organizationId,
        usageDate: new Date(data.date).toISOString().slice(0,10),
        resourceType: (data.resourceType === 'alert' ? 'dashboard' : data.resourceType) as 'dashboard' | 'dataset' | 'report' | 'query' | 'widget',
        resourceId: data.resourceId,
        userId: data.userId,
        viewCount: data.viewCount || 0,
        queryCount: data.queryCount || 0,
        totalExecutionTimeMs: data.executionTimeMs || 0,
        totalBytesProcessed: data.bytesProcessed || 0,
        errorCount: data.errorCount || 0,
      },
      ['organizationId','usageDate','resourceType','resourceId','userId'],
    );
  }

  async getUsageAnalytics(
    organizationId: string,
    filters?: { resourceType?: string; resourceId?: string; fromDate?: Date; toDate?: Date },
  ): Promise<AnalyticsUsageAnalytics[]> {
    const qb = this.usageAnalyticsRepo.createQueryBuilder('ua').where('ua.organization_id = :orgId', { orgId: organizationId });

    if (filters?.resourceType) qb.andWhere('ua.resource_type = :resourceType', { resourceType: filters.resourceType });
    if (filters?.resourceId) qb.andWhere('ua.resource_id = :resourceId', { resourceId: filters.resourceId });
    if (filters?.fromDate) qb.andWhere('ua.date >= :fromDate', { fromDate: filters.fromDate });
    if (filters?.toDate) qb.andWhere('ua.date <= :toDate', { toDate: filters.toDate });

    return qb.orderBy('ua.date', 'DESC').getMany();
  }

  // ==================== SCHEDULED JOBS ====================

  @Cron(CronExpression.EVERY_5_MINUTES)
  async processScheduledReports(): Promise<void> {
    const now = new Date();
    const reports = await this.scheduledReportRepo.find({
      where: { status: 'active', nextRunAt: LessThan(now) },
    });

    for (const report of reports) {
      try {
        await this.executeScheduledReport(report);
        report.lastRunAt = new Date();
        report.lastRunStatus = 'success';
        report.runCount += 1;
        report.nextRunAt = this.calculateNextRun(report.frequency, report.cronExpression, report.timeZone);
      } catch (error) {
        report.lastRunAt = new Date();
        report.lastRunStatus = 'failed';
        report.lastRunError = error.message;
      }
      await this.scheduledReportRepo.save(report);
    }
  }

  private async executeScheduledReport(report: AnalyticsScheduledReport): Promise<void> {
    // Generate dashboard snapshot and deliver
    this.logger.log(`Executing scheduled report: ${report.name}`);
    // Implementation would render dashboard and deliver via configured channels
  }

  @Cron(CronExpression.EVERY_5_MINUTES)
  async evaluateAlerts(): Promise<void> {
    const alerts = await this.alertRepo.find({
      where: { status: 'active' },
      relations: ['dashboard', 'dashboard.widgets'],
    });

    for (const alert of alerts) {
      try {
        await this.evaluateAlert(alert);
      } catch (error) {
        this.logger.error(`Alert evaluation failed for ${alert.id}: ${error.message}`);
      }
    }
  }

  private async evaluateAlert(alert: AnalyticsAlert): Promise<void> {
    // Fetch current widget value
    const widget = alert.dashboard.widgets.find((w) => w.id === alert.widgetId);
    if (!widget) return;

    // Execute query to get current value
    const result = await this.executeDatasetQuery(
      alert.organizationId,
      alert.createdById || 'system',
      (widget.data as any)?.datasetId,
      (widget.data as any)?.query,
    );

    if (result.rows.length === 0) return;

    const currentValue = parseFloat(result.rows[0][result.columns.indexOf((widget.data as any)?.query.measures[0])] || '0');
    const { value: thresholdValue, secondaryValue, percentage, windowMinutes } = alert.threshold;

    let triggered = false;
    let triggerValue = currentValue;

    switch (alert.condition.type) {
      case AlertCondition.GREATER_THAN:
        triggered = currentValue > thresholdValue;
        break;
      case AlertCondition.LESS_THAN:
        triggered = currentValue < thresholdValue;
        break;
      case AlertCondition.EQUALS:
        triggered = currentValue === thresholdValue;
        break;
      case AlertCondition.NOT_EQUALS:
        triggered = currentValue !== thresholdValue;
        break;
      case AlertCondition.BETWEEN:
        triggered = currentValue >= thresholdValue && currentValue <= (secondaryValue || thresholdValue);
        break;
      case AlertCondition.OUTSIDE_RANGE:
        triggered = currentValue < thresholdValue || currentValue > (secondaryValue || thresholdValue);
        break;
      case AlertCondition.PERCENTAGE_CHANGE:
        // Would compare with previous period
        break;
      case AlertCondition.ANOMALY_DETECTED:
        // Would use statistical anomaly detection
        break;
      case AlertCondition.TREND_CHANGE:
        // Would analyze trend
        break;
    }

    const wasTriggered = alert.currentState?.status === 'triggered';

    if (triggered && !wasTriggered) {
      alert.currentState = {
        status: 'triggered',
        value: currentValue,
        currentValue: currentValue,
        previousValue: null,
        lastEvaluatedAt: new Date(),
        lastTriggeredAt: new Date(),
        lastNotifiedAt: null,
        acknowledgedAt: null,
        acknowledgedBy: null,
        triggerCount: 1,
        consecutiveBreaches: 1,
        resolvedAt: null,
        triggeredAt: new Date().toISOString(),
      };

      alert.triggerCount += 1;
      alert.lastTriggeredAt = new Date();
      await this.alertRepo.save(alert);

      // Create history record
      const history = this.alertHistoryRepo.create({
        organizationId: alert.organizationId,
        triggerData: { value: currentValue, threshold: thresholdValue, condition: alert.condition },
        alertId: alert.id,
        fromState: 'normal',
        toState: 'triggered',
        status: 'acknowledged',
        severity: alert.severity,
        notificationsSent: [],
      });
      await this.alertHistoryRepo.save(history);

      // Send notifications
      await this.sendAlertNotifications(alert, currentValue);
    } else if (!triggered && wasTriggered) {
      alert.currentState = {
        status: 'triggered',
        value: currentValue,
        currentValue: currentValue,
        previousValue: null,
        lastEvaluatedAt: new Date(),
        lastTriggeredAt: new Date(),
        lastNotifiedAt: null,
        acknowledgedAt: null,
        acknowledgedBy: null,
        triggerCount: 1,
        consecutiveBreaches: 1,
        resolvedAt: null,
        triggeredAt: new Date().toISOString(),
      };
      await this.alertRepo.save(alert);

      const history = await this.alertHistoryRepo.findOne({
        where: { alertId: alert.id, status: 'acknowledged' },
        order: { createdAt: 'DESC' },
      });
      if (history) {
        history.status = 'resolved';
        history.resolutionNotes = 'Auto-resolved: alert condition no longer met';
        await this.alertHistoryRepo.save(history);
      }
    } else if (triggered && wasTriggered) {
      alert.currentState = {
        status: 'triggered',
        value: currentValue,
        currentValue: currentValue,
        previousValue: null,
        lastEvaluatedAt: new Date(),
        lastTriggeredAt: new Date(),
        lastNotifiedAt: null,
        acknowledgedAt: null,
        acknowledgedBy: null,
        triggerCount: 1,
        consecutiveBreaches: 1,
        resolvedAt: null,
        triggeredAt: new Date().toISOString(),
      };
      await this.alertRepo.save(alert);
    }
  }

  private async sendAlertNotifications(alert: AnalyticsAlert, value: number): Promise<void> {
    const { channels, recipients, template, cooldownMinutes, escalation } = alert.notificationConfig;

    for (const channel of channels) {
      for (const recipient of recipients) {
        try {
          switch (channel) {
            case 'email':
              await this.notificationsService.sendNotification({
                organization_id: alert.organizationId,
                type: 'analytics_alert',
                title: `Alert: ${alert.name}`,
                message: template || `Alert "${alert.name}" triggered. Current value: ${value}, Threshold: ${alert.threshold.value}`,
                resource_type: 'analytics_alert',
                resource_id: alert.id,
                action_data: { recipient_user_id: recipient },
              });
              break;
            case 'slack':
              // Would send to Slack
              break;
            case 'webhook':
              // Would call webhook
              break;
            case 'push':
              // Would send push notification
              break;
            case 'sms':
              // Would send SMS
              break;
          }
        } catch (error) {
          this.logger.error(`Failed to send ${channel} notification: ${error.message}`);
        }
      }
    }

    // Handle escalation
    if (escalation) {
      const escalationList = escalation as unknown as Array<Record<string, any>> | undefined;
      if (escalationList && escalationList.length > 0) {
        for (const esc of escalationList) {
          const delayMs = Number((esc as any).delayMinutes || (esc as any).delay_minutes || 0) * 60 * 1000;
          if (delayMs > 0) {
            setTimeout(() => {
              void this.sendAlertNotifications(alert, value);
            }, delayMs);
          }
        }
      }
    }
  }

  @Cron(CronExpression.EVERY_DAY_AT_2AM)
  async aggregateDailyUsage(): Promise<void> {
    // Aggregate usage analytics
    this.logger.log('Aggregating daily usage analytics');
  }

  // ==================== UTILITIES ====================

  private async validateOrgAccess(userId: string, organizationId: string): Promise<void> {
    const user = await this.userRepo.findOne({ where: { id: userId } });
    if (!user || user.organization_id !== organizationId) {
      throw new ForbiddenException('Access denied to organization');
    }
  }
}
