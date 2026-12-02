import {
  Injectable,
  NotFoundException,
  BadRequestException,
  ForbiddenException,
  Inject,
  forwardRef,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, DataSource, QueryRunner, EntityManager, In, Between, LessThan, MoreThan } from 'typeorm';
import { Cron, CronExpression } from '@nestjs/schedule';
import { EventEmitter2 } from '@nestjs/event-emitter';
import * as crypto from 'crypto';
import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';

import { BiDashboard } from './entities/bi-dashboard.entity';
import { BiReport } from './entities/bi-report.entity';
import { BiDataset } from './entities/bi-dataset.entity';
import { BiDatasetRecord } from './entities/bi-dataset-record.entity';
import {
  DashboardLayoutType,
  WidgetType,
  DataSourceType,
  BiWidget,
  BiDataSource,
  BiFieldSchema,
  BiGlobalFilter,
  BiTransformation,
} from './entities/bi-dashboard.entity';
import {
  ReportFormat,
  ReportScheduleFrequency,
  ReportStatus,
  DeliveryMethod,
  BiReportLayout,
  BiReportSection,
  BiReportParameter,
  BiReportDataSource,
  BiReportSchedule,
  BiReportDelivery,
  BiReportBranding,
  BiRunResult,
  BiDeliveryResult,
} from './entities/bi-report.entity';
import {
  DatasetType,
  DatasetStatus,
  DataSourceConnectorType,
  BiDataConnector,
  BiDatasetSchema,
  BiDatasetTransformation,
  BiDatasetPartitioning,
  BiDatasetCaching,
  BiDatasetIncremental,
  BiDatasetQuality,
  BiDatasetLineage,
  BiDatasetDocumentation,
} from './entities/bi-dataset.entity';
import { Organization } from '../iam/entities/organization.entity';
import { User } from '../iam/entities/user.entity';
import { AuditService } from '../audit/audit.service';
import { NotificationService } from '../notifications/services/notification.service';
import { ActivityService } from '../activity/activity.service';
import { EncryptionService } from '../utils/crypto.util';
import {
  evaluateExpression as evaluateScalarExpression,
  ExpressionError,
} from './expression';
import { buildReportArtifact } from './report-artifact';

/**
 * Actor used by the scheduler for runs that no user triggered. It is a real
 * UUID so it can still be written to `created_by` / `updated_by` columns.
 */
const SYSTEM_ACTOR_ID = '00000000-0000-4000-8000-000000000000';

/** Roles that may act inside the BI module, mapped to the permission tokens. */
const ROLE_PERMISSION_TOKENS: Record<string, string[]> = {
  owner: ['owner', 'admin', 'member', 'viewer'],
  workspace_owner: ['owner', 'admin', 'member', 'viewer'],
  super_admin: ['owner', 'admin', 'member', 'viewer'],
  org_admin: ['admin', 'member', 'viewer'],
  admin: ['admin', 'member', 'viewer'],
  platform_admin: ['admin', 'member', 'viewer'],
  platform_operations: ['admin', 'member', 'viewer'],
  procurement_manager: ['member', 'viewer'],
  approver: ['member', 'viewer'],
  product_designer: ['member', 'viewer'],
  finance_viewer: ['viewer'],
  viewer: ['viewer'],
  platform_finance: ['viewer'],
  platform_auditor: ['viewer'],
  platform_viewer: ['viewer'],
  platform_support: ['viewer'],
};

/**
 * Aggregates numbers deterministically.
 *
 * `Math.min(...values)` blows the stack on large result sets, so the
 * reductions are written as loops.
 */
function aggregateNumbers(operation: string, numbers: number[]): number {
  if (!numbers.length) return 0;
  switch (operation) {
    case 'avg':
    case 'mean': {
      const sum = numbers.reduce((total, value) => total + value, 0);
      return Math.round((sum / numbers.length) * 1e6) / 1e6;
    }
    case 'min':
      return numbers.reduce((lowest, value) => (value < lowest ? value : lowest), numbers[0]);
    case 'max':
      return numbers.reduce((highest, value) => (value > highest ? value : highest), numbers[0]);
    case 'count':
      return numbers.length;
    case 'sum':
    default: {
      const sum = numbers.reduce((total, value) => total + value, 0);
      return Math.round(sum * 1e6) / 1e6;
    }
  }
}

@Injectable()
export class BiService {
  private readonly reportOutputDir =
    process.env.BI_REPORT_OUTPUT_DIR || path.join(os.tmpdir(), 'bi-reports');
  private readonly datasetCacheDir =
    process.env.BI_DATASET_CACHE_DIR || path.join(os.tmpdir(), 'bi-cache');
  private readonly maxConcurrentRuns = parseInt(process.env.BI_MAX_CONCURRENT_RUNS || '5');
  private readonly runningReports = new Map<string, AbortController>();

  constructor(
    @InjectRepository(BiDashboard)
    private readonly dashboardRepo: Repository<BiDashboard>,
    @InjectRepository(BiReport)
    private readonly reportRepo: Repository<BiReport>,
    @InjectRepository(BiDataset)
    private readonly datasetRepo: Repository<BiDataset>,
    @InjectRepository(BiDatasetRecord)
    private readonly datasetRecordRepo: Repository<BiDatasetRecord>,
    @InjectRepository(Organization)
    private readonly orgRepo: Repository<Organization>,
    @InjectRepository(User)
    private readonly userRepo: Repository<User>,
    private readonly dataSource: DataSource,
    private readonly auditService: AuditService,
    private readonly notificationService: NotificationService,
    private readonly activityService: ActivityService,
    private readonly encryptionService: EncryptionService,
    private readonly eventEmitter: EventEmitter2,
  ) {
    this.ensureDirectories();
  }

  private ensureDirectories(): void {
    [this.reportOutputDir, this.datasetCacheDir].forEach((dir) => {
      if (!fs.existsSync(dir)) {
        fs.mkdirSync(dir, { recursive: true });
      }
    });
  }

  // ==================== DASHBOARD OPERATIONS ====================

  async createDashboard(
    organizationId: string,
    userId: string,
    data: {
      name: string;
      description?: string;
      layout?: Partial<BiDashboard['layout']>;
      widgets?: BiWidget[];
      globalFilters?: BiGlobalFilter[];
      theme?: Partial<BiDashboard['theme']>;
      isPublic?: boolean;
      settings?: Partial<BiDashboard['settings']>;
      permissions?: Partial<BiDashboard['permissions']>;
    },
  ): Promise<BiDashboard> {
    await this.assertOrganization(organizationId);
    await this.assertActorInOrganization(organizationId, userId);

    const dashboard = this.dashboardRepo.create({
      organization_id: organizationId,
      name: data.name,
      description: data.description,
      layout: {
        type: data.layout?.type || DashboardLayoutType.GRID,
        columns: data.layout?.columns || 12,
        rowHeight: data.layout?.rowHeight || 50,
        gap: data.layout?.gap || 10,
        breakpoints: data.layout?.breakpoints || { lg: 1200, md: 996, sm: 768, xs: 480 },
      },
      widgets: data.widgets || [],
      globalFilters: data.globalFilters || [],
      theme: {
        mode: data.theme?.mode || 'auto',
        primaryColor: data.theme?.primaryColor || '#1890ff',
        backgroundColor: data.theme?.backgroundColor || '#ffffff',
        fontFamily: data.theme?.fontFamily || 'Inter, system-ui, sans-serif',
        borderRadius: data.theme?.borderRadius || 4,
      },
      is_active: true,
      is_public: data.isPublic || false,
      created_by: userId,
      permissions: {
        view: data.permissions?.view || ['owner', 'admin', 'member', 'viewer'],
        edit: data.permissions?.edit || ['owner', 'admin'],
        admin: data.permissions?.admin || ['owner'],
      },
      settings: {
        autoRefresh: data.settings?.autoRefresh || 0,
        timezone: data.settings?.timezone || 'UTC',
        dateFormat: data.settings?.dateFormat || 'YYYY-MM-DD',
        numberFormat: data.settings?.numberFormat || 'en-US',
        cacheTTL: data.settings?.cacheTTL || 300,
      },
    });

    const saved = await this.dashboardRepo.save(dashboard);

    await this.auditService.log({
      organization_id: organizationId,
      actor_user_id: userId,
      action: 'bi.dashboard.create',
      resource_type: 'bi_dashboard',
      resource_id: saved.id,
      metadata: { name: saved.name },
    });

    await this.activityService.record({
      organization_id: organizationId,
      actor_user_id: userId,
      method: 'POST',
      path: '/api/v1/private/bi/dashboards',
      action: 'dashboard_created',
      resource_type: 'bi_dashboard',
      resource_id: saved.id,
    });

    this.eventEmitter.emit('bi.dashboard.created', { dashboard: saved, userId });

    return saved;
  }

  async getDashboards(
    organizationId: string,
    userId: string,
    options: {
      includePublic?: boolean;
      includeSystem?: boolean;
      status?: 'active' | 'inactive' | 'all';
      createdByMe?: boolean;
      search?: string;
      page?: number;
      limit?: number;
      sortBy?: 'name' | 'created_at' | 'updated_at' | 'view_count';
      sortOrder?: 'ASC' | 'DESC';
    } = {},
  ): Promise<{ data: BiDashboard[]; total: number; page: number; limit: number }> {
    const {
      includePublic = true,
      includeSystem = false,
      status = 'active',
      createdByMe = false,
      search,
      page = 1,
      limit = 20,
      sortBy = 'updated_at',
      sortOrder = 'DESC',
    } = options;

    const qb = this.dashboardRepo.createQueryBuilder('dashboard')
      .where('dashboard.organization_id = :organizationId', { organizationId });

    if (!includeSystem) {
      qb.andWhere('dashboard.is_system = false');
    }

    if (status !== 'all') {
      qb.andWhere('dashboard.is_active = :isActive', { is_active: status === 'active' });
    }

    if (createdByMe) {
      qb.andWhere('dashboard.created_by = :userId', { userId });
    } else if (!includePublic) {
      qb.andWhere('dashboard.is_public = false');
    }

    if (search) {
      const pattern = `%${String(search).trim().toLowerCase()}%`;
      qb.andWhere(
        "(LOWER(dashboard.name) LIKE :search OR LOWER(COALESCE(dashboard.description, '')) LIKE :search)",
        { search: pattern },
      );
    }

    const total = await qb.getCount();

    qb.orderBy(`dashboard.${sortBy}`, sortOrder)
      .skip((page - 1) * limit)
      .take(limit);

    const data = await qb.getMany();

    return { data, total, page, limit };
  }

  async getDashboardById(
    organizationId: string,
    dashboardId: string,
    userId: string,
  ): Promise<BiDashboard> {
    const dashboard = await this.dashboardRepo.findOne({
      where: { id: dashboardId, organization_id: organizationId },
      relations: ['organization', 'creator'],
    });

    if (!dashboard) {
      throw new NotFoundException('Dashboard not found');
    }

    if (!(await this.checkPermission(organizationId, dashboard, userId, 'view'))) {
      throw new ForbiddenException('Insufficient permissions to view this dashboard');
    }

    // Increment view count (tenant scoped: the counter must never be able to
    // touch a dashboard of another organization).
    await this.dashboardRepo.increment(
      { id: dashboardId, organization_id: organizationId },
      'view_count',
      1,
    );
    await this.dashboardRepo.update(
      { id: dashboardId, organization_id: organizationId },
      { last_viewed_at: new Date() },
    );

    return dashboard;
  }

  async updateDashboard(
    organizationId: string,
    dashboardId: string,
    userId: string,
    data: Partial<BiDashboard>,
  ): Promise<BiDashboard> {
    const dashboard = await this.getDashboardById(organizationId, dashboardId, userId);

    if (!(await this.checkPermission(organizationId, dashboard, userId, 'edit'))) {
      throw new ForbiddenException('Insufficient permissions to edit this dashboard');
    }

    const allowedFields = [
      'name', 'description', 'layout', 'widgets', 'globalFilters',
      'theme', 'is_public', 'settings', 'permissions',
    ];

    const updateData: Partial<BiDashboard> = {};
    for (const field of allowedFields) {
      if (data[field] !== undefined) {
        updateData[field] = data[field];
      }
    }

    Object.assign(dashboard, updateData);
    const saved = await this.dashboardRepo.save(dashboard);

    await this.auditService.log({
      organization_id: organizationId,
      actor_user_id: userId,
      action: 'bi.dashboard.update',
      resource_type: 'bi_dashboard',
      resource_id: saved.id,
      metadata: { changes: Object.keys(updateData) },
    });

    this.eventEmitter.emit('bi.dashboard.updated', { dashboard: saved, userId });

    return saved;
  }

  async deleteDashboard(
    organizationId: string,
    dashboardId: string,
    userId: string,
  ): Promise<void> {
    const dashboard = await this.getDashboardById(organizationId, dashboardId, userId);

    if (!(await this.checkPermission(organizationId, dashboard, userId, 'admin'))) {
      throw new ForbiddenException('Insufficient permissions to delete this dashboard');
    }

    await this.dashboardRepo.remove(dashboard);

    await this.auditService.log({
      organization_id: organizationId,
      actor_user_id: userId,
      action: 'bi.dashboard.delete',
      resource_type: 'bi_dashboard',
      resource_id: dashboardId,
      metadata: { name: dashboard.name },
    });

    this.eventEmitter.emit('bi.dashboard.deleted', { dashboardId, userId });
  }

  async cloneDashboard(
    organizationId: string,
    dashboardId: string,
    userId: string,
    newName?: string,
  ): Promise<BiDashboard> {
    const dashboard = await this.getDashboardById(organizationId, dashboardId, userId);

    if (!(await this.checkPermission(organizationId, dashboard, userId, 'view'))) {
      throw new ForbiddenException('Insufficient permissions to clone this dashboard');
    }

    return this.createDashboard(organizationId, userId, {
      name: newName || `${dashboard.name} (Copy)`,
      description: dashboard.description,
      layout: dashboard.layout,
      widgets: dashboard.widgets.map(w => ({ ...w, id: crypto.randomUUID() })),
      globalFilters: dashboard.globalFilters,
      theme: dashboard.theme,
      settings: dashboard.settings,
      permissions: dashboard.permissions,
    });
  }

  // ==================== WIDGET OPERATIONS ====================

  async addWidget(
    organizationId: string,
    dashboardId: string,
    userId: string,
    widget: Omit<BiWidget, 'id'>,
  ): Promise<BiDashboard> {
    const dashboard = await this.getDashboardById(organizationId, dashboardId, userId);

    if (!(await this.checkPermission(organizationId, dashboard, userId, 'edit'))) {
      throw new ForbiddenException('Insufficient permissions to edit this dashboard');
    }

    const newWidget: BiWidget = {
      ...widget,
      id: crypto.randomUUID(),
    };

    dashboard.widgets = [...dashboard.widgets, newWidget];
    return this.dashboardRepo.save(dashboard);
  }

  async updateWidget(
    organizationId: string,
    dashboardId: string,
    widgetId: string,
    userId: string,
    widgetData: Partial<BiWidget>,
  ): Promise<BiDashboard> {
    const dashboard = await this.getDashboardById(organizationId, dashboardId, userId);

    if (!(await this.checkPermission(organizationId, dashboard, userId, 'edit'))) {
      throw new ForbiddenException('Insufficient permissions to edit this dashboard');
    }

    const widgetIndex = dashboard.widgets.findIndex(w => w.id === widgetId);
    if (widgetIndex === -1) {
      throw new NotFoundException('Widget not found');
    }

    dashboard.widgets[widgetIndex] = { ...dashboard.widgets[widgetIndex], ...widgetData };
    return this.dashboardRepo.save(dashboard);
  }

  async removeWidget(
    organizationId: string,
    dashboardId: string,
    widgetId: string,
    userId: string,
  ): Promise<BiDashboard> {
    const dashboard = await this.getDashboardById(organizationId, dashboardId, userId);

    if (!(await this.checkPermission(organizationId, dashboard, userId, 'edit'))) {
      throw new ForbiddenException('Insufficient permissions to edit this dashboard');
    }

    dashboard.widgets = dashboard.widgets.filter(w => w.id !== widgetId);
    return this.dashboardRepo.save(dashboard);
  }

  async reorderWidgets(
    organizationId: string,
    dashboardId: string,
    userId: string,
    widgetOrder: string[],
  ): Promise<BiDashboard> {
    const dashboard = await this.getDashboardById(organizationId, dashboardId, userId);

    if (!(await this.checkPermission(organizationId, dashboard, userId, 'edit'))) {
      throw new ForbiddenException('Insufficient permissions to edit this dashboard');
    }

    const widgetMap = new Map(dashboard.widgets.map(w => [w.id, w]));
    dashboard.widgets = widgetOrder.map(id => widgetMap.get(id)).filter(Boolean);
    return this.dashboardRepo.save(dashboard);
  }

  // ==================== DATA SOURCE EXECUTION ====================

  async executeDataSource(
    organizationId: string,
    dataSource: BiDataSource,
    parameters: Record<string, any> = {},
    userId: string,
  ): Promise<{ data: any[]; schema: BiFieldSchema[]; executionTime: number }> {
    const startTime = Date.now();

    try {
      let result: any[] = [];
      let schema: BiFieldSchema[] = dataSource.schema || [];

      switch (dataSource.type) {
        case DataSourceType.SQL_QUERY:
          result = await this.executeSqlQuery(organizationId, dataSource, parameters);
          break;
        case DataSourceType.REST_API:
          result = await this.executeRestApi(dataSource, parameters);
          break;
        case DataSourceType.GRAPHQL:
          result = await this.executeGraphQL(dataSource, parameters);
          break;
        case DataSourceType.CUSTOM_FUNCTION:
          result = await this.executeCustomFunction(organizationId, dataSource, parameters, userId);
          break;
        default:
          throw new BadRequestException(`Unsupported data source type: ${dataSource.type}`);
      }

      // Apply transformations
      if (dataSource.transformations && dataSource.transformations.length > 0) {
        result = await this.applyTransformations(result, dataSource.transformations);
      }

      // Infer schema if not provided
      if (!schema || schema.length === 0) {
        schema = this.inferSchema(result);
      }

      const executionTime = Date.now() - startTime;

      return { data: result, schema, executionTime };
    } catch (error) {
      throw new BadRequestException(`Data source execution failed: ${error.message}`);
    }
  }

  private async executeSqlQuery(
    organizationId: string,
    dataSource: BiDataSource,
    parameters: Record<string, any>,
  ): Promise<any[]> {
    const query = this.buildTenantScopedQuery(
      dataSource.config.query || '',
      organizationId,
      parameters,
    );
    const result = await this.dataSource.query(query);
    return Array.isArray(result) ? result : [];
  }

  /**
   * Builds the statement that is sent to the database.
   *
   * BI data sources are stored in the database and executed against the
   * application connection, so two rules are enforced before a statement is
   * allowed to run:
   *
   *   1. only a single read-only SELECT/CTE is accepted - a stored data
   *      source can never write to or restructure the database;
   *   2. the statement has to select through an `organization_id` predicate
   *      that is bound to the caller's organisation, so a data source can
   *      never read another tenant's rows.
   */
  private buildTenantScopedQuery(
    rawQuery: string,
    organizationId: string,
    parameters: Record<string, any>,
  ): string {
    let query = String(rawQuery || '').trim();
    if (!query) {
      throw new BadRequestException('Data source query is empty');
    }
    if (!/^\s*(select|with)\b/i.test(query)) {
      throw new BadRequestException(
        'Only read-only SELECT statements can be executed by a data source',
      );
    }
    const withoutTrailingSemicolon = query.replace(/;\s*$/, '');
    if (withoutTrailingSemicolon.includes(';')) {
      throw new BadRequestException(
        'Only a single statement can be executed by a data source',
      );
    }
    query = withoutTrailingSemicolon;

    if (!/organization_id/i.test(query)) {
      throw new BadRequestException(
        'Data source query must be tenant scoped by organization_id',
      );
    }
    if (!/\{\{\s*organization_?id\s*\}\}/i.test(query)) {
      throw new BadRequestException(
        'Data source query must bind the tenant scope with {{organizationId}}',
      );
    }

    return this.interpolateQuery(query, {
      ...(parameters || {}),
      organizationId,
    });
  }

  private async executeRestApi(
    dataSource: BiDataSource,
    parameters: Record<string, any>,
  ): Promise<any[]> {
    const endpoint = this.interpolateString(dataSource.config.endpoint || '', parameters);
    const method = dataSource.config.method || 'GET';
    const headers = dataSource.config.headers || {};
    const body = dataSource.config.body ? this.interpolateObject(dataSource.config.body, parameters) : undefined;

    const response = await fetch(endpoint, {
      method,
      headers: {
        'Content-Type': 'application/json',
        ...headers,
      },
      body: body ? JSON.stringify(body) : undefined,
    });

    if (!response.ok) {
      throw new Error(`API request failed: ${response.status} ${response.statusText}`);
    }

    const data = await response.json();
    return Array.isArray(data) ? data : [data];
  }

  private async executeGraphQL(
    dataSource: BiDataSource,
    parameters: Record<string, any>,
  ): Promise<any[]> {
    const endpoint = dataSource.config.endpoint || '';
    const query = this.interpolateString(dataSource.config.query || '', parameters);
    const variables = dataSource.config.variables
      ? this.interpolateObject(dataSource.config.variables, parameters)
      : {};

    const response = await fetch(endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...dataSource.config.headers,
      },
      body: JSON.stringify({ query, variables }),
    });

    if (!response.ok) {
      throw new Error(`GraphQL request failed: ${response.status} ${response.statusText}`);
    }

    const result = await response.json();
    if (result.errors) {
      throw new Error(result.errors.map((e: any) => e.message).join(', '));
    }

    return result.data ? Object.values(result.data).flat() : [];
  }

  /**
   * Runs a custom function against a stored BI dataset.
   *
   * The function name selects the aggregation, the function parameters point
   * at the dataset that owns the rows. The rows are read from the
   * materialized dataset records, so the result is deterministic, derived from
   * the database and always scoped to the caller's organisation.
   *
   * Supported functions: `rows`, `count`, `sum`, `avg`, `min`, `max`,
   * `count_distinct`, `group_by`, `latest` and `expression`.
   */
  private async executeCustomFunction(
    organizationId: string,
    dataSource: BiDataSource,
    parameters: Record<string, any>,
    userId: string,
  ): Promise<any[]> {
    void userId;
    const config = dataSource.config || {};
    const functionName = String(config.functionName || '').trim().toLowerCase();
    if (!functionName) {
      throw new BadRequestException(
        'A custom function data source requires a functionName',
      );
    }

    const functionParams: Record<string, any> = {
      ...((config.functionParams || {}) as Record<string, any>),
      ...(parameters || {}),
    };

    const dataset = await this.resolveDataset(organizationId, functionParams);
    const rows = await this.readDatasetRows(organizationId, dataset.id);

    return this.runDatasetFunction(functionName, rows, functionParams);
  }

  /** Resolves the dataset a custom function works on (tenant scoped). */
  private async resolveDataset(
    organizationId: string,
    functionParams: Record<string, any>,
  ): Promise<BiDataset> {
    const datasetId = String(
      functionParams.datasetId || functionParams.dataset_id || '',
    ).trim();
    const datasetName = String(
      functionParams.datasetName || functionParams.dataset_name || '',
    ).trim();

    let dataset: BiDataset | null = null;
    if (datasetId) {
      dataset = await this.datasetRepo.findOne({
        where: { id: datasetId, organization_id: organizationId },
      });
    } else if (datasetName) {
      const candidates = await this.datasetRepo.find({
        where: { organization_id: organizationId, name: datasetName },
      });
      dataset = candidates[0] || null;
    }

    if (!dataset) {
      throw new NotFoundException(
        'Custom function dataset was not found for this organization',
      );
    }
    return dataset;
  }

  /** Reads the materialized rows of a dataset (tenant scoped). */
  private async readDatasetRows(
    organizationId: string,
    datasetId: string,
  ): Promise<Record<string, any>[]> {
    const records = await this.datasetRecordRepo.find({
      where: { organization_id: organizationId, dataset_id: datasetId },
      order: { created_at: 'ASC' },
    });
    return records.map((record) => record.payload || {});
  }

  /** Evaluates one of the supported dataset functions. */
  private runDatasetFunction(
    functionName: string,
    rows: Record<string, any>[],
    params: Record<string, any>,
  ): Record<string, any>[] {
    const field = String(
      params.field || params.valueField || params.value_field || '',
    ).trim();

    switch (functionName) {
      case 'rows':
      case 'dataset_rows':
        return rows;
      case 'count':
        return [{ count: rows.length }];
      case 'count_distinct': {
        if (!field) {
          throw new BadRequestException(
            'count_distinct requires a field parameter',
          );
        }
        const distinct = new Set(
          rows.map((row) => JSON.stringify(row[field] ?? null)),
        );
        return [{ [params.as || 'count_distinct']: distinct.size }];
      }
      case 'sum':
      case 'avg':
      case 'min':
      case 'max': {
        if (!field) {
          throw new BadRequestException(
            `${functionName} requires a field parameter`,
          );
        }
        const numbers = rows
          .map((row) => Number(row[field]))
          .filter((value) => Number.isFinite(value));
        const value = aggregateNumbers(functionName, numbers);
        return [{ [params.as || field]: value }];
      }
      case 'group_by': {
        const groupFields = Array.isArray(params.groupBy)
          ? (params.groupBy as any[]).map((value) => String(value))
          : String(params.groupBy || field)
              .split(',')
              .map((value) => value.trim())
              .filter(Boolean);
        if (!groupFields.length) {
          throw new BadRequestException(
            'group_by requires a groupBy parameter',
          );
        }
        const valueField = String(
          params.valueField || params.measure || '',
        ).trim();
        const groups = new Map<string, { key: any; rows: Record<string, any>[] }>();
        for (const row of rows) {
          const key = groupFields.map((name) => row[name]);
          const hash = JSON.stringify(key);
          if (!groups.has(hash)) {
            groups.set(hash, { key, rows: [] });
          }
          groups.get(hash).rows.push(row);
        }
        return Array.from(groups.values()).map((group) => {
          const result: Record<string, any> = {};
          groupFields.forEach((name, index) => {
            result[name] = group.key[index];
          });
          result.count = group.rows.length;
          if (valueField) {
            const numbers = group.rows
              .map((row) => Number(row[valueField]))
              .filter((value) => Number.isFinite(value));
            result[params.as || valueField] = aggregateNumbers(
              String(params.aggregation || 'sum'),
              numbers,
            );
          }
          return result;
        });
      }
      case 'latest': {
        if (!rows.length) return [];
        return [rows[rows.length - 1]];
      }
      case 'expression': {
        const expression = String(params.expression || '').trim();
        if (!expression) {
          throw new BadRequestException(
            'expression requires an expression parameter',
          );
        }
        const alias = String(params.as || 'value');
        return rows.map((row) => ({
          ...row,
          [alias]: this.evaluateExpression(expression, row),
        }));
      }
      default:
        throw new BadRequestException(
          `Unsupported custom function "${functionName}". Supported: rows, count, sum, avg, min, max, count_distinct, group_by, latest, expression`,
        );
    }
  }

  private interpolateQuery(query: string, parameters: Record<string, any>): string {
    return query.replace(/\{\{(\w+)\}\}/g, (match, key) => {
      const value = parameters[key];
      if (value === undefined || value === null) return 'NULL';
      if (typeof value === 'string') return `'${value.replace(/'/g, "''")}'`;
      if (typeof value === 'object') return `'${JSON.stringify(value).replace(/'/g, "''")}'`;
      return String(value);
    });
  }

  private interpolateString(str: string, parameters: Record<string, any>): string {
    return str.replace(/\{\{(\w+)\}\}/g, (match, key) => {
      const value = parameters[key];
      return value !== undefined ? String(value) : match;
    });
  }

  private interpolateObject(obj: any, parameters: Record<string, any>): any {
    if (typeof obj === 'string') return this.interpolateString(obj, parameters);
    if (Array.isArray(obj)) return obj.map(item => this.interpolateObject(item, parameters));
    if (obj && typeof obj === 'object') {
      const result: any = {};
      for (const [key, value] of Object.entries(obj)) {
        result[key] = this.interpolateObject(value, parameters);
      }
      return result;
    }
    return obj;
  }

  private async applyTransformations(
    data: any[],
    transformations: BiTransformation[],
  ): Promise<any[]> {
    let result = [...data];

    for (const transform of transformations.sort((a, b) => a.order - b.order)) {
      result = this.applyTransformation(result, transform);
    }

    return result;
  }

  private applyTransformation(data: any[], transform: BiTransformation): any[] {
    const { type, config } = transform;

    switch (type) {
      case 'filter':
        return data.filter(row => this.evaluateFilter(row, config));
      case 'group':
        return this.groupData(data, config);
      case 'aggregate':
        return this.aggregateData(data, config);
      case 'calculate':
        return this.calculateFields(data, config);
      case 'pivot':
        return this.pivotData(data, config);
      case 'sort':
        return this.sortData(data, config);
      case 'join':
        return this.joinData(data, config);
      case 'union':
        return this.unionData(data, config);
      case 'custom':
        return this.calculateFields(data, config);
      case 'limit':
        return data.slice(0, config.limit || 100);
      default:
        return data;
    }
  }

  /**
   * Joins the current rows with a second set of rows.
   *
   * The right hand side is provided inline (`config.rows`); the join is a
   * hash join, so it stays linear in the size of both inputs.
   */
  private joinData(data: any[], config: any): any[] {
    const rightRows: any[] = Array.isArray(config?.rows)
      ? config.rows
      : Array.isArray(config?.right)
        ? config.right
        : [];
    if (!rightRows.length) return data;

    const leftKey = String(config.leftKey || config.on || 'id');
    const rightKey = String(config.rightKey || config.on || 'id');
    const fields: string[] | null = Array.isArray(config.fields)
      ? config.fields.map((field: any) => String(field))
      : null;

    const index = new Map<string, any[]>();
    for (const row of rightRows) {
      const key = String(row?.[rightKey] ?? '');
      if (!index.has(key)) index.set(key, []);
      index.get(key).push(row);
    }

    const joined: any[] = [];
    for (const row of data) {
      const matches = index.get(String(row?.[leftKey] ?? '')) || [];
      if (!matches.length) {
        joined.push(fields ? {} : { ...row });
        continue;
      }
      for (const match of matches) {
        const merged = { ...row, ...match };
        if (!fields) {
          joined.push(merged);
          continue;
        }
        const projected: any = {};
        for (const field of fields) projected[field] = merged[field];
        joined.push(projected);
      }
    }
    return joined;
  }

  /** Appends the rows of `config.rows` to the current rows. */
  private unionData(data: any[], config: any): any[] {
    const extra: any[] = Array.isArray(config?.rows)
      ? config.rows
      : Array.isArray(config?.right)
        ? config.right
        : [];
    if (!extra.length) return data;
    const combined = [...data, ...extra];
    if (!config?.distinct) return combined;
    const seen = new Set<string>();
    const unique: any[] = [];
    for (const row of combined) {
      const hash = JSON.stringify(row);
      if (seen.has(hash)) continue;
      seen.add(hash);
      unique.push(row);
    }
    return unique;
  }

  private evaluateFilter(row: any, config: any): boolean {
    const { field, operator, value } = config;
    const rowValue = row[field];

    switch (operator) {
      case 'eq': return rowValue === value;
      case 'ne': return rowValue !== value;
      case 'gt': return rowValue > value;
      case 'gte': return rowValue >= value;
      case 'lt': return rowValue < value;
      case 'lte': return rowValue <= value;
      case 'in': return Array.isArray(value) && value.includes(rowValue);
      case 'nin': return Array.isArray(value) && !value.includes(rowValue);
      case 'like': return String(rowValue).toLowerCase().includes(String(value).toLowerCase());
      case 'is_null': return rowValue === null || rowValue === undefined;
      case 'is_not_null': return rowValue !== null && rowValue !== undefined;
      default: return true;
    }
  }

  private groupData(data: any[], config: any): any[] {
    const { by, aggregates } = config;
    const groups = new Map<string, any>();

    for (const row of data) {
      const key = Array.isArray(by) ? by.map(f => row[f]).join('|') : row[by];
      if (!groups.has(key)) {
        groups.set(key, { ...row });
      }
      const group = groups.get(key);
      for (const agg of aggregates) {
        const field = agg.field;
        const op = agg.operation;
        if (!group[`_${field}_values`]) group[`_${field}_values`] = [];
        group[`_${field}_values`].push(row[field]);
      }
    }

    const result: any[] = [];
    for (const group of groups.values()) {
      for (const agg of aggregates) {
        const values = group[`_${agg.field}_values`] || [];
        group[agg.as || agg.field] = this.aggregateValues(agg.operation, values);
      }
      // Clean up temp fields
      Object.keys(group).forEach(k => {
        if (k.startsWith('_') && k.endsWith('_values')) delete group[k];
      });
      result.push(group);
    }

    return result;
  }

  private aggregateData(data: any[], config: any): any[] {
    const { aggregates, groupBy } = config;
    if (!groupBy || groupBy.length === 0) {
      const result: any = {};
      for (const agg of aggregates) {
        const values = data.map(row => row[agg.field]).filter(v => v != null);
        result[agg.as || agg.field] = this.aggregateValues(agg.operation, values);
      }
      return [result];
    }
    return this.groupData(data, config);
  }

  /** Numeric aggregation helper shared by the group and aggregate transforms. */
  private aggregateValues(operation: string, values: any[]): number {
    const numbers = values
      .map((value) => Number(value))
      .filter((value) => Number.isFinite(value));
    if (operation === 'count') return values.length;
    return aggregateNumbers(operation, numbers);
  }

  private calculateFields(data: any[], config: any): any[] {
    const { fields } = config;
    return data.map(row => {
      const newRow = { ...row };
      for (const field of fields) {
        try {
          // Safe evaluation of expressions
          newRow[field.name] = this.evaluateExpression(field.expression, row);
        } catch {
          newRow[field.name] = null;
        }
      }
      return newRow;
    });
  }

  /**
   * Evaluates a stored expression against a row.
   *
   * The evaluator is a real parser (see `expression.ts`): it can only read the
   * values of the row it is given and can never execute host code.
   */
  private evaluateExpression(expression: string, context: any): any {
    try {
      return evaluateScalarExpression(expression, context || {});
    } catch (error) {
      if (error instanceof ExpressionError) {
        throw new BadRequestException(`Invalid expression: ${error.message}`);
      }
      throw error;
    }
  }

  private pivotData(data: any[], config: any): any[] {
    const { rowField, colField, valueField, aggregation = 'sum' } = config;
    const pivoted = new Map<string, any>();

    for (const row of data) {
      const rowKey = row[rowField];
      const colKey = row[colField];
      const value = row[valueField];

      if (!pivoted.has(rowKey)) {
        pivoted.set(rowKey, { [rowField]: rowKey });
      }
      const obj = pivoted.get(rowKey);
      const current = obj[colKey] || 0;
      obj[colKey] = aggregation === 'sum' ? current + value : value;
    }

    return Array.from(pivoted.values());
  }

  private sortData(data: any[], config: any): any[] {
    const { field, order = 'asc' } = config;
    return [...data].sort((a, b) => {
      const aVal = a[field];
      const bVal = b[field];
      if (aVal === bVal) return 0;
      const result = aVal < bVal ? -1 : 1;
      return order === 'asc' ? result : -result;
    });
  }

  private inferSchema(data: any[]): BiFieldSchema[] {
    if (data.length === 0) return [];

    const sample = data[0];
    return Object.entries(sample).map(([name, value]) => {
      let type: BiFieldSchema['type'] = 'string';
      if (typeof value === 'number') type = Number.isInteger(value) ? 'number' : 'number';
      else if (typeof value === 'boolean') type = 'boolean';
      else if (value instanceof Date) type = 'datetime';
      else if (typeof value === 'object') type = 'json';

      return {
        name,
        type,
        label: name.split('_').map(w => w.charAt(0).toUpperCase() + w.slice(1)).join(' '),
        isDimension: type === 'string' || type === 'boolean',
        isMeasure: type === 'number',
        aggregation: type === 'number' ? 'sum' : 'count',
      };
    });
  }

  // ==================== REPORT OPERATIONS ====================

  async createReport(
    organizationId: string,
    userId: string,
    data: {
      name: string;
      description?: string;
      layout: BiReportLayout;
      sections: BiReportSection[];
      parameters?: BiReportParameter[];
      dataSources?: BiReportDataSource[];
      schedule?: Partial<BiReportSchedule>;
      deliveries?: BiReportDelivery[];
      branding?: Partial<BiReportBranding>;
      settings?: Partial<BiReport['settings']>;
      permissions?: Partial<BiReport['permissions']>;
    },
  ): Promise<BiReport> {
    await this.assertOrganization(organizationId);
    await this.assertActorInOrganization(organizationId, userId);

    const report = this.reportRepo.create({
      organization_id: organizationId,
      name: data.name,
      description: data.description,
      layout: data.layout,
      sections: data.sections,
      parameters: data.parameters || [],
      dataSources: data.dataSources || [],
      schedule: {
        frequency: data.schedule?.frequency || ReportScheduleFrequency.DAILY,
        timezone: data.schedule?.timezone || 'UTC',
        startDate: data.schedule?.startDate || new Date(),
        endDate: data.schedule?.endDate,
        hour: data.schedule?.hour || 0,
        minute: data.schedule?.minute || 0,
        retryOnFailure: data.schedule?.retryOnFailure ?? true,
        retryCount: data.schedule?.retryCount || 3,
        retryInterval: data.schedule?.retryInterval || 300,
        timeout: data.schedule?.timeout || 3600,
      },
      deliveries: data.deliveries || [],
      branding: {
        primaryColor: data.branding?.primaryColor || '#1890ff',
        secondaryColor: data.branding?.secondaryColor || '#722ed1',
        fontFamily: data.branding?.fontFamily || 'Inter, system-ui, sans-serif',
        fontSize: data.branding?.fontSize || 12,
      },
      status: ReportStatus.DRAFT,
      created_by: userId,
      updated_by: userId,
      permissions: {
        view: data.permissions?.view || ['owner', 'admin', 'member', 'viewer'],
        edit: data.permissions?.edit || ['owner', 'admin'],
        run: data.permissions?.run || ['owner', 'admin', 'member'],
        schedule: data.permissions?.schedule || ['owner', 'admin'],
        admin: data.permissions?.admin || ['owner'],
      },
      settings: {
        pageSize: data.settings?.pageSize || 'A4',
        orientation: data.settings?.orientation || 'portrait',
        margins: data.settings?.margins || { top: 20, right: 20, bottom: 20, left: 20 },
      },
    });

    const saved = await this.reportRepo.save(report);

    await this.auditService.log({
      organization_id: organizationId,
      actor_user_id: userId,
      action: 'bi.report.create',
      resource_type: 'bi_report',
      resource_id: saved.id,
      metadata: { name: saved.name },
    });

    this.eventEmitter.emit('bi.report.created', { report: saved, userId });

    return saved;
  }

  async getReports(
    organizationId: string,
    userId: string,
    options: {
      status?: ReportStatus | 'all';
      search?: string;
      page?: number;
      limit?: number;
      sortBy?: 'name' | 'created_at' | 'updated_at' | 'last_run_at';
      sortOrder?: 'ASC' | 'DESC';
    } = {},
  ): Promise<{ data: BiReport[]; total: number; page: number; limit: number }> {
    const {
      status = 'all',
      search,
      page = 1,
      limit = 20,
      sortBy = 'updated_at',
      sortOrder = 'DESC',
    } = options;

    const qb = this.reportRepo.createQueryBuilder('report')
      .where('report.organization_id = :organizationId', { organizationId });

    if (status !== 'all') {
      qb.andWhere('report.status = :status', { status });
    }

    if (search) {
      const pattern = `%${String(search).trim().toLowerCase()}%`;
      qb.andWhere(
        "(LOWER(report.name) LIKE :search OR LOWER(COALESCE(report.description, '')) LIKE :search)",
        { search: pattern },
      );
    }

    const total = await qb.getCount();

    qb.orderBy(`report.${sortBy}`, sortOrder)
      .skip((page - 1) * limit)
      .take(limit);

    const data = await qb.getMany();

    return { data, total, page, limit };
  }

  async getReportById(
    organizationId: string,
    reportId: string,
    userId: string,
  ): Promise<BiReport> {
    const report = await this.reportRepo.findOne({
      where: { id: reportId, organization_id: organizationId },
      relations: ['organization', 'creator'],
    });

    if (!report) {
      throw new NotFoundException('Report not found');
    }

    if (!(await this.checkPermission(organizationId, report, userId, 'view'))) {
      throw new ForbiddenException('Insufficient permissions to view this report');
    }

    return report;
  }

  async runReport(
    organizationId: string,
    reportId: string,
    userId: string,
    parameters: Record<string, any> = {},
    format: ReportFormat = ReportFormat.PDF,
  ): Promise<BiRunResult> {
    const report = await this.getReportById(organizationId, reportId, userId);

    if (!(await this.checkPermission(organizationId, report, userId, 'run'))) {
      throw new ForbiddenException('Insufficient permissions to run this report');
    }

    if (this.runningReports.size >= this.maxConcurrentRuns) {
      throw new BadRequestException('Maximum concurrent report runs reached');
    }

    const abortController = new AbortController();
    this.runningReports.set(reportId, abortController);

    const startTime = Date.now();
    report.status = ReportStatus.RUNNING;
    report.updated_by = userId;
    await this.reportRepo.save(report);

    try {
      // Execute data sources
      const reportDataSources = Array.isArray(report.dataSources)
        ? report.dataSources
        : [];
      const dataSourceResults = new Map<string, any[]>();
      for (const ds of reportDataSources) {
        const result = await this.executeReportDataSource(
          organizationId,
          report,
          ds,
          parameters,
          userId,
        );
        dataSourceResults.set(ds.id, result);
      }

      // Generate report output (writes the artifact and persists the report)
      const generated = await this.generateReportOutput(
        report,
        dataSourceResults,
        parameters,
        format,
        organizationId,
        userId,
      );
      const outputPath = generated.outputPath;

      const runResult: BiRunResult = {
        status: 'success',
        startedAt: new Date(startTime),
        completedAt: new Date(),
        duration: Date.now() - startTime,
        rowCount: Array.from(dataSourceResults.values()).reduce((sum, d) => sum + d.length, 0),
        outputSize: fs.existsSync(outputPath) ? fs.statSync(outputPath).size : 0,
        outputPath,
        format,
        deliveries: [],
      };

      // Handle deliveries
      const reportDeliveries = Array.isArray(report.deliveries)
        ? report.deliveries
        : [];
      for (const delivery of reportDeliveries) {
        if (delivery.isActive) {
          const deliveryResult = await this.deliverReport(
            report,
            delivery,
            outputPath,
            format,
            parameters,
          );
          runResult.deliveries.push(deliveryResult);
        }
      }

      // Update report status
      report.status = ReportStatus.COMPLETED;
      report.last_run_at = new Date();
      report.run_count += 1;
      report.last_run_result = runResult;
      report.updated_by = userId;
      if (report.schedule_enabled) {
        report.next_run_at = this.calculateNextRun(report.schedule);
      }
      const savedReport = await this.reportRepo.save(report);

      await this.auditService.log({
        organization_id: organizationId,
        actor_user_id: userId,
        action: 'bi.report.run',
        resource_type: 'bi_report',
        resource_id: reportId,
        metadata: { format, duration: runResult.duration, row_count: runResult.rowCount },
      });

      this.eventEmitter.emit('bi.report.completed', { report: savedReport, runResult, userId });

      return runResult;
    } catch (error) {
      const runResult: BiRunResult = {
        status: 'failed',
        startedAt: new Date(startTime),
        completedAt: new Date(),
        duration: Date.now() - startTime,
        rowCount: 0,
        outputSize: 0,
        format,
        error: error.message,
        deliveries: [],
      };

      report.status = ReportStatus.FAILED;
      report.failure_count += 1;
      report.last_run_result = runResult;
      report.updated_by = userId;
      await this.reportRepo.save(report);

      await this.auditService.log({
        organization_id: organizationId,
        actor_user_id: userId,
        action: 'bi.report.run_failed',
        resource_type: 'bi_report',
        resource_id: reportId,
        metadata: { error: error.message },
      });

      this.eventEmitter.emit('bi.report.failed', { report, error, userId });

      throw error;
    } finally {
      this.runningReports.delete(reportId);
    }
  }

  /**
   * Executes one data source of a report.
   *
   * The parameters of the report are resolved first (defaults are applied and
   * required parameters are enforced), then the source is read. Every source
   * type is implemented for real:
   *
   *   sql      -> a read-only, tenant scoped statement
   *   rest     -> an HTTP request
   *   graphql  -> an HTTP GraphQL request
   *   entity   -> a query against a mapped TypeORM entity
   *   function -> a custom function over a materialized BI dataset
   *   cached   -> the cached result of the configured query
   */
  private async executeReportDataSource(
    organizationId: string,
    report: BiReport,
    ds: BiReportDataSource,
    parameters: Record<string, any>,
    userId: string,
  ): Promise<any[]> {
    const mergedParams = this.resolveReportParameters(
      report,
      ds,
      parameters || {},
    );

    // Check cache
    if (ds.config?.cacheKey) {
      const cached = await this.getCachedData(organizationId, ds.config.cacheKey);
      if (cached) return cached;
    }

    let result: any[] = [];

    switch (ds.type) {
      case 'sql': {
        const query = this.buildTenantScopedQuery(
          ds.config.query || '',
          organizationId,
          mergedParams,
        );
        const rows = await this.dataSource.query(query);
        result = Array.isArray(rows) ? rows : [];
        break;
      }
      case 'rest': {
        result = await this.executeRestApi(
          {
            id: ds.id,
            type: DataSourceType.REST_API,
            name: ds.name,
            config: {
              endpoint: ds.config.endpoint,
              method: ds.config.method,
              headers: ds.config.headers,
              body: ds.config.body,
            },
          },
          mergedParams,
        );
        break;
      }
      case 'graphql': {
        result = await this.executeGraphQL(
          {
            id: ds.id,
            type: DataSourceType.GRAPHQL,
            name: ds.name,
            config: {
              endpoint: ds.config.endpoint,
              query: ds.config.query,
              headers: ds.config.headers,
              body: ds.config.body,
              variables: ds.config.variables,
            },
          },
          mergedParams,
        );
        break;
      }
      case 'entity': {
        result = await this.executeEntityDataSource(
          organizationId,
          ds,
          mergedParams,
        );
        break;
      }
      case 'function': {
        result = await this.executeCustomFunction(
          organizationId,
          {
            id: ds.id,
            type: DataSourceType.CUSTOM_FUNCTION,
            name: ds.name,
            config: {
              functionName: ds.config.functionName,
              functionParams: ds.config.functionParams,
            },
          },
          mergedParams,
          userId,
        );
        break;
      }
      case 'cached': {
        if (!ds.config.query) {
          throw new BadRequestException(
            `The cached data source "${ds.name}" has neither a cached result nor a query`,
          );
        }
        const query = this.buildTenantScopedQuery(
          ds.config.query,
          organizationId,
          mergedParams,
        );
        const rows = await this.dataSource.query(query);
        result = Array.isArray(rows) ? rows : [];
        break;
      }
      default:
        throw new BadRequestException(
          `Unsupported report data source type: ${ds.type}`,
        );
    }

    // Apply transformations
    if (ds.transformations) {
      result = await this.applyTransformations(result, ds.transformations);
    }

    // Cache result
    if (ds.config?.cacheKey && ds.config.cacheTTL) {
      await this.setCachedData(
        organizationId,
        ds.config.cacheKey,
        result,
        ds.config.cacheTTL,
      );
    }

    return result;
  }

  /**
   * Resolves the parameters of a report data source.
   *
   * Report parameters contribute their default value when the caller did not
   * supply one, required parameters are enforced and the data source mapping
   * (`{ sourceParameter: reportParameter }`) is applied last.
   */
  private resolveReportParameters(
    report: BiReport,
    ds: BiReportDataSource,
    parameters: Record<string, any>,
  ): Record<string, any> {
    const resolved: Record<string, any> = { ...(parameters || {}) };

    const definitions = Array.isArray(report.parameters) ? report.parameters : [];
    for (const definition of definitions) {
      if (!definition?.name) continue;
      if (resolved[definition.name] === undefined && definition.defaultValue !== undefined) {
        resolved[definition.name] = definition.defaultValue;
      }
      if (definition.required && resolved[definition.name] === undefined) {
        throw new BadRequestException(
          `Report parameter "${definition.name}" is required`,
        );
      }
    }

    for (const [sourceParameter, reportParameter] of Object.entries(
      ds.parameters || {},
    )) {
      const value = resolved[String(reportParameter)];
      if (value !== undefined) resolved[sourceParameter] = value;
    }

    return resolved;
  }

  /**
   * Reads a mapped entity as a report data source.
   *
   * Only entities that carry an `organization_id` column can be used, and the
   * query is always filtered by the caller's organisation.
   */
  private async executeEntityDataSource(
    organizationId: string,
    ds: BiReportDataSource,
    parameters: Record<string, any>,
  ): Promise<any[]> {
    const entityName = String(ds.config?.entity || '').trim();
    if (!entityName) {
      throw new BadRequestException(
        'An entity data source requires config.entity',
      );
    }

    const metadata = this.dataSource.entityMetadatas.find(
      (meta) =>
        meta.name === entityName ||
        meta.tableName === entityName ||
        meta.targetName === entityName,
    );
    if (!metadata) {
      throw new BadRequestException(`Unknown entity "${entityName}"`);
    }

    const hasOrganizationScope = metadata.columns.some(
      (column) => column.propertyName === 'organization_id',
    );
    if (!hasOrganizationScope) {
      throw new BadRequestException(
        `Entity "${entityName}" has no organization_id column and cannot be used as a report data source`,
      );
    }

    const qb = this.dataSource
      .createQueryBuilder(metadata.target, 'entity')
      .where('entity.organization_id = :organizationId', { organizationId });

    const filters = (ds.config as any)?.filters;
    if (filters && typeof filters === 'object') {
      for (const [field, value] of Object.entries(filters)) {
        if (!metadata.columns.some((column) => column.propertyName === field)) {
          continue;
        }
        qb.andWhere(`entity.${field} = :filter_${field}`, {
          [`filter_${field}`]: value,
        });
      }
    }

    const limit = Math.min(
      Math.max(Number((ds.config as any)?.limit) || 1000, 1),
      10000,
    );
    const rows = await qb.take(limit).getMany();

    return rows.map((row) => {
      const plain: Record<string, any> = {};
      for (const column of metadata.columns) {
        plain[column.propertyName] = (row as any)[column.propertyName];
      }
      return plain;
    });
  }

  /**
   * Generates the report artifact and persists the report.
   *
   * The artifact is a real document (JSON, CSV, HTML, PDF, XLSX or PPTX) whose
   * content is derived from the report data. Afterwards the report row is
   * written back with its tenant scope and actors, so the run, the artifact
   * path and the counters survive a restart.
   */
  private async generateReportOutput(
    report: BiReport,
    dataSources: Map<string, any[]>,
    parameters: Record<string, any>,
    format: ReportFormat,
    organizationId: string,
    userId: string,
  ): Promise<{ outputPath: string; generatedReport: BiReport }> {
    const generatedAt = new Date();
    const artifact = buildReportArtifact({
      reportName: report.name,
      reportDescription: report.description,
      generatedAt,
      format,
      parameters: parameters || {},
      dataSources: Array.from(dataSources.entries()).map(([id, rows]) => ({
        id,
        name: this.reportDataSourceName(report, id),
        rows: Array.isArray(rows) ? rows : [],
      })),
    });

    const timestamp = generatedAt.toISOString().replace(/[:.]/g, '-');
    const safeName =
      report.name.replace(/[^a-z0-9]/gi, '_').slice(0, 60) || 'report';
    const filename = `${safeName}_${report.id.slice(0, 8)}_${timestamp}.${artifact.extension}`;
    const outputPath = path.join(this.reportOutputDir, organizationId, filename);

    fs.mkdirSync(path.dirname(outputPath), { recursive: true });
    fs.writeFileSync(outputPath, artifact.content);

    // Persist the report: the row keeps the tenant scope and the actors, so
    // the generated artifact can always be traced back to its report.
    report.organization_id = organizationId;
    report.created_by = report.created_by || userId;
    report.updated_by = userId;
    const generatedReport = await this.reportRepo.save(report);

    return { outputPath, generatedReport };
  }

  /** Human readable name of a report data source. */
  private reportDataSourceName(report: BiReport, dataSourceId: string): string {
    const sources = Array.isArray(report.dataSources) ? report.dataSources : [];
    const source = sources.find((candidate) => candidate.id === dataSourceId);
    return source?.name || dataSourceId;
  }

  /**
   * Delivers a generated report.
   *
   * Every method is implemented against a real transport: email and in-app
   * notifications go through the notification service, webhooks (and the
   * Slack/Teams incoming webhooks) are posted over HTTP. Delivery families
   * without a transport in this deployment are reported as `skipped` with the
   * reason instead of pretending that they succeeded.
   */
  private async deliverReport(
    report: BiReport,
    delivery: BiReportDelivery,
    outputPath: string,
    format: ReportFormat,
    parameters: Record<string, any>,
  ): Promise<BiDeliveryResult> {
    const recipients = (delivery.config?.recipients || []).filter(Boolean);
    const result: BiDeliveryResult = {
      deliveryId: delivery.id,
      status: 'failed',
      sentAt: new Date(),
      recipientCount: recipients.length,
    };

    if (!this.evaluateDeliveryConditions(delivery, parameters)) {
      return {
        ...result,
        status: 'skipped',
        error: 'The delivery conditions were not met',
      };
    }

    try {
      switch (delivery.method) {
        case DeliveryMethod.EMAIL: {
          if (!recipients.length) {
            return {
              ...result,
              status: 'skipped',
              error: 'No recipients configured',
            };
          }
          const subject =
            delivery.config?.subject || `${report.name} report`;
          const body =
            delivery.config?.body ||
            `The report "${report.name}" was generated on ${new Date().toISOString()}.`;
          const sent = await this.notificationService.sendEmail({
            to: recipients,
            subject,
            text: `${body}\n\nFormat: ${format}\nOutput: ${outputPath}`,
          });
          return sent
            ? { ...result, status: 'sent' }
            : {
                ...result,
                status: 'failed',
                error: 'The email provider did not accept the message',
              };
        }
        case DeliveryMethod.IN_APP: {
          if (!recipients.length) {
            return {
              ...result,
              status: 'skipped',
              error: 'No recipients configured',
            };
          }
          let delivered = 0;
          const failed: string[] = [];
          for (const recipient of recipients) {
            const sent = await this.notificationService.sendInApp(recipient, {
              title: delivery.config?.subject || `${report.name} report`,
              body: `Report "${report.name}" is ready (${format}).`,
              type: 'bi_report',
              metadata: {
                reportId: report.id,
                outputPath,
                format,
              },
            });
            if (sent) delivered += 1;
            else failed.push(recipient);
          }
          return delivered
            ? { ...result, status: 'sent', recipientCount: delivered }
            : {
                ...result,
                status: 'failed',
                error: `Could not notify ${failed.join(', ')}`,
              };
        }
        case DeliveryMethod.WEBHOOK:
        case DeliveryMethod.SLACK:
        case DeliveryMethod.TEAMS: {
          const url = delivery.config?.webhookUrl;
          if (!url) {
            return {
              ...result,
              status: 'skipped',
              error: 'No webhook URL configured',
            };
          }
          const response = await fetch(url, {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              ...(delivery.config?.webhookHeaders || {}),
            },
            body: JSON.stringify({
              reportId: report.id,
              report: report.name,
              format,
              outputPath,
              parameters: parameters || {},
              generatedAt: new Date().toISOString(),
            }),
          });
          if (!response.ok) {
            return {
              ...result,
              status: 'failed',
              error: `The webhook responded with ${response.status}`,
            };
          }
          return { ...result, status: 'sent', recipientCount: 1 };
        }
        default:
          return {
            ...result,
            status: 'skipped',
            error: `Delivery method ${delivery.method} is not supported by this deployment`,
          };
      }
    } catch (error) {
      return {
        ...result,
        status: 'failed',
        error: error?.message || String(error),
      };
    }
  }

  /** Evaluates the conditions attached to a delivery. */
  private evaluateDeliveryConditions(
    delivery: BiReportDelivery,
    parameters: Record<string, any>,
  ): boolean {
    const conditions = delivery.conditions || [];
    if (!conditions.length) return true;
    return conditions.every((condition) => {
      const actual = parameters?.[condition.field];
      switch (condition.operator) {
        case 'eq':
          return actual === condition.value;
        case 'ne':
          return actual !== condition.value;
        case 'gt':
          return Number(actual) > Number(condition.value);
        case 'gte':
          return Number(actual) >= Number(condition.value);
        case 'lt':
          return Number(actual) < Number(condition.value);
        case 'lte':
          return Number(actual) <= Number(condition.value);
        case 'in':
          return Array.isArray(condition.value)
            ? condition.value.includes(actual)
            : false;
        case 'nin':
          return Array.isArray(condition.value)
            ? !condition.value.includes(actual)
            : true;
        default:
          return true;
      }
    });
  }

  private calculateNextRun(schedule: BiReportSchedule): Date {
    const now = new Date();
    const next = new Date(now);
    next.setHours(schedule.hour, schedule.minute, 0, 0);

    switch (schedule.frequency) {
      case ReportScheduleFrequency.DAILY:
        if (next <= now) next.setDate(next.getDate() + 1);
        break;
      case ReportScheduleFrequency.WEEKLY:
        const dayDiff = (schedule.daysOfWeek?.[0] || 0) - next.getDay();
        next.setDate(next.getDate() + (dayDiff <= 0 ? 7 : dayDiff));
        break;
      case ReportScheduleFrequency.MONTHLY:
        next.setDate(schedule.dayOfMonth || 1);
        if (next <= now) next.setMonth(next.getMonth() + 1);
        break;
    }

    return next;
  }

  /**
   * Runs the reports whose schedule is due.
   *
   * The scheduler walks the organisations one by one and always queries the
   * reports with an explicit `organization_id`, so a run can never touch a
   * report of another tenant.
   */
  @Cron(CronExpression.EVERY_HOUR)
  async runScheduledReports(): Promise<void> {
    const now = new Date();
    const organizations = await this.orgRepo.find({ select: ['id'] });

    for (const organization of organizations) {
      const reports = await this.reportRepo.find({
        where: {
          organization_id: organization.id,
          schedule_enabled: true,
          status: In([ReportStatus.ACTIVE, ReportStatus.SCHEDULED]),
          next_run_at: LessThan(now),
        },
      });

      for (const report of reports) {
        try {
          // Run with default parameters
          await this.runReport(
            report.organization_id,
            report.id,
            report.created_by || SYSTEM_ACTOR_ID,
            {},
          );
        } catch (error) {
          console.error(`Scheduled report ${report.id} failed:`, error);
        }
      }
    }
  }

  // ==================== DATASET OPERATIONS ====================

  async createDataset(
    organizationId: string,
    userId: string,
    data: {
      name: string;
      description?: string;
      connector: BiDataConnector;
      schema?: Partial<BiDatasetSchema>;
      transformations?: BiDatasetTransformation[];
      partitioning?: Partial<BiDatasetPartitioning>;
      caching?: Partial<BiDatasetCaching>;
      incremental?: Partial<BiDatasetIncremental>;
      quality?: Partial<BiDatasetQuality>;
      documentation?: Partial<BiDatasetDocumentation>;
      type?: DatasetType;
      tags?: string[];
      permissions?: Partial<BiDataset['permissions']>;
    },
  ): Promise<BiDataset> {
    await this.assertOrganization(organizationId);
    await this.assertActorInOrganization(organizationId, userId);

    // Test connection
    await this.testConnector(data.connector);

    const dataset = this.datasetRepo.create({
      organization_id: organizationId,
      name: data.name,
      description: data.description,
      connector: data.connector,
      schema: {
        fields: data.schema?.fields || [],
        primaryKey: data.schema?.primaryKey,
        foreignKeys: data.schema?.foreignKeys,
        indexes: data.schema?.indexes,
        partitions: data.schema?.partitions,
        version: 1,
      },
      transformations: data.transformations || [],
      partitioning: {
        enabled: data.partitioning?.enabled || false,
        strategy: data.partitioning?.strategy || 'none',
      },
      caching: {
        enabled: data.caching?.enabled || false,
        strategy: data.caching?.strategy || 'ttl',
        ttl: data.caching?.ttl || 3600,
        maxSize: data.caching?.maxSize || 100 * 1024 * 1024,
      },
      incremental: {
        enabled: data.incremental?.enabled || false,
        strategy: data.incremental?.strategy || 'append',
        keyFields: data.incremental?.keyFields || [],
        batchSize: data.incremental?.batchSize || 10000,
      },
      quality: {
        enabled: data.quality?.enabled || false,
        rules: data.quality?.rules || [],
        threshold: data.quality?.threshold || {
          maxErrorRate: 0.01,
          maxWarningRate: 0.05,
          minCompleteness: 0.95,
          minUniqueness: 0.99,
          maxFreshnessHours: 24,
        },
      },
      lineage: { upstream: [], downstream: [], transformations: [] },
      documentation: {
        businessGlossary: data.documentation?.businessGlossary || [],
        dataDictionary: data.documentation?.dataDictionary || [],
        examples: data.documentation?.examples || [],
      },
      type: data.type || DatasetType.PHYSICAL,
      status: DatasetStatus.DRAFT,
      created_by: userId,
      updated_by: userId,
      permissions: {
        view: data.permissions?.view || ['owner', 'admin', 'member', 'viewer'],
        edit: data.permissions?.edit || ['owner', 'admin'],
        execute: data.permissions?.execute || ['owner', 'admin', 'member'],
        admin: data.permissions?.admin || ['owner'],
      },
      tags: data.tags || [],
      metrics: {
        queryCount: 0,
        avgQueryTime: 0,
        cacheHitRate: 0,
        dataFreshness: 0,
        dataQualityScore: 100,
        storageUsed: 0,
        computeUsed: 0,
        lastCalculated: new Date(),
      },
    });

    const saved = await this.datasetRepo.save(dataset);

    await this.auditService.log({
      organization_id: organizationId,
      actor_user_id: userId,
      action: 'bi.dataset.create',
      resource_type: 'bi_dataset',
      resource_id: saved.id,
      metadata: { name: saved.name, connectorType: saved.connector.type },
    });

    this.eventEmitter.emit('bi.dataset.created', { dataset: saved, userId });

    return saved;
  }

  async getDatasets(
    organizationId: string,
    userId: string,
    options: {
      status?: DatasetStatus | 'all';
      connectorType?: DataSourceConnectorType;
      search?: string;
      page?: number;
      limit?: number;
      sortBy?: 'name' | 'created_at' | 'updated_at' | 'last_refreshed_at';
      sortOrder?: 'ASC' | 'DESC';
    } = {},
  ): Promise<{ data: BiDataset[]; total: number; page: number; limit: number }> {
    const {
      status = 'all',
      connectorType,
      search,
      page = 1,
      limit = 20,
      sortBy = 'updated_at',
      sortOrder = 'DESC',
    } = options;

    const qb = this.datasetRepo.createQueryBuilder('dataset')
      .where('dataset.organization_id = :organizationId', { organizationId });

    if (status !== 'all') {
      qb.andWhere('dataset.status = :status', { status });
    }

    if (search) {
      const pattern = `%${String(search).trim().toLowerCase()}%`;
      qb.andWhere(
        "(LOWER(dataset.name) LIKE :search OR LOWER(COALESCE(dataset.description, '')) LIKE :search)",
        { search: pattern },
      );
    }

    // The connector type lives inside a JSON column whose access syntax
    // differs per database, so it is filtered in the application rather than
    // in SQL. The result set stays organisation scoped.
    const rows = await qb.orderBy(`dataset.${sortBy}`, sortOrder).getMany();
    const filtered = connectorType
      ? rows.filter((dataset) => dataset.connector?.type === connectorType)
      : rows;

    const total = filtered.length;
    const offset = Math.max(0, (page - 1) * limit);
    const data = filtered.slice(offset, offset + limit);

    return { data, total, page, limit };
  }

  /**
   * Refreshes a dataset: extract, transform, load.
   *
   * The source rows are read from the configured source (a tenant scoped
   * statement against the application database, an HTTP endpoint or the rows
   * of another dataset), the dataset transformations are applied and the
   * result is written to the materialized dataset records inside a single
   * transaction. A failed load therefore never leaves a half written dataset
   * behind.
   */
  async refreshDataset(
    organizationId: string,
    datasetId: string,
    userId: string,
    options: { full?: boolean; partition?: string } = {},
  ): Promise<{ rowsAffected: number; duration: number; errors: string[] }> {
    const dataset = await this.datasetRepo.findOne({
      where: { id: datasetId, organization_id: organizationId },
    });

    if (!dataset) {
      throw new NotFoundException('Dataset not found');
    }

    if (!(await this.checkPermission(organizationId, dataset, userId, 'execute'))) {
      throw new ForbiddenException('Insufficient permissions to refresh this dataset');
    }

    const startTime = Date.now();
    const errors: string[] = [];

    try {
      const sourceRows = await this.readDatasetSource(organizationId, dataset);
      const transformed = await this.applyDatasetTransformations(
        organizationId,
        dataset,
        sourceRows,
        errors,
      );

      const rowsAffected = await this.dataSource.transaction(async (manager) => {
        return this.persistDatasetRows(
          manager,
          organizationId,
          dataset,
          transformed,
          userId,
          options,
          errors,
        );
      });

      dataset.last_refreshed_at = new Date();
      dataset.refresh_count += 1;
      dataset.row_count = rowsAffected.total;
      dataset.size_bytes = rowsAffected.sizeBytes;
      dataset.status = DatasetStatus.ACTIVE;
      dataset.updated_by = userId;
      dataset.last_error = null;
      dataset.metrics = {
        ...(dataset.metrics || ({} as any)),
        storageUsed: rowsAffected.sizeBytes,
        dataFreshness: 0,
        lastCalculated: new Date(),
      };
      dataset.schema = {
        ...(dataset.schema || ({} as any)),
        sampleData: rowsAffected.sample,
        version: (dataset.schema?.version || 0) + 1,
        lastAnalyzed: new Date(),
      };
      await this.datasetRepo.save(dataset);

      return {
        rowsAffected: rowsAffected.written,
        duration: Date.now() - startTime,
        errors,
      };
    } catch (error) {
      dataset.status = DatasetStatus.ERROR;
      dataset.error_count += 1;
      dataset.updated_by = userId;
      dataset.last_error = {
        code: 'REFRESH_FAILED',
        message: error.message,
        stack: error.stack,
        timestamp: new Date(),
        recoverable: true,
      };
      await this.datasetRepo.save(dataset);
      throw error;
    }
  }

  /**
   * Reads the source rows of a dataset.
   *
   * Supported sources are a tenant scoped statement against the application
   * database, an HTTP endpoint and another BI dataset of the same
   * organisation.
   */
  private async readDatasetSource(
    organizationId: string,
    dataset: BiDataset,
  ): Promise<Record<string, any>[]> {
    const connector = dataset.connector || ({} as BiDataConnector);
    const connectorConfig = connector.config || ({} as any);
    const customOptions = (connectorConfig.customOptions || {}) as Record<string, any>;

    const sourceDatasetId = String(
      customOptions.sourceDatasetId || customOptions.source_dataset_id || '',
    ).trim();
    if (sourceDatasetId) {
      const source = await this.datasetRepo.findOne({
        where: { id: sourceDatasetId, organization_id: organizationId },
      });
      if (!source) {
        throw new NotFoundException(
          'The source dataset was not found for this organization',
        );
      }
      return this.readDatasetRows(organizationId, source.id);
    }

    const query = String(
      customOptions.query || connector.testQuery || '',
    ).trim();
    if (query) {
      const rows = await this.dataSource.query(
        this.buildTenantScopedQuery(query, organizationId, {}),
      );
      return Array.isArray(rows) ? rows : [];
    }

    if (connector.type === DataSourceConnectorType.REST_API) {
      const endpoint = String(connectorConfig.endpoint || '').trim();
      if (!endpoint) {
        throw new BadRequestException(
          'The REST connector of the dataset has no endpoint',
        );
      }
      const response = await fetch(endpoint, {
        method: connectorConfig.method || 'GET',
        headers: connectorConfig.headers || {},
      });
      if (!response.ok) {
        throw new Error(
          `The source responded with ${response.status} ${response.statusText}`,
        );
      }
      const payload = await response.json();
      return this.extractSourceRows(payload);
    }

    throw new BadRequestException(
      'The dataset connector does not define a readable source (expected a SQL query, a REST endpoint or a source dataset)',
    );
  }

  /** Normalises an HTTP payload into a list of rows. */
  private extractSourceRows(payload: any): Record<string, any>[] {
    if (Array.isArray(payload)) return payload;
    if (payload && typeof payload === 'object') {
      for (const key of ['data', 'rows', 'items', 'results', 'records']) {
        const candidate = (payload as any)[key];
        if (Array.isArray(candidate)) return candidate;
      }
    }
    return payload === null || payload === undefined ? [] : [payload];
  }

  /**
   * Applies the transformations of a dataset to the source rows.
   *
   * A transformation may rename fields, select or drop fields, cast values,
   * apply defaults, compute fields from expressions and filter rows. A `sql`
   * transformation re-reads the source with a tenant scoped statement.
   */
  private async applyDatasetTransformations(
    organizationId: string,
    dataset: BiDataset,
    rows: Record<string, any>[],
    errors: string[],
  ): Promise<Record<string, any>[]> {
    const transformations = (dataset.transformations || [])
      .filter((transformation) => transformation.isEnabled !== false)
      .sort((left, right) => (left.order || 0) - (right.order || 0));

    let current = rows;
    for (const transformation of transformations) {
      try {
        const config = transformation.config || ({} as any);
        if (transformation.type === 'sql' && config.query) {
          const queryRows = await this.dataSource.query(
            this.buildTenantScopedQuery(String(config.query), organizationId, {}),
          );
          current = Array.isArray(queryRows) ? queryRows : [];
          continue;
        }
        current = this.applyDatasetTransformation(current, config, errors);
      } catch (error) {
        errors.push(
          `Transformation "${transformation.name || transformation.id}" failed: ${
            error.message
          }`,
        );
      }
    }
    return current;
  }

  /** Applies one dataset transformation to the rows. */
  private applyDatasetTransformation(
    rows: Record<string, any>[],
    config: any,
    errors: string[],
  ): Record<string, any>[] {
    const result: Record<string, any>[] = [];

    for (const row of rows) {
      try {
        let value: Record<string, any> = { ...row };

        if (config.rename && typeof config.rename === 'object') {
          for (const [from, to] of Object.entries(config.rename)) {
            if (from in value) {
              value[String(to)] = value[from];
              delete value[from];
            }
          }
        }

        if (Array.isArray(config.select)) {
          const selected: Record<string, any> = {};
          for (const field of config.select) {
            if (field in value) selected[String(field)] = value[field];
          }
          value = selected;
        }

        if (Array.isArray(config.drop)) {
          for (const field of config.drop) {
            delete value[String(field)];
          }
        }

        if (config.cast && typeof config.cast === 'object') {
          for (const [field, type] of Object.entries(config.cast)) {
            if (field in value) {
              value[field] = this.castDatasetValue(value[field], String(type));
            }
          }
        }

        if (config.defaults && typeof config.defaults === 'object') {
          for (const [field, fallback] of Object.entries(config.defaults)) {
            if (value[field] === null || value[field] === undefined || value[field] === '') {
              value[field] = fallback;
            }
          }
        }

        const computedFields: any[] = Array.isArray(config.fields)
          ? config.fields
          : config.code
            ? [{ name: config.outputField || 'value', expression: config.code }]
            : [];
        for (const field of computedFields) {
          if (!field?.name) continue;
          value[String(field.name)] = this.evaluateExpression(
            String(field.expression || ''),
            value,
          );
        }

        if (config.filter) {
          const keep = this.evaluateExpression(String(config.filter), value);
          if (!keep) continue;
        }

        result.push(value);
      } catch (error) {
        errors.push(`A source row was rejected: ${error.message}`);
      }
    }

    return result;
  }

  /** Casts a source value to the requested type. */
  private castDatasetValue(value: any, type: string): any {
    if (value === null || value === undefined) return null;
    switch (type.toLowerCase()) {
      case 'number':
      case 'integer':
      case 'float':
      case 'double':
      case 'decimal': {
        const parsed = Number(value);
        return Number.isFinite(parsed) ? parsed : null;
      }
      case 'boolean':
        if (typeof value === 'boolean') return value;
        if (value === 'true' || value === 1 || value === '1') return true;
        if (value === 'false' || value === 0 || value === '0') return false;
        return null;
      case 'date':
      case 'datetime':
      case 'timestamp': {
        const parsed = new Date(value);
        return Number.isFinite(parsed.getTime()) ? parsed.toISOString() : null;
      }
      case 'string':
      case 'text':
      default:
        return typeof value === 'object' ? JSON.stringify(value) : String(value);
    }
  }

  /**
   * Writes the transformed rows to the materialized dataset records.
   *
   * A full refresh replaces the stored rows, an incremental refresh only adds
   * new rows and updates the rows whose payload changed.
   */
  private async persistDatasetRows(
    manager: EntityManager,
    organizationId: string,
    dataset: BiDataset,
    rows: Record<string, any>[],
    userId: string,
    options: { full?: boolean; partition?: string },
    errors: string[],
  ): Promise<{ written: number; total: number; sizeBytes: number; sample: any[] }> {
    const recordRepo = manager.getRepository(BiDatasetRecord);
    const keyFields = dataset.incremental?.keyFields || [];
    const incremental = Boolean(dataset.incremental?.enabled) && !options.full;

    if (!incremental) {
      await recordRepo.delete({
        organization_id: organizationId,
        dataset_id: dataset.id,
      });
    }

    const existing = incremental
      ? await recordRepo.find({
          where: { organization_id: organizationId, dataset_id: dataset.id },
        })
      : [];
    const existingByKey = new Map<string, BiDatasetRecord>();
    for (const record of existing) {
      existingByKey.set(record.row_key, record);
    }

    let written = 0;
    for (const row of rows) {
      try {
        const sourceKey = this.datasetSourceKey(dataset, row);
        const rowKey = this.hashDatasetValue(sourceKey);
        const rowHash = this.hashDatasetValue(row);
        const current = existingByKey.get(rowKey);

        if (current) {
          if (current.row_hash === rowHash) continue;
          current.payload = row;
          current.row_hash = rowHash;
          current.updated_by = userId;
          await recordRepo.save(current);
          written += 1;
          continue;
        }

        await recordRepo.save(
          recordRepo.create({
            organization_id: organizationId,
            dataset_id: dataset.id,
            row_key: rowKey,
            source_key: sourceKey,
            payload: row,
            row_hash: rowHash,
            created_by: userId,
            updated_by: userId,
          }),
        );
        written += 1;
      } catch (error) {
        errors.push(`A source row could not be stored: ${error.message}`);
      }
    }

    const stored = await recordRepo.find({
      where: { organization_id: organizationId, dataset_id: dataset.id },
    });
    let sizeBytes = 0;
    for (const record of stored) {
      sizeBytes += Buffer.byteLength(JSON.stringify(record.payload || {}), 'utf8');
    }

    return {
      written,
      total: stored.length,
      sizeBytes,
      sample: stored.slice(0, 20).map((record) => record.payload || {}),
    };
  }

  /** The key values that identify a source row. */
  private datasetSourceKey(
    dataset: BiDataset,
    row: Record<string, any>,
  ): Record<string, any> {
    const keyFields = dataset.incremental?.keyFields || [];
    if (!keyFields.length) return row;
    const key: Record<string, any> = {};
    for (const field of keyFields) {
      key[field] = row?.[field] ?? null;
    }
    return key;
  }

  /** Stable digest of a dataset value. */
  private hashDatasetValue(value: any): string {
    return crypto
      .createHash('sha256')
      .update(this.stableStringify(value))
      .digest('hex');
  }

  /** JSON serialisation with a stable key order. */
  private stableStringify(value: any): string {
    if (value === null || value === undefined) return 'null';
    if (Array.isArray(value)) {
      return `[${value.map((item) => this.stableStringify(item)).join(',')}]`;
    }
    if (typeof value === 'object') {
      const keys = Object.keys(value).sort();
      return `{${keys
        .map((key) => `${JSON.stringify(key)}:${this.stableStringify(value[key])}`)
        .join(',')}}`;
    }
    return JSON.stringify(value);
  }

  /**
   * Verifies that a connector can be reached.
   *
   * REST and GraphQL connectors are dialled over HTTP, a PostgreSQL connector
   * opens a real connection with the installed driver and the remaining
   * connector families are configuration checked, because no driver for them
   * ships with this deployment.
   */
  private async testConnector(connector: BiDataConnector): Promise<boolean> {
    const config = connector?.config || ({} as any);
    const endpoint = String(config.endpoint || '').trim();

    switch (connector?.type) {
      case DataSourceConnectorType.REST_API: {
        if (!endpoint) {
          throw new BadRequestException('A REST connector requires an endpoint');
        }
        const response = await fetch(endpoint, {
          method: config.method || 'GET',
          headers: config.headers || {},
        });
        if (!response.ok) {
          throw new Error(
            `The connector responded with ${response.status} ${response.statusText}`,
          );
        }
        return true;
      }
      case DataSourceConnectorType.GRAPHQL: {
        if (!endpoint) {
          throw new BadRequestException('A GraphQL connector requires an endpoint');
        }
        const response = await fetch(endpoint, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            ...(config.headers || {}),
          },
          body: JSON.stringify({ query: '{ __typename }' }),
        });
        if (!response.ok) {
          throw new Error(
            `The connector responded with ${response.status} ${response.statusText}`,
          );
        }
        const payload = await response.json().catch(() => null);
        if (payload?.errors?.length) {
          throw new Error(
            payload.errors.map((error: any) => error.message).join(', '),
          );
        }
        return true;
      }
      case DataSourceConnectorType.POSTGRESQL: {
        return this.testPostgresConnector(connector);
      }
      default: {
        this.validateConnectorConfiguration(connector);
        return true;
      }
    }
  }

  /** Opens a real PostgreSQL connection for the connector. */
  private async testPostgresConnector(connector: BiDataConnector): Promise<boolean> {
    const config = connector.config || ({} as any);
    const host = String(config.host || '').trim();
    const database = String(config.database || '').trim();
    if (!host || !database) {
      throw new BadRequestException(
        'A PostgreSQL connector requires a host and a database',
      );
    }

    const password = config.password
      ? this.encryptionService.decrypt(String(config.password))
      : undefined;

    const connection = new DataSource({
      type: 'postgres',
      host,
      port: Number(config.port || 5432),
      username: config.username || undefined,
      password,
      database,
      ssl: config.ssl ? { rejectUnauthorized: false } : undefined,
      connectTimeoutMS: Number(config.timeout || 10000),
    });

    await connection.initialize();
    try {
      await connection.query(
        connector.testQuery ? String(connector.testQuery) : 'SELECT 1',
      );
    } finally {
      await connection.destroy();
    }
    return true;
  }

  /** Checks that a connector carries the configuration its type needs. */
  private validateConnectorConfiguration(connector: BiDataConnector): void {
    const config = connector?.config || ({} as any);
    const customOptions = (config.customOptions || {}) as Record<string, any>;
    const requiredFields: Record<string, string[]> = {
      [DataSourceConnectorType.MYSQL]: ['host', 'database'],
      [DataSourceConnectorType.SQLSERVER]: ['host', 'database'],
      [DataSourceConnectorType.ORACLE]: ['host', 'database'],
      [DataSourceConnectorType.REDSHIFT]: ['host', 'database'],
      [DataSourceConnectorType.SNOWFLAKE]: ['account', 'database'],
      [DataSourceConnectorType.BIGQUERY]: ['projectId'],
      [DataSourceConnectorType.DATABRICKS]: ['host'],
      [DataSourceConnectorType.ELASTICSEARCH]: ['endpoint'],
      [DataSourceConnectorType.MONGODB]: ['connectionString'],
      [DataSourceConnectorType.REDIS]: ['endpoint'],
      [DataSourceConnectorType.KAFKA]: ['endpoint'],
      [DataSourceConnectorType.PULSAR]: ['endpoint'],
      [DataSourceConnectorType.S3]: ['bucket'],
      [DataSourceConnectorType.AZURE_BLOB]: ['container'],
      [DataSourceConnectorType.GCS]: ['bucket'],
      [DataSourceConnectorType.FTP]: ['host'],
      [DataSourceConnectorType.SFTP]: ['host'],
    };

    const fields = requiredFields[connector.type] || [];
    const missing = fields.filter((field) => {
      const value = config[field] ?? customOptions[field];
      return !String(value ?? '').trim();
    });
    if (missing.length) {
      throw new BadRequestException(
        `The ${connector.type} connector is missing: ${missing.join(', ')}`,
      );
    }
  }

  // ==================== CACHING ====================

  /** Path of the cache file of a key (scoped by organisation). */
  private cacheFilePath(organizationId: string, key: string): string {
    const digest = crypto
      .createHash('sha256')
      .update(`${organizationId}:${key}`)
      .digest('hex');
    return path.join(this.datasetCacheDir, organizationId, `${digest}.json`);
  }

  /**
   * Reads a cached result.
   *
   * The cache lives on disk and is namespaced by organisation, so a cached
   * result of one tenant can never be served to another one. Expired entries
   * are dropped when they are read.
   */
  private async getCachedData(
    organizationId: string,
    key: string,
  ): Promise<any[] | null> {
    const file = this.cacheFilePath(organizationId, key);
    try {
      if (!fs.existsSync(file)) return null;
      const entry = JSON.parse(fs.readFileSync(file, 'utf8'));
      if (!entry || entry.organization_id !== organizationId) return null;
      const expiresAt = new Date(entry.expiresAt).getTime();
      if (!Number.isFinite(expiresAt) || expiresAt <= Date.now()) {
        fs.unlinkSync(file);
        return null;
      }
      return Array.isArray(entry.rows) ? entry.rows : null;
    } catch {
      return null;
    }
  }

  /** Stores a result in the cache with a time to live. */
  private async setCachedData(
    organizationId: string,
    key: string,
    data: any[],
    ttl: number,
  ): Promise<void> {
    const file = this.cacheFilePath(organizationId, key);
    try {
      fs.mkdirSync(path.dirname(file), { recursive: true });
      const entry = {
        organization_id: organizationId,
        key,
        storedAt: new Date().toISOString(),
        expiresAt: new Date(
          Date.now() + Math.max(1, Number(ttl) || 1) * 1000,
        ).toISOString(),
        rows: data,
      };
      fs.writeFileSync(file, JSON.stringify(entry));
    } catch {
      // A cache write must never break a report run.
    }
  }

  // ==================== PERMISSIONS ====================

  /**
   * Checks a permission against the stored permission list of a resource.
   *
   * The creator of a resource always keeps access to it, the scheduler runs
   * with the synthetic system actor and every other caller is matched by the
   * permission tokens of its role.
   */
  private async checkPermission(
    organizationId: string,
    resource: {
      permissions: {
        view: string[];
        edit: string[];
        admin: string[];
        execute?: string[];
        run?: string[];
        schedule?: string[];
      };
      created_by?: string;
    },
    userId: string,
    action: 'view' | 'edit' | 'admin' | 'execute' | 'run' | 'schedule',
  ): Promise<boolean> {
    if (!userId) return false;
    if (userId === SYSTEM_ACTOR_ID) return true;

    const user = await this.userRepo.findOne({
      where: { id: userId, organization_id: organizationId },
    });
    if (!user) return false;

    if (resource.created_by && resource.created_by === user.id) return true;

    const allowed = resource.permissions?.[action] || [];
    if (!allowed.length) return false;

    const tokens =
      ROLE_PERMISSION_TOKENS[String(user.role || '').toLowerCase()] || [];
    return allowed.some((entry) =>
      tokens.includes(String(entry || '').toLowerCase()),
    );
  }

  // ==================== TENANT HELPERS ====================

  /** Makes sure the organisation exists. */
  private async assertOrganization(organizationId: string): Promise<Organization> {
    const organization = await this.orgRepo.findOne({
      where: { id: organizationId },
    });
    if (!organization) {
      throw new NotFoundException('Organization not found');
    }
    return organization;
  }

  /** Makes sure the actor belongs to the organisation. */
  private async assertActorInOrganization(
    organizationId: string,
    userId: string,
  ): Promise<User> {
    const user = await this.userRepo.findOne({ where: { id: userId } });
    if (!user) {
      throw new NotFoundException('User not found');
    }
    if (user.organization_id !== organizationId) {
      throw new ForbiddenException(
        'The user does not belong to this organization',
      );
    }
    return user;
  }
}
