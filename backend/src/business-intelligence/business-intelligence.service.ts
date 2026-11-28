import {
  Injectable,
  Logger,
  BadRequestException,
  NotFoundException,
  ForbiddenException,
  Inject,
  forwardRef,
  NotImplementedException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, DataSource, DeepPartial, In, Between, Like, ILike } from 'typeorm';
import { CronTime } from 'cron';
import { Cron, CronExpression } from '@nestjs/schedule';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { ConfigService } from '@nestjs/config';
import * as crypto from 'crypto';
import { lookup } from 'node:dns/promises';
import { isIP } from 'node:net';

import {
  Dashboard,
  DashboardType,
  DashboardStatus,
} from './entities/dashboard.entity';
import {
  Widget,
  WidgetType,
  WidgetDataSource,
} from './entities/widget.entity';
import {
  Dataset,
  DatasetType,
  DatasetStatus,
} from './entities/dataset.entity';
import {
  Report,
  ReportType,
  ReportStatus,
  ReportFormat,
  ReportDeliveryMethod,
} from './entities/report.entity';
import {
  ReportExecution,
  ReportExecutionStatus as ExecutionStatus,
  ReportExecutionTrigger as ExecutionTrigger,
} from './entities/report-execution.entity';
import {
  Alert,
  AlertType,
  AlertStatus,
  AlertSeverity,
} from './entities/alert.entity';
import { DataSource as BIDataSource, DataSourceType, DataSourceStatus } from './entities/data-source.entity';

import {
  CreateDashboardDto,
  UpdateDashboardDto,
  DashboardQueryDto,
  CloneDashboardDto,
} from './dto/dashboard.dto';
import {
  CreateWidgetDto,
  UpdateWidgetDto,
  WidgetQueryDto,
  ExecuteWidgetDto,
} from './dto/widget.dto';
import {
  CreateDatasetDto,
  UpdateDatasetDto,
  DatasetQueryDto,
  TestDatasetDto,
} from './dto/dataset.dto';
import {
  CreateReportDto,
  UpdateReportDto,
  ExecuteReportDto,
  ReportQueryDto,
  ScheduleReportDto,
} from './dto/report.dto';
import {
  CreateAlertDto,
  UpdateAlertDto,
  AlertQueryDto,
  TestAlertDto,
} from './dto/alert.dto';
import {
  CreateDataSourceDto,
  UpdateDataSourceDto,
  DataSourceQueryDto,
  TestDataSourceDto,
} from './dto/data-source.dto';

import { Organization } from '../iam/entities/organization.entity';
import { User } from '../iam/entities/user.entity';
import { AuditService } from '../audit/audit.service';
import { NotificationsService } from '../notifications/notifications.service';
import { CacheService } from '../cache/cache.service';
import { AiMlService } from '../ai-ml/ai-ml.service';
import { DocumentService } from '../document/document.service';
import { EncryptionService } from '../utils/encryption.service';

export interface DashboardStats {
  totalDashboards: number;
  publishedDashboards: number;
  totalWidgets: number;
  totalReports: number;
  scheduledReports: number;
  totalAlerts: number;
  activeAlerts: number;
  totalDatasets: number;
  totalDataSources: number;
}

export interface WidgetExecutionResult {
  data: any[];
  metadata: {
    columns: Array<{ name: string; type: string }>;
    rowCount: number;
    executionTimeMs: number;
    cached: boolean;
  };
  visualizations?: any[];
}

@Injectable()
export class BusinessIntelligenceService {
  private readonly logger = new Logger(BusinessIntelligenceService.name);

  constructor(
    @InjectRepository(Dashboard)
    private readonly dashboardRepository: Repository<Dashboard>,
    @InjectRepository(Widget)
    private readonly widgetRepository: Repository<Widget>,
    @InjectRepository(Dataset)
    private readonly datasetRepository: Repository<Dataset>,
    @InjectRepository(Report)
    private readonly reportRepository: Repository<Report>,
    @InjectRepository(ReportExecution)
    private readonly reportExecutionRepository: Repository<ReportExecution>,
    @InjectRepository(Alert)
    private readonly alertRepository: Repository<Alert>,
    @InjectRepository(BIDataSource)
    private readonly dataSourceRepository: Repository<BIDataSource>,
    @InjectRepository(Organization)
    private readonly organizationRepository: Repository<Organization>,
    @InjectRepository(User)
    private readonly userRepository: Repository<User>,
    private readonly dataSource: DataSource,
    private readonly eventEmitter: EventEmitter2,
    private readonly configService: ConfigService,
    private readonly auditService: AuditService,
    private readonly notificationsService: NotificationsService,
    private readonly cacheService: CacheService,
    @Inject(forwardRef(() => AiMlService))
    private readonly aiMlService: AiMlService,
    @Inject(forwardRef(() => DocumentService))
    private readonly documentService: DocumentService,
    private readonly encryptionService: EncryptionService,
  ) {}

  // ==================== DASHBOARD METHODS ====================

  async createDashboard(
    organizationId: string,
    userId: string,
    dto: CreateDashboardDto,
  ): Promise<Dashboard> {
    const organization = await this.organizationRepository.findOneByOrFail({ id: organizationId });
    const user = await this.userRepository.findOneByOrFail({ id: userId });

    // Validate widgets exist if provided
    if (dto.widgetIds && dto.widgetIds.length > 0) {
      const widgets = await this.widgetRepository.find({
        where: { id: In(dto.widgetIds), organizationId },
      });
      if (widgets.length !== dto.widgetIds.length) {
        throw new BadRequestException('One or more widgets not found');
      }
    }

    const layout = dto.layout
      ? {
          columns: dto.layout.columns,
          row_height: dto.layout.rowHeight,
          widgets: dto.layout.widgets.map((widget) => ({
            id: widget.id,
            x: widget.x,
            y: widget.y,
            width: widget.w,
            height: widget.h,
            widget_id: widget.id,
            config: {},
          })),
        }
      : {
          columns: 12,
          row_height: 60,
          widgets: (dto.widgetIds || []).map((widgetId, index) => ({
            id: widgetId,
            x: 0,
            y: index,
            width: 1,
            height: 1,
            widget_id: widgetId,
            config: {},
          })),
        };

    const dashboard = this.dashboardRepository.create({
      name: dto.name,
      description: dto.description,
      type: dto.type,
      organization,
      createdBy: user,
      owner: user,
      status: DashboardStatus.DRAFT,
      isDefault: false,
      isPublic: dto.type === DashboardType.PUBLIC,
      layout,
      filters: dto.filters || [],
      parameters: dto.parameters || {},
      refreshSchedule: dto.refreshSchedule || { enabled: false, frequency: 'manual' },
      sharing: dto.sharing || {
        users: (dto.accessControl?.users || []).map((user_id) => ({ user_id, permission: 'view' as const })),
        roles: (dto.accessControl?.roles || []).map((role) => ({ role, permission: 'view' as const })),
        teams: (dto.accessControl?.teams || []).map((team_id) => ({ team_id, permission: 'view' as const })),
      },
      organizationId,
      metadata: { ...(dto.metadata || {}), theme: dto.theme, accessControl: dto.accessControl, reportId: dto.reportId },
    });

    const savedDashboard = await this.dashboardRepository.save(dashboard);

    await this.auditService.log({
      organization_id: organizationId,
      userId,
      action: 'DASHBOARD_CREATED',
      resourceType: 'bi_dashboard',
      resourceId: savedDashboard.id,
      metadata: { name: savedDashboard.name, type: savedDashboard.type },
    });

    this.eventEmitter.emit('bi.dashboard.created', { dashboard: savedDashboard, userId });

    return savedDashboard;
  }

  async getDashboards(organizationId: string, query: DashboardQueryDto): Promise<{ data: Dashboard[]; total: number }> {
    const qb = this.dashboardRepository
      .createQueryBuilder('dashboard')
      .leftJoinAndSelect('dashboard.organization', 'organization')
      .leftJoinAndSelect('dashboard.owner', 'owner')
      .leftJoinAndSelect('dashboard.createdBy', 'createdBy')
      .where('dashboard.organizationId = :organizationId', { organizationId });

    if (query.search) {
      qb.andWhere('(dashboard.name ILIKE :search OR dashboard.description ILIKE :search)', {
        search: `%${query.search}%`,
      });
    }

    if (query.type) {
      qb.andWhere('dashboard.type = :type', { type: query.type });
    }

    if (query.status) {
      qb.andWhere('dashboard.status = :status', { status: query.status });
    }

    if (query.ownerId) {
      qb.andWhere('dashboard.ownerId = :ownerId', { ownerId: query.ownerId });
    }

    if (query.isDefault !== undefined) {
      qb.andWhere('dashboard.isDefault = :isDefault', { isDefault: query.isDefault });
    }

    if (query.isPublic !== undefined) {
      qb.andWhere('dashboard.isPublic = :isPublic', { isPublic: query.isPublic });
    }

    if (query.tags && query.tags.length > 0) {
      qb.andWhere('dashboard.metadata->\'tags\' ?| :tags', { tags: query.tags });
    }

    if (query.favoriteByUserId) {
      qb.andWhere('dashboard.metadata->\'favorites\' ? :userId', { userId: query.favoriteByUserId });
    }

    const total = await qb.getCount();

    const sortOrder: 'ASC' | 'DESC' = query.sortOrder?.toLowerCase() === 'asc' ? 'ASC' : 'DESC';
    qb.orderBy(`dashboard.${query.sortBy || 'createdAt'}`, sortOrder)
      .skip((query.page - 1) * query.limit)
      .take(query.limit);

    const data = await qb.getMany();

    return { data, total };
  }

  async getDashboard(organizationId: string, dashboardId: string): Promise<Dashboard> {
    const dashboard = await this.dashboardRepository.findOne({
      where: { id: dashboardId, organizationId },
      relations: ['organization', 'owner', 'createdBy'],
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
    dto: UpdateDashboardDto,
  ): Promise<Dashboard> {
    const dashboard = await this.dashboardRepository.findOne({
      where: { id: dashboardId, organizationId },
    });

    if (!dashboard) {
      throw new NotFoundException('Dashboard not found');
    }

    // Check permissions
    await this.checkDashboardPermission(dashboard, userId, 'edit');

    const user = await this.userRepository.findOneByOrFail({ id: userId });

    // Validate widgets if provided
    if (dto.widgetIds && dto.widgetIds.length > 0) {
      const widgets = await this.widgetRepository.find({
        where: { id: In(dto.widgetIds), organizationId },
      });
      if (widgets.length !== dto.widgetIds.length) {
        throw new BadRequestException('One or more widgets not found');
      }
    }

    if (dto.name !== undefined) dashboard.name = dto.name;
    if (dto.description !== undefined) dashboard.description = dto.description;
    if (dto.type !== undefined) dashboard.type = dto.type;
    if (dto.status !== undefined) dashboard.status = dto.status;
    if (dto.layout !== undefined) {
      dashboard.layout = {
        columns: dto.layout.columns,
        row_height: dto.layout.rowHeight,
        widgets: dto.layout.widgets.map((widget) => ({
          id: widget.id,
          x: widget.x,
          y: widget.y,
          width: widget.w,
          height: widget.h,
          widget_id: widget.id,
          config: {},
        })),
      };
    }
    if (dto.widgetIds !== undefined) {
      dashboard.layout = {
        ...dashboard.layout,
        widgets: dto.widgetIds.map((widgetId, index) => ({
          id: widgetId,
          x: 0,
          y: index,
          width: 1,
          height: 1,
          widget_id: widgetId,
          config: {},
        })),
      };
    }
    if (dto.filters !== undefined) dashboard.filters = dto.filters;
    if (dto.parameters !== undefined) dashboard.parameters = dto.parameters;
    if (dto.refreshSchedule !== undefined) dashboard.refreshSchedule = dto.refreshSchedule as Dashboard['refreshSchedule'];
    if (dto.sharing !== undefined) dashboard.sharing = dto.sharing as Dashboard['sharing'];
    if (dto.metadata !== undefined || dto.theme !== undefined || dto.accessControl !== undefined) {
      dashboard.metadata = {
        ...dashboard.metadata,
        ...(dto.metadata || {}),
        ...(dto.theme ? { theme: dto.theme } : {}),
        ...(dto.accessControl ? { accessControl: dto.accessControl } : {}),
      };
    }
    dashboard.createdBy = user;

    const savedDashboard = await this.dashboardRepository.save(dashboard);

    await this.auditService.log({
      organization_id: organizationId,
      userId,
      action: 'DASHBOARD_UPDATED',
      resourceType: 'bi_dashboard',
      resourceId: dashboardId,
      metadata: { changes: Object.keys(dto) },
    });

    this.eventEmitter.emit('bi.dashboard.updated', { dashboard: savedDashboard, userId });

    return savedDashboard;
  }

  async deleteDashboard(organizationId: string, userId: string, dashboardId: string): Promise<void> {
    const dashboard = await this.dashboardRepository.findOne({
      where: { id: dashboardId, organizationId },
    });

    if (!dashboard) {
      throw new NotFoundException('Dashboard not found');
    }

    await this.checkDashboardPermission(dashboard, userId, 'owner');

    await this.dashboardRepository.remove(dashboard);

    await this.auditService.log({
      organization_id: organizationId,
      userId,
      action: 'DASHBOARD_DELETED',
      resourceType: 'bi_dashboard',
      resourceId: dashboardId,
    });

    this.eventEmitter.emit('bi.dashboard.deleted', { dashboardId, organizationId });
  }

  async cloneDashboard(
    organizationId: string,
    userId: string,
    dashboardId: string,
    dto: CloneDashboardDto,
  ): Promise<Dashboard> {
    const sourceDashboard = await this.dashboardRepository.findOne({
      where: { id: dashboardId, organizationId },
      relations: ['owner'],
    });

    if (!sourceDashboard) {
      throw new NotFoundException('Dashboard not found');
    }

    await this.checkDashboardPermission(sourceDashboard, userId, 'view');

    const user = await this.userRepository.findOneByOrFail({ id: userId });
    const organization = await this.organizationRepository.findOneByOrFail({ id: organizationId });

    // Clone widgets if requested
    let widgetIds: string[] = [];
    if (dto.cloneWidgets && sourceDashboard.layout?.widgets) {
      for (const layoutWidget of sourceDashboard.layout.widgets) {
        const sourceWidget = await this.widgetRepository.findOne({
          where: { id: layoutWidget.widget_id, organizationId },
        });
        if (sourceWidget) {
          const clonedWidget = await this.cloneWidgetInternal(organizationId, userId, sourceWidget.id, {
            name: `${sourceWidget.name} (Copy)`,
          });
          widgetIds.push(clonedWidget.id);
        }
      }
    } else if (sourceDashboard.layout?.widgets) {
      widgetIds = sourceDashboard.layout.widgets.map(w => w.widget_id);
    }

    const clonedDashboard = this.dashboardRepository.create({
      name: dto.name || `${sourceDashboard.name} (Copy)`,
      description: sourceDashboard.description,
      type: sourceDashboard.type,
      organization,
      createdBy: user,
      owner: user,
      status: DashboardStatus.DRAFT,
      filters: sourceDashboard.filters,
      parameters: sourceDashboard.parameters,
      refreshSchedule: sourceDashboard.refreshSchedule,
      sharing: { users: [], roles: [], teams: [] },
      organizationId,
      layout: {
        ...sourceDashboard.layout,
        widgets: widgetIds.map((widgetId, index) => ({
          id: widgetId,
          x: 0,
          y: index,
          width: 1,
          height: 1,
          widget_id: widgetId,
          config: {},
        })),
      },
      metadata: { ...sourceDashboard.metadata, clonedFrom: sourceDashboard.id, clonedAt: new Date() },
    });

    const savedDashboard = await this.dashboardRepository.save(clonedDashboard);

    await this.auditService.log({
      organization_id: organizationId,
      userId,
      action: 'DASHBOARD_CLONED',
      resourceType: 'bi_dashboard',
      resourceId: savedDashboard.id,
      metadata: { sourceDashboardId: dashboardId },
    });

    this.eventEmitter.emit('bi.dashboard.cloned', { dashboard: savedDashboard, sourceDashboardId: dashboardId, userId });

    return savedDashboard;
  }

  async publishDashboard(organizationId: string, userId: string, dashboardId: string): Promise<Dashboard> {
    const dashboard = await this.dashboardRepository.findOne({
      where: { id: dashboardId, organizationId },
    });

    if (!dashboard) {
      throw new NotFoundException('Dashboard not found');
    }

    await this.checkDashboardPermission(dashboard, userId, 'edit');

    dashboard.status = DashboardStatus.PUBLISHED;
    const savedDashboard = await this.dashboardRepository.save(dashboard);

    await this.auditService.log({
      organization_id: organizationId,
      userId,
      action: 'DASHBOARD_PUBLISHED',
      resourceType: 'bi_dashboard',
      resourceId: dashboardId,
    });

    this.eventEmitter.emit('bi.dashboard.published', { dashboard: savedDashboard, userId });

    return savedDashboard;
  }

  async addDashboardToFavorites(organizationId: string, userId: string, dashboardId: string): Promise<void> {
    const dashboard = await this.dashboardRepository.findOne({
      where: { id: dashboardId, organizationId },
    });

    if (!dashboard) {
      throw new NotFoundException('Dashboard not found');
    }

    const favorites = (dashboard.metadata?.favorites as string[]) || [];
    if (!favorites.includes(userId)) {
      favorites.push(userId);
      dashboard.metadata = { ...dashboard.metadata, favorites };
      await this.dashboardRepository.save(dashboard);
    }
  }

  async removeDashboardFromFavorites(organizationId: string, userId: string, dashboardId: string): Promise<void> {
    const dashboard = await this.dashboardRepository.findOne({
      where: { id: dashboardId, organizationId },
    });

    if (!dashboard) {
      throw new NotFoundException('Dashboard not found');
    }

    const favorites = (dashboard.metadata?.favorites as string[]) || [];
    const index = favorites.indexOf(userId);
    if (index > -1) {
      favorites.splice(index, 1);
      dashboard.metadata = { ...dashboard.metadata, favorites };
      await this.dashboardRepository.save(dashboard);
    }
  }

  // ==================== WIDGET METHODS ====================

  async createWidget(
    organizationId: string,
    userId: string,
    dto: CreateWidgetDto,
  ): Promise<Widget> {
    const organization = await this.organizationRepository.findOneByOrFail({ id: organizationId });
    const user = await this.userRepository.findOneByOrFail({ id: userId });

    // Validate dataset if provided
    if (dto.datasetId) {
      const dataset = await this.datasetRepository.findOne({
        where: { id: dto.datasetId, organizationId },
      });
      if (!dataset) {
        throw new NotFoundException('Dataset not found');
      }
    }

    // Validate data source if SQL/API
    if (dto.dataSource === WidgetDataSource.SQL || dto.dataSource === WidgetDataSource.API) {
      if (!dto.query && !dto.apiConfig) {
        throw new BadRequestException('Query or API config required for SQL/API data sources');
      }
    }

    const widget = this.widgetRepository.create({
      name: dto.name,
      description: dto.description,
      type: dto.type,
      dataSource: dto.dataSource || WidgetDataSource.SQL,
      query: dto.query,
      apiConfig: dto.apiConfig,
      datasetId: dto.datasetId,
      organization,
      organizationId,
      createdBy: user,
      createdById: userId,
      visualizationConfig: dto.visualizationConfig ? { ...dto.visualizationConfig } : this.getDefaultVisualizationConfig(dto.type),
      alertConfig: dto.alertConfig ? { ...dto.alertConfig } : { enabled: false, conditions: [], notifications: [] },
      drillDownConfig: dto.drillDownConfig ? { ...dto.drillDownConfig } : { enabled: false, parameters: {} },
      cacheTtlSeconds: dto.cacheTtlSeconds || 300,
      isTemplate: dto.isTemplate ?? false,
      templateParameters: dto.templateParameters,
      metadata: dto.metadata ? { ...dto.metadata } : {},
    });

    const savedWidget = await this.widgetRepository.save(widget);

    await this.auditService.log({
      organization_id: organizationId,
      userId,
      action: 'WIDGET_CREATED',
      resourceType: 'bi_widget',
      resourceId: savedWidget.id,
      metadata: { name: savedWidget.name, type: savedWidget.type, dataSource: savedWidget.dataSource },
    });

    this.eventEmitter.emit('bi.widget.created', { widget: savedWidget, userId });

    return savedWidget;
  }

  async getWidgets(organizationId: string, query: WidgetQueryDto): Promise<{ data: Widget[]; total: number }> {
    const qb = this.widgetRepository
      .createQueryBuilder('widget')
      .leftJoinAndSelect('widget.organization', 'organization')
      .leftJoinAndSelect('widget.createdBy', 'createdBy')
      .where('widget.organizationId = :organizationId', { organizationId });

    if (query.search) {
      qb.andWhere('(widget.name ILIKE :search OR widget.description ILIKE :search)', {
        search: `%${query.search}%`,
      });
    }

    if (query.type) {
      qb.andWhere('widget.type = :type', { type: query.type });
    }

    if (query.dataSource) {
      qb.andWhere('widget.dataSource = :dataSource', { dataSource: query.dataSource });
    }

    if (query.isTemplate !== undefined) {
      qb.andWhere('widget.isTemplate = :isTemplate', { isTemplate: query.isTemplate });
    }

    if (query.datasetId) {
      qb.andWhere('widget.datasetId = :datasetId', { datasetId: query.datasetId });
    }

    if (query.tags && query.tags.length > 0) {
      qb.andWhere('widget.metadata->\'tags\' ?| :tags', { tags: query.tags });
    }

    const total = await qb.getCount();

    const sortOrder: 'ASC' | 'DESC' = query.sortOrder?.toLowerCase() === 'asc' ? 'ASC' : 'DESC';
    qb.orderBy(`widget.${query.sortBy || 'createdAt'}`, sortOrder)
      .skip((query.page - 1) * query.limit)
      .take(query.limit);

    const data = await qb.getMany();

    return { data, total };
  }

  async getWidget(organizationId: string, widgetId: string): Promise<Widget> {
    const widget = await this.widgetRepository.findOne({
      where: { id: widgetId, organizationId },
      relations: ['organization', 'createdBy'],
    });

    if (!widget) {
      throw new NotFoundException('Widget not found');
    }

    return widget;
  }

  async updateWidget(
    organizationId: string,
    userId: string,
    widgetId: string,
    dto: UpdateWidgetDto,
  ): Promise<Widget> {
    const widget = await this.widgetRepository.findOne({
      where: { id: widgetId, organizationId },
    });

    if (!widget) {
      throw new NotFoundException('Widget not found');
    }

    const user = await this.userRepository.findOneByOrFail({ id: userId });

    // Validate dataset if provided
    if (dto.datasetId) {
      const dataset = await this.datasetRepository.findOne({
        where: { id: dto.datasetId, organizationId },
      });
      if (!dataset) {
        throw new NotFoundException('Dataset not found');
      }
    }

    Object.assign(widget, {
      ...(dto.name !== undefined ? { name: dto.name } : {}),
      ...(dto.description !== undefined ? { description: dto.description } : {}),
      ...(dto.type !== undefined ? { type: dto.type } : {}),
      ...(dto.dataSource !== undefined ? { dataSource: dto.dataSource } : {}),
      ...(dto.query !== undefined ? { query: dto.query } : {}),
      ...(dto.apiConfig !== undefined ? { apiConfig: dto.apiConfig } : {}),
      ...(dto.datasetId !== undefined ? { datasetId: dto.datasetId } : {}),
      ...(dto.visualizationConfig !== undefined ? { visualizationConfig: { ...dto.visualizationConfig } } : {}),
      ...(dto.drillDownConfig !== undefined ? { drillDownConfig: { ...dto.drillDownConfig } } : {}),
      ...(dto.alertConfig !== undefined ? { alertConfig: { ...dto.alertConfig } } : {}),
      ...(dto.cacheTtlSeconds !== undefined ? { cacheTtlSeconds: dto.cacheTtlSeconds } : {}),
      ...(dto.isTemplate !== undefined ? { isTemplate: dto.isTemplate } : {}),
      ...(dto.templateParameters !== undefined ? { templateParameters: dto.templateParameters } : {}),
      ...(dto.metadata !== undefined ? { metadata: { ...widget.metadata, ...dto.metadata } } : {}),
    });

    const savedWidget = await this.widgetRepository.save(widget);

    await this.auditService.log({
      organization_id: organizationId,
      userId,
      action: 'WIDGET_UPDATED',
      resourceType: 'bi_widget',
      resourceId: widgetId,
      metadata: { changes: Object.keys(dto) },
    });

    this.eventEmitter.emit('bi.widget.updated', { widget: savedWidget, userId });

    return savedWidget;
  }

  async deleteWidget(organizationId: string, userId: string, widgetId: string): Promise<void> {
    const widget = await this.widgetRepository.findOne({
      where: { id: widgetId, organizationId },
    });

    if (!widget) {
      throw new NotFoundException('Widget not found');
    }

    await this.widgetRepository.remove(widget);

    await this.auditService.log({
      organization_id: organizationId,
      userId,
      action: 'WIDGET_DELETED',
      resourceType: 'bi_widget',
      resourceId: widgetId,
    });

    this.eventEmitter.emit('bi.widget.deleted', { widgetId, organizationId });
  }

  async executeWidget(
    organizationId: string,
    widgetId: string,
    dto: ExecuteWidgetDto,
  ): Promise<WidgetExecutionResult> {
    const widget = await this.widgetRepository.findOne({
      where: { id: widgetId, organizationId },
    });

    if (!widget) {
      throw new NotFoundException('Widget not found');
    }

    const startTime = Date.now();
    const cacheKey = `widget:${widgetId}:${crypto.createHash('md5').update(JSON.stringify(dto.parameters || {})).digest('hex')}`;

    // Check cache
    if (dto.useCache !== false && widget.cacheTtlSeconds > 0) {
      const cached = await this.cacheService.get<WidgetExecutionResult>(cacheKey);
      if (cached) {
        return { ...cached, metadata: { ...cached.metadata, cached: true } };
      }
    }

    let result: WidgetExecutionResult;

    switch (widget.dataSource) {
      case WidgetDataSource.SQL:
        result = await this.executeSqlWidget(widget, dto.parameters, organizationId);
        break;
      case WidgetDataSource.API:
        result = await this.executeApiWidget(widget, dto.parameters);
        break;
      case WidgetDataSource.DATASET:
        result = await this.executeDatasetWidget(widget, dto.parameters, organizationId);
        break;
      case WidgetDataSource.CUBE:
        result = await this.executeCubeWidget(widget, dto.parameters);
        break;
      case WidgetDataSource.MANUAL:
        result = await this.executeManualWidget(widget, dto.parameters);
        break;
      case WidgetDataSource.REALTIME:
        result = await this.executeRealtimeWidget(widget, dto.parameters);
        break;
      default:
        throw new BadRequestException(`Unsupported data source: ${widget.dataSource}`);
    }

    result.metadata.executionTimeMs = Date.now() - startTime;

    // Cache result
    if (dto.useCache !== false && widget.cacheTtlSeconds > 0) {
      await this.cacheService.set(cacheKey, result, widget.cacheTtlSeconds);
    }

    // Check alerts
    if (widget.alertConfig?.enabled) {
      await this.checkWidgetAlerts(widget, result);
    }

    return result;
  }

  async getWidgetTemplates(organizationId: string): Promise<Widget[]> {
    return this.widgetRepository.find({
      where: { organizationId, isTemplate: true },
      order: { createdAt: 'DESC' },
    });
  }

  // ==================== DATASET METHODS ====================

  async createDataset(
    organizationId: string,
    userId: string,
    dto: CreateDatasetDto,
  ): Promise<Dataset> {
    const organization = await this.organizationRepository.findOneByOrFail({ id: organizationId });
    const user = await this.userRepository.findOneByOrFail({ id: userId });

    // Validate source connection if provided
    if (dto.sourceConnectionId) {
      const dataSource = await this.dataSourceRepository.findOne({
        where: { id: dto.sourceConnectionId, organizationId },
      });
      if (!dataSource) {
        throw new NotFoundException('Data source not found');
      }
    }

    const dataset = this.datasetRepository.create({
      name: dto.name,
      description: dto.description,
      type: dto.type,
      organization,
      organizationId,
      createdBy: user,
      createdById: userId,
      status: dto.status || DatasetStatus.DRAFT,
      sourceConnectionId: dto.sourceConnectionId,
      sourceTable: dto.sourceTable,
      query: dto.query,
      columns: (dto.columns || []).map((column) => ({
        name: column.name,
        type: column.type,
        nullable: column.nullable,
        description: column.description,
        is_primary_key: column.isPrimaryKey,
        is_foreign_key: column.isForeignKey,
        references: column.references,
      })),
      sampleData: dto.sampleData || [],
      refreshPolicy: dto.refreshPolicy
        ? {
            enabled: dto.refreshPolicy.enabled,
            frequency: dto.refreshPolicy.frequency as Dataset['refreshPolicy']['frequency'],
            schedule: dto.refreshPolicy.schedule,
            incremental: dto.refreshPolicy.incremental,
            watermark_column: dto.refreshPolicy.watermarkColumn,
          }
        : { enabled: false, frequency: 'manual' },
      partitioning: dto.partitioning,
      indexes: (dto.indexes || []).map((index) => ({
        name: index.name,
        columns: index.columns,
        type: index.type as Dataset['indexes'][number]['type'],
        is_unique: index.isUnique,
      })),
      lineage: { upstream: [], downstream: [] },
      qualityMetrics: dto.qualityMetrics || {
        completeness: 0,
        uniqueness: 0,
        validity: 0,
        consistency: 0,
        timeliness: 0,
        accuracy: 0,
      },
      metadata: dto.metadata,
    } as DeepPartial<Dataset>);

    const savedDataset = await this.datasetRepository.save(dataset);

    await this.auditService.log({
      organization_id: organizationId,
      userId,
      action: 'DATASET_CREATED',
      resourceType: 'bi_dataset',
      resourceId: savedDataset.id,
      metadata: { name: savedDataset.name, type: savedDataset.type },
    });

    this.eventEmitter.emit('bi.dataset.created', { dataset: savedDataset, userId });

    return savedDataset;
  }

  async getDatasets(organizationId: string, query: DatasetQueryDto): Promise<{ data: Dataset[]; total: number }> {
    const qb = this.datasetRepository
      .createQueryBuilder('dataset')
      .leftJoinAndSelect('dataset.organization', 'organization')
      .leftJoinAndSelect('dataset.createdBy', 'createdBy')
      .where('dataset.organizationId = :organizationId', { organizationId });

    if (query.search) {
      qb.andWhere('(dataset.name ILIKE :search OR dataset.description ILIKE :search)', {
        search: `%${query.search}%`,
      });
    }

    if (query.type) {
      qb.andWhere('dataset.type = :type', { type: query.type });
    }

    if (query.status) {
      qb.andWhere('dataset.status = :status', { status: query.status });
    }

    if (query.sourceConnectionId) {
      qb.andWhere('dataset.sourceConnectionId = :sourceConnectionId', { sourceConnectionId: query.sourceConnectionId });
    }

    if (query.tags && query.tags.length > 0) {
      qb.andWhere('dataset.metadata->\'tags\' ?| :tags', { tags: query.tags });
    }

    const total = await qb.getCount();

    qb.orderBy(`dataset.${query.sortBy || 'createdAt'}`, (query.sortOrder || 'desc').toUpperCase() as 'ASC' | 'DESC')
      .skip((query.page - 1) * query.limit)
      .take(query.limit);

    const data = await qb.getMany();

    return { data, total };
  }

  async getDataset(organizationId: string, datasetId: string): Promise<Dataset> {
    const dataset = await this.datasetRepository.findOne({
      where: { id: datasetId, organizationId },
      relations: ['organization', 'createdBy'],
    });

    if (!dataset) {
      throw new NotFoundException('Dataset not found');
    }

    return dataset;
  }

  async updateDataset(
    organizationId: string,
    userId: string,
    datasetId: string,
    dto: UpdateDatasetDto,
  ): Promise<Dataset> {
    const dataset = await this.datasetRepository.findOne({
      where: { id: datasetId, organizationId },
    });

    if (!dataset) {
      throw new NotFoundException('Dataset not found');
    }

    const user = await this.userRepository.findOneByOrFail({ id: userId });

    // Validate source connection if provided
    if (dto.sourceConnectionId) {
      const dataSource = await this.dataSourceRepository.findOne({
        where: { id: dto.sourceConnectionId, organizationId },
      });
      if (!dataSource) {
        throw new NotFoundException('Data source not found');
      }
    }

    Object.assign(dataset, dto, { updatedBy: user });

    const savedDataset = await this.datasetRepository.save(dataset);

    await this.auditService.log({
      organization_id: organizationId,
      userId,
      action: 'DATASET_UPDATED',
      resourceType: 'bi_dataset',
      resourceId: datasetId,
      metadata: { changes: Object.keys(dto) },
    });

    this.eventEmitter.emit('bi.dataset.updated', { dataset: savedDataset, userId });

    return savedDataset;
  }

  async deleteDataset(organizationId: string, userId: string, datasetId: string): Promise<void> {
    const dataset = await this.datasetRepository.findOne({
      where: { id: datasetId, organizationId },
    });

    if (!dataset) {
      throw new NotFoundException('Dataset not found');
    }

    // Check if dataset is used by widgets
    const widgetCount = await this.widgetRepository.count({
      where: { datasetId, organizationId },
    });
    if (widgetCount > 0) {
      throw new BadRequestException(`Cannot delete dataset: used by ${widgetCount} widget(s)`);
    }

    await this.datasetRepository.remove(dataset);

    await this.auditService.log({
      organization_id: organizationId,
      userId,
      action: 'DATASET_DELETED',
      resourceType: 'bi_dataset',
      resourceId: datasetId,
    });

    this.eventEmitter.emit('bi.dataset.deleted', { datasetId, organizationId });
  }

  async testDataset(organizationId: string, dto: TestDatasetDto): Promise<any> {
    const startTime = Date.now();

    if (dto.type === DatasetType.QUERY || dto.type === DatasetType.VIEW || dto.type === DatasetType.TABLE) {
      if (!dto.query && !dto.sourceTable) {
        throw new BadRequestException('Query or source table required for testing');
      }

      if (!dto.sourceConnectionId) {
        throw new BadRequestException('Source connection required');
      }

      const dataSource = await this.dataSourceRepository.findOne({
        where: { id: dto.sourceConnectionId, organizationId },
      });
      if (!dataSource) {
        throw new NotFoundException('Data source not found');
      }

      const query = dto.query?.trim() || this.buildSampleTableQuery(dto.sourceTable, dataSource.type);
      const result = await this.executeQueryOnDataSource(dataSource, query);

      return {
        success: true,
        columns: result.columns,
        sampleData: result.rows.slice(0, 10),
        rowCount: result.rows.length,
        executionTimeMs: Date.now() - startTime,
      };
    }

    throw new NotImplementedException(`Testing is not implemented for dataset type: ${dto.type}`);
  }

  async refreshDataset(organizationId: string, datasetId: string): Promise<Dataset> {
    const dataset = await this.datasetRepository.findOne({
      where: { id: datasetId, organizationId },
    });

    if (!dataset) {
      throw new NotFoundException('Dataset not found');
    }

    await this.performDatasetRefresh(dataset);
    return this.datasetRepository.save(dataset);
  }

  async getDatasetLineage(organizationId: string, datasetId: string): Promise<any> {
    const dataset = await this.datasetRepository.findOne({
      where: { id: datasetId, organizationId },
    });

    if (!dataset) {
      throw new NotFoundException('Dataset not found');
    }

    return dataset.lineage;
  }

  // ==================== REPORT METHODS ====================

  async createReport(
    organizationId: string,
    userId: string,
    dto: CreateReportDto,
  ): Promise<Report> {
    const organization = await this.organizationRepository.findOneByOrFail({ id: organizationId });
    const user = await this.userRepository.findOneByOrFail({ id: userId });

    // Validate datasets if provided
    if (dto.dataSources && dto.dataSources.length > 0) {
      const datasetIds = dto.dataSources.map(ds => ds.datasetId);
      const datasets = await this.datasetRepository.find({
        where: { id: In(datasetIds), organizationId },
      });
      if (datasets.length !== datasetIds.length) {
        throw new BadRequestException('One or more datasets not found');
      }
    }

    const reportNumber = await this.generateReportNumber(organizationId);

    const report = this.reportRepository.create({
      ...dto,
      reportNumber,
      organization,
      createdBy: user,
      owner: user,
      status: dto.status || ReportStatus.DRAFT,
      defaultFormat: dto.defaultFormat || ReportFormat.PDF,
      availableFormats: dto.availableFormats || [ReportFormat.PDF, ReportFormat.EXCEL, ReportFormat.CSV],
      template: dto.template || { content: '', parameters: [], sections: [] },
      dataSources: dto.dataSources || [],
      schedule: dto.schedule || { enabled: false, timezone: 'UTC', delivery: { method: ReportDeliveryMethod.EMAIL, config: {}, recipients: [] } },
      burstConfig: dto.burstConfig || { enabled: false, dimension: '', values: [], deliveryPerValue: false },
      permissions: dto.permissions || { viewers: [], editors: [], owners: [{ type: 'user', identifier: userId }] },
    });

    const savedReport = await this.reportRepository.save(report);

    await this.auditService.log({
      organization_id: organizationId,
      userId,
      action: 'REPORT_CREATED',
      resourceType: 'bi_report',
      resourceId: savedReport.id,
      metadata: { reportNumber, name: savedReport.name, type: savedReport.type },
    });

    this.eventEmitter.emit('bi.report.created', { report: savedReport, userId });

    // Schedule if enabled
    if (savedReport.schedule?.enabled) {
      await this.registerReportSchedule(savedReport);
    }

    return savedReport;
  }

  async getReports(organizationId: string, query: ReportQueryDto): Promise<{ data: Report[]; total: number }> {
    const qb = this.reportRepository
      .createQueryBuilder('report')
      .leftJoinAndSelect('report.organization', 'organization')
      .leftJoinAndSelect('report.owner', 'owner')
      .leftJoinAndSelect('report.createdBy', 'createdBy')
      .where('report.organizationId = :organizationId', { organizationId });

    if (query.search) {
      qb.andWhere('(report.name ILIKE :search OR report.description ILIKE :search OR report.reportNumber ILIKE :search)', {
        search: `%${query.search}%`,
      });
    }

    if (query.type) {
      qb.andWhere('report.type = :type', { type: query.type });
    }

    if (query.status) {
      qb.andWhere('report.status = :status', { status: query.status });
    }

    if (query.ownerId) {
      qb.andWhere('report.ownerId = :ownerId', { ownerId: query.ownerId });
    }

    if (query.scheduleEnabled !== undefined) {
      qb.andWhere('report.schedule->>\'enabled\' = :scheduleEnabled', { scheduleEnabled: query.scheduleEnabled.toString() });
    }

    if (query.tags && query.tags.length > 0) {
      qb.andWhere('report.metadata->\'tags\' ?| :tags', { tags: query.tags });
    }

    const total = await qb.getCount();

    qb.orderBy(`report.${query.sortBy || 'createdAt'}`, (query.sortOrder || 'desc').toUpperCase() as 'ASC' | 'DESC')
      .skip((query.page - 1) * query.limit)
      .take(query.limit);

    const data = await qb.getMany();

    return { data, total };
  }

  async getReport(organizationId: string, reportId: string): Promise<Report> {
    const report = await this.reportRepository.findOne({
      where: { id: reportId, organizationId },
      relations: ['organization', 'owner', 'createdBy'],
    });

    if (!report) {
      throw new NotFoundException('Report not found');
    }

    return report;
  }

  async updateReport(
    organizationId: string,
    userId: string,
    reportId: string,
    dto: UpdateReportDto,
  ): Promise<Report> {
    const report = await this.reportRepository.findOne({
      where: { id: reportId, organizationId },
    });

    if (!report) {
      throw new NotFoundException('Report not found');
    }

    await this.checkReportPermission(report, userId, 'edit');

    const user = await this.userRepository.findOneByOrFail({ id: userId });

    // Validate datasets if provided
    if (dto.dataSources && dto.dataSources.length > 0) {
      const datasetIds = dto.dataSources.map(ds => ds.datasetId);
      const datasets = await this.datasetRepository.find({
        where: { id: In(datasetIds), organizationId },
      });
      if (datasets.length !== datasetIds.length) {
        throw new BadRequestException('One or more datasets not found');
      }
    }

    const scheduleChanged = dto.schedule !== undefined && JSON.stringify(dto.schedule) !== JSON.stringify(report.schedule);

    Object.assign(report, dto, { updatedBy: user });

    const savedReport = await this.reportRepository.save(report);

    // Handle schedule changes
    if (scheduleChanged) {
      if (savedReport.schedule?.enabled) {
        savedReport.schedule = { ...savedReport.schedule, nextRunAt: undefined };
        await this.registerReportSchedule(savedReport);
      } else {
        await this.removeReportSchedule(savedReport);
      }
    }

    await this.auditService.log({
      organization_id: organizationId,
      userId,
      action: 'REPORT_UPDATED',
      resourceType: 'bi_report',
      resourceId: reportId,
      metadata: { changes: Object.keys(dto) },
    });

    this.eventEmitter.emit('bi.report.updated', { report: savedReport, userId });

    return savedReport;
  }

  async deleteReport(organizationId: string, userId: string, reportId: string): Promise<void> {
    const report = await this.reportRepository.findOne({
      where: { id: reportId, organizationId },
    });

    if (!report) {
      throw new NotFoundException('Report not found');
    }

    await this.checkReportPermission(report, userId, 'owner');

    // Unschedule if scheduled
    if (report.schedule?.enabled) {
      await this.removeReportSchedule(report);
    }

    await this.reportRepository.remove(report);

    await this.auditService.log({
      organization_id: organizationId,
      userId,
      action: 'REPORT_DELETED',
      resourceType: 'bi_report',
      resourceId: reportId,
    });

    this.eventEmitter.emit('bi.report.deleted', { reportId, organizationId });
  }

  async executeReport(
    organizationId: string,
    userId: string,
    reportId: string,
    dto: ExecuteReportDto,
  ): Promise<ReportExecution> {
    const report = await this.reportRepository.findOne({
      where: { id: reportId, organizationId },
    });

    if (!report) {
      throw new NotFoundException('Report not found');
    }

    await this.checkReportPermission(report, userId, 'view');

    const execution = this.reportExecutionRepository.create({
      executionNumber: `EXEC-${Date.now()}-${crypto.randomBytes(4).toString('hex')}`,
      reportId: report.id,
      organizationId,
      triggeredById: userId,
      trigger: ExecutionTrigger.MANUAL,
      status: ExecutionStatus.PENDING,
      parameters: dto.parameters || {},
      outputFormat: dto.format || report.defaultFormat,
      report,
    } as DeepPartial<ReportExecution>);

    const savedExecution = await this.reportExecutionRepository.save(execution);

    if (dto.async) {
      // Execute asynchronously
      this.performReportExecution(savedExecution.id, dto.useCache).catch(err =>
        this.logger.error(`Report execution failed for ${reportId}`, err),
      );
    } else {
      // Execute synchronously
      await this.performReportExecution(savedExecution.id, dto.useCache);
      return this.reportExecutionRepository.findOneByOrFail({ id: savedExecution.id });
    }

    return savedExecution;
  }

  async getReportExecutions(organizationId: string, reportId: string, page = 1, limit = 20): Promise<{ data: ReportExecution[]; total: number }> {
    const qb = this.reportExecutionRepository
      .createQueryBuilder('execution')
      .leftJoinAndSelect('execution.triggeredBy', 'triggeredBy')
      .where('execution.organizationId = :organizationId', { organizationId })
      .andWhere('execution.reportId = :reportId', { reportId });

    const total = await qb.getCount();

    qb.orderBy('execution.createdAt', 'DESC')
      .skip((page - 1) * limit)
      .take(limit);

    const data = await qb.getMany();

    return { data, total };
  }

  async scheduleReport(organizationId: string, userId: string, reportId: string, dto: ScheduleReportDto): Promise<Report> {
    const report = await this.reportRepository.findOne({
      where: { id: reportId, organizationId },
    });

    if (!report) {
      throw new NotFoundException('Report not found');
    }

    await this.checkReportPermission(report, userId, 'edit');

    report.schedule = {
      ...report.schedule,
      enabled: true,
      frequency: dto.frequency,
      cron_expression: dto.cronExpression,
      timezone: dto.timezone || 'UTC',
      startDate: dto.startDate,
      endDate: dto.endDate,
      nextRunAt: undefined,
      parameters: dto.parameters || {},
      delivery: dto.delivery || { method: ReportDeliveryMethod.EMAIL, config: {}, recipients: [] },
    } as Report['schedule'];

    const savedReport = await this.reportRepository.save(report);
    await this.registerReportSchedule(savedReport);

    await this.auditService.log({
      organization_id: organizationId,
      userId,
      action: 'REPORT_SCHEDULED',
      resourceType: 'bi_report',
      resourceId: reportId,
      metadata: { frequency: dto.frequency },
    });

    return savedReport;
  }

  async unscheduleReport(organizationId: string, userId: string, reportId: string): Promise<Report> {
    const report = await this.reportRepository.findOne({
      where: { id: reportId, organizationId },
    });

    if (!report) {
      throw new NotFoundException('Report not found');
    }

    await this.checkReportPermission(report, userId, 'edit');

    await this.removeReportSchedule(report);

    report.schedule = { ...report.schedule, enabled: false };
    const savedReport = await this.reportRepository.save(report);

    await this.auditService.log({
      organization_id: organizationId,
      userId,
      action: 'REPORT_UNSCHEDULED',
      resourceType: 'bi_report',
      resourceId: reportId,
    });

    return savedReport;
  }

  // ==================== ALERT METHODS ====================

  async createAlert(
    organizationId: string,
    userId: string,
    dto: CreateAlertDto,
  ): Promise<Alert> {
    const organization = await this.organizationRepository.findOneByOrFail({ id: organizationId });
    const user = await this.userRepository.findOneByOrFail({ id: userId });

    // Validate widget or dataset
    if (dto.widgetId) {
      const widget = await this.widgetRepository.findOne({
        where: { id: dto.widgetId, organizationId },
      });
      if (!widget) {
        throw new NotFoundException('Widget not found');
      }
    }

    if (dto.datasetId) {
      const dataset = await this.datasetRepository.findOne({
        where: { id: dto.datasetId, organizationId },
      });
      if (!dataset) {
        throw new NotFoundException('Dataset not found');
      }
    }

    const alert = this.alertRepository.create({
      name: dto.name,
      description: dto.description,
      type: dto.type,
      severity: dto.severity ?? AlertSeverity.WARNING,
      organization,
      organizationId,
      createdBy: user,
      createdById: userId,
      widgetId: dto.widgetId,
      datasetId: dto.datasetId,
      reportId: dto.reportId,
      dashboardId: dto.dashboardId,
      status: AlertStatus.ACTIVE,
      condition: dto.condition as Alert['condition'],
      frequency: dto.frequency,
      notifications: dto.notifications as Alert['notifications'],
      escalation: dto.escalation as Alert['escalation'],
      suppression: dto.suppression as Alert['suppression'],
      metadata: dto.metadata as Alert['metadata'],
      lastEvaluatedAt: undefined,
      lastTriggeredAt: undefined,
      triggerCount: 0,
    });

    const savedAlert = await this.alertRepository.save(alert);

    await this.auditService.log({
      organization_id: organizationId,
      userId,
      action: 'ALERT_CREATED',
      resourceType: 'bi_alert',
      resourceId: savedAlert.id,
      metadata: { name: savedAlert.name, type: savedAlert.type, severity: savedAlert.severity },
    });

    this.eventEmitter.emit('bi.alert.created', { alert: savedAlert, userId });

    return savedAlert;
  }

  async getAlerts(organizationId: string, query: AlertQueryDto): Promise<{ data: Alert[]; total: number }> {
    const qb = this.alertRepository
      .createQueryBuilder('alert')
      .leftJoinAndSelect('alert.organization', 'organization')
      .leftJoinAndSelect('alert.createdBy', 'createdBy')
      .leftJoinAndSelect('alert.widget', 'widget')
      .leftJoinAndSelect('alert.dataset', 'dataset')
      .where('alert.organizationId = :organizationId', { organizationId });

    if (query.search) {
      qb.andWhere('(alert.name ILIKE :search OR alert.description ILIKE :search)', {
        search: `%${query.search}%`,
      });
    }

    if (query.type) {
      qb.andWhere('alert.type = :type', { type: query.type });
    }

    if (query.status) {
      qb.andWhere('alert.status = :status', { status: query.status });
    }

    if (query.severity) {
      qb.andWhere('alert.severity = :severity', { severity: query.severity });
    }

    if (query.widgetId) {
      qb.andWhere('alert.widgetId = :widgetId', { widgetId: query.widgetId });
    }

    if (query.datasetId) {
      qb.andWhere('alert.datasetId = :datasetId', { datasetId: query.datasetId });
    }

    const total = await qb.getCount();

    qb.orderBy(`alert.${query.sortBy || 'createdAt'}`, (query.sortOrder || 'desc').toUpperCase() as 'ASC' | 'DESC')
      .skip((query.page - 1) * query.limit)
      .take(query.limit);

    const data = await qb.getMany();

    return { data, total };
  }

  async getAlert(organizationId: string, alertId: string): Promise<Alert> {
    const alert = await this.alertRepository.findOne({
      where: { id: alertId, organizationId },
      relations: ['organization', 'createdBy', 'widget', 'dataset'],
    });

    if (!alert) {
      throw new NotFoundException('Alert not found');
    }

    return alert;
  }

  async updateAlert(
    organizationId: string,
    userId: string,
    alertId: string,
    dto: UpdateAlertDto,
  ): Promise<Alert> {
    const alert = await this.alertRepository.findOne({
      where: { id: alertId, organizationId },
    });

    if (!alert) {
      throw new NotFoundException('Alert not found');
    }

    const user = await this.userRepository.findOneByOrFail({ id: userId });

    Object.assign(alert, dto, { updatedBy: user });

    const savedAlert = await this.alertRepository.save(alert);

    await this.auditService.log({
      organization_id: organizationId,
      userId,
      action: 'ALERT_UPDATED',
      resourceType: 'bi_alert',
      resourceId: alertId,
      metadata: { changes: Object.keys(dto) },
    });

    this.eventEmitter.emit('bi.alert.updated', { alert: savedAlert, userId });

    return savedAlert;
  }

  async deleteAlert(organizationId: string, userId: string, alertId: string): Promise<void> {
    const alert = await this.alertRepository.findOne({
      where: { id: alertId, organizationId },
    });

    if (!alert) {
      throw new NotFoundException('Alert not found');
    }

    await this.alertRepository.remove(alert);

    await this.auditService.log({
      organization_id: organizationId,
      userId,
      action: 'ALERT_DELETED',
      resourceType: 'bi_alert',
      resourceId: alertId,
    });

    this.eventEmitter.emit('bi.alert.deleted', { alertId, organizationId });
  }

  async testAlert(organizationId: string, userId: string, alertId: string, dto: TestAlertDto): Promise<any> {
    const alert = await this.alertRepository.findOne({
      where: { id: alertId, organizationId },
      relations: ['widget', 'dataset'],
    });

    if (!alert) {
      throw new NotFoundException('Alert not found');
    }

    // Execute the widget or dataset query
    let result: any;
    if (alert.widgetId) {
      result = await this.executeWidget(organizationId, alert.widgetId, { parameters: dto.parameters });
    } else if (alert.datasetId) {
      // Execute dataset query
      const dataset = await this.datasetRepository.findOne({
        where: { id: alert.datasetId, organizationId },
      });
      if (!dataset) throw new NotFoundException('Dataset not found');
      if (!dataset.sourceConnectionId) throw new BadRequestException('Dataset has no source connection to test');
      const dataSource = await this.dataSourceRepository.findOne({
        where: { id: dataset.sourceConnectionId, organizationId },
      });
      if (!dataSource) {
        throw new NotFoundException('Data source not found');
      }
      result = await this.executeQueryOnDataSource(dataSource, this.getDatasetQuery(dataset, dataSource.type), dto.parameters || {});
    } else {
      throw new BadRequestException('Alert has no widget or dataset to test');
    }

    // Evaluate conditions
    const triggered = this.evaluateAlertConditions([alert.condition], result.data);
    const severity = triggered ? this.determineAlertSeverity([alert.condition], result.data) : alert.severity;

    return {
      triggered,
      severity,
      result: result.data.slice(0, 10),
      evaluatedAt: new Date(),
    };
  }

  async acknowledgeAlert(
    organizationId: string,
    userId: string,
    alertId: string,
    note?: string,
  ): Promise<Alert> {
    const alert = await this.alertRepository.findOne({ where: { id: alertId, organizationId } });
    if (!alert) throw new NotFoundException('Alert not found');

    if (alert.status === AlertStatus.ACKNOWLEDGED) return alert;
    if (alert.status !== AlertStatus.ACTIVE) {
      throw new BadRequestException(`Only active alerts can be acknowledged (current status: ${alert.status})`);
    }

    await this.userRepository.findOneByOrFail({ id: userId });
    alert.status = AlertStatus.ACKNOWLEDGED;
    alert.acknowledgedAt = new Date();
    alert.acknowledgedById = userId;
    alert.updatedById = userId;
    const savedAlert = await this.alertRepository.save(alert);

    await this.auditService.log({
      organization_id: organizationId,
      userId,
      action: 'ALERT_ACKNOWLEDGED',
      resourceType: 'bi_alert',
      resourceId: alertId,
      metadata: note?.trim() ? { note: note.trim() } : undefined,
    });
    this.eventEmitter.emit('bi.alert.acknowledged', { alert: savedAlert, userId });
    return savedAlert;
  }

  // ==================== DATA SOURCE METHODS ====================

  async createDataSource(
    organizationId: string,
    userId: string,
    dto: CreateDataSourceDto,
  ): Promise<BIDataSource> {
    const organization = await this.organizationRepository.findOneByOrFail({ id: organizationId });
    const user = await this.userRepository.findOneByOrFail({ id: userId });

    const dataSource = this.dataSourceRepository.create({
      name: dto.name,
      description: dto.description,
      type: dto.type,
      organization,
      organizationId,
      createdBy: user,
      createdById: userId,
      status: dto.status ?? DataSourceStatus.TESTING,
      connectionConfig: this.encryptConnectionConfig(dto.connectionConfig ?? {}),
      schema: dto.schema,
      capabilities: dto.capabilities,
      performance: dto.performance ?? {},
      monitoring: dto.monitoring ?? { enabled: true },
      accessControl: dto.accessControl,
      metadata: dto.metadata || {},
      isSystem: dto.isSystem ?? false,
      allowQueryBuilder: dto.allowQueryBuilder ?? true,
      readOnly: dto.readOnly ?? false,
    } as DeepPartial<BIDataSource>);

    const savedDataSource = await this.dataSourceRepository.save(dataSource);

    // Test connection asynchronously
    this.testDataSourceConnection(savedDataSource).catch(err =>
      this.logger.error(`Data source connection test failed for ${savedDataSource.id}`, err),
    );

    await this.auditService.log({
      organization_id: organizationId,
      userId,
      action: 'DATA_SOURCE_CREATED',
      resourceType: 'bi_data_source',
      resourceId: savedDataSource.id,
      metadata: { name: savedDataSource.name, type: savedDataSource.type },
    });

    this.eventEmitter.emit('bi.data_source.created', { dataSource: savedDataSource, userId });

    return this.redactDataSource(savedDataSource);
  }

  async getDataSources(organizationId: string, query: DataSourceQueryDto): Promise<{ data: BIDataSource[]; total: number }> {
    const qb = this.dataSourceRepository
      .createQueryBuilder('dataSource')
      .leftJoinAndSelect('dataSource.organization', 'organization')
      .leftJoinAndSelect('dataSource.createdBy', 'createdBy')
      .where('dataSource.organizationId = :organizationId', { organizationId });

    if (query.search) {
      qb.andWhere('(dataSource.name ILIKE :search OR dataSource.description ILIKE :search)', {
        search: `%${query.search}%`,
      });
    }

    if (query.type) {
      qb.andWhere('dataSource.type = :type', { type: query.type });
    }

    if (query.status) {
      qb.andWhere('dataSource.status = :status', { status: query.status });
    }

    if (query.tags && query.tags.length > 0) {
      qb.andWhere('dataSource.metadata->\'tags\' ?| :tags', { tags: query.tags });
    }

    const total = await qb.getCount();

    qb.orderBy(`dataSource.${query.sortBy || 'createdAt'}`, (query.sortOrder || 'desc').toUpperCase() as 'ASC' | 'DESC')
      .skip((query.page - 1) * query.limit)
      .take(query.limit);

    const data = await qb.getMany();

    return { data: data.map((item) => this.redactDataSource(item)), total };
  }

  async getDataSource(organizationId: string, dataSourceId: string): Promise<BIDataSource> {
    const dataSource = await this.dataSourceRepository.findOne({
      where: { id: dataSourceId, organizationId },
      relations: ['organization', 'createdBy'],
    });

    if (!dataSource) {
      throw new NotFoundException('Data source not found');
    }

    return this.redactDataSource(dataSource);
  }

  async updateDataSource(
    organizationId: string,
    userId: string,
    dataSourceId: string,
    dto: UpdateDataSourceDto,
  ): Promise<BIDataSource> {
    const dataSource = await this.dataSourceRepository.findOne({
      where: { id: dataSourceId, organizationId },
    });

    if (!dataSource) {
      throw new NotFoundException('Data source not found');
    }

    const user = await this.userRepository.findOneByOrFail({ id: userId });

    const connectionChanged = dto.connectionConfig !== undefined;
    Object.assign(dataSource, {
      ...dto,
      ...(dto.connectionConfig !== undefined
        ? { connectionConfig: this.encryptConnectionConfig(dto.connectionConfig) }
        : {}),
      updatedBy: user,
      updatedById: userId,
    });

    const savedDataSource = await this.dataSourceRepository.save(dataSource);

    if (connectionChanged) {
      this.testDataSourceConnection(savedDataSource).catch(err =>
        this.logger.error(`Data source connection test failed for ${dataSourceId}`, err),
      );
    }

    await this.auditService.log({
      organization_id: organizationId,
      userId,
      action: 'DATA_SOURCE_UPDATED',
      resourceType: 'bi_data_source',
      resourceId: dataSourceId,
      metadata: { changes: Object.keys(dto) },
    });

    this.eventEmitter.emit('bi.data_source.updated', { dataSource: savedDataSource, userId });

    return this.redactDataSource(savedDataSource);
  }

  async deleteDataSource(organizationId: string, userId: string, dataSourceId: string): Promise<void> {
    const dataSource = await this.dataSourceRepository.findOne({
      where: { id: dataSourceId, organizationId },
    });

    if (!dataSource) {
      throw new NotFoundException('Data source not found');
    }

    // Check if data source is used by datasets
    const datasetCount = await this.datasetRepository.count({
      where: { sourceConnectionId: dataSourceId, organizationId },
    });
    if (datasetCount > 0) {
      throw new BadRequestException(`Cannot delete data source: used by ${datasetCount} dataset(s)`);
    }

    await this.dataSourceRepository.remove(dataSource);

    await this.auditService.log({
      organization_id: organizationId,
      userId,
      action: 'DATA_SOURCE_DELETED',
      resourceType: 'bi_data_source',
      resourceId: dataSourceId,
    });

    this.eventEmitter.emit('bi.data_source.deleted', { dataSourceId, organizationId });
  }

  async testDataSource(organizationId: string, dataSourceId: string, dto: TestDataSourceDto): Promise<any> {
    const dataSource = await this.dataSourceRepository.findOne({
      where: { id: dataSourceId, organizationId },
    });

    if (!dataSource) {
      throw new NotFoundException('Data source not found');
    }

    const startTime = Date.now();
    try {
      const connectionConfig = this.decryptConnectionConfig(dataSource.connectionConfig ?? {});
      const testConfig = { ...connectionConfig, ...(dto.config ?? {}) };
      if (dto.credentials) {
        if (dto.credentials.username) testConfig.username = dto.credentials.username;
        if (dto.credentials.password) testConfig.password = dto.credentials.password;
        if (dto.credentials.token) {
          testConfig.auth = {
            ...testConfig.auth,
            config: { ...testConfig.auth?.config, token: dto.credentials.token },
          };
        }
      }
      const result = await this.testConnection(dataSource.type, testConfig);

      dataSource.status = DataSourceStatus.ACTIVE;
      dataSource.monitoring = {
        ...dataSource.monitoring,
        enabled: dataSource.monitoring?.enabled ?? true,
        lastHealthCheckAt: new Date(),
        lastHealthStatus: 'healthy',
      };
      dataSource.metadata = { ...dataSource.metadata, lastConnectionError: undefined };
      await this.dataSourceRepository.save(dataSource);

      return {
        success: true,
        message: 'Connection successful',
        latencyMs: Date.now() - startTime,
        serverInfo: result,
      };
    } catch (error) {
      dataSource.status = DataSourceStatus.ERROR;
      dataSource.monitoring = {
        ...dataSource.monitoring,
        enabled: dataSource.monitoring?.enabled ?? true,
        lastHealthCheckAt: new Date(),
        lastHealthStatus: 'unhealthy',
      };
      dataSource.metadata = {
        ...dataSource.metadata,
        lastConnectionError: error instanceof Error ? error.message : String(error),
      };
      await this.dataSourceRepository.save(dataSource);

      return {
        success: false,
        message: error.message,
        latencyMs: Date.now() - startTime,
      };
    }
  }

  // ==================== STATS & DASHBOARD ====================

  async getStats(organizationId: string): Promise<DashboardStats> {
    const [
      totalDashboards,
      publishedDashboards,
      totalWidgets,
      totalReports,
      scheduledReports,
      totalAlerts,
      activeAlerts,
      totalDatasets,
      totalDataSources,
    ] = await Promise.all([
      this.dashboardRepository.count({ where: { organizationId } }),
      this.dashboardRepository.count({ where: { organizationId, status: DashboardStatus.PUBLISHED } }),
      this.widgetRepository.count({ where: { organizationId } }),
      this.reportRepository.count({ where: { organizationId } }),
      this.reportRepository
        .createQueryBuilder('report')
        .where('report.organizationId = :organizationId', { organizationId })
        .andWhere("report.schedule->>'enabled' = 'true'")
        .getCount(),
      this.alertRepository.count({ where: { organizationId } }),
      this.alertRepository.count({ where: { organizationId, status: AlertStatus.ACTIVE } }),
      this.datasetRepository.count({ where: { organizationId } }),
      this.dataSourceRepository.count({ where: { organizationId } }),
    ]);

    return {
      totalDashboards,
      publishedDashboards,
      totalWidgets,
      totalReports,
      scheduledReports,
      totalAlerts,
      activeAlerts,
      totalDatasets,
      totalDataSources,
    };
  }

  // ==================== PRIVATE HELPER METHODS ====================

  private async checkDashboardPermission(dashboard: Dashboard, userId: string, required: 'view' | 'edit' | 'owner'): Promise<void> {
    const { roles: userRoles, teams: userTeams } = await this.getUserAccess(userId);
    const sharing = dashboard.sharing || { users: [], roles: [], teams: [] };
    const isOwner = dashboard.ownerId === userId;
    const hasPermission = (permission: 'view' | 'edit') =>
      sharing.users.some((entry) => entry.user_id === userId && entry.permission === permission) ||
      sharing.roles.some((entry) => userRoles.includes(entry.role) && entry.permission === permission) ||
      sharing.teams.some((entry) => userTeams.includes(entry.team_id) && entry.permission === permission);

    if (required === 'owner' && !isOwner) {
      throw new ForbiddenException('Only owners can perform this action');
    }
    if (required === 'edit' && !isOwner && !hasPermission('edit')) {
      throw new ForbiddenException('Insufficient permissions to edit');
    }
    if (required === 'view' && !isOwner && !hasPermission('view') && !hasPermission('edit') && !dashboard.isPublic) {
      throw new ForbiddenException('Insufficient permissions to view');
    }
  }

  private async checkReportPermission(report: Report, userId: string, required: 'view' | 'edit' | 'owner'): Promise<void> {
    const permissions = report.permissions || { viewers: [], editors: [], owners: [] };
    const { roles: userRoles, teams: userTeams } = await this.getUserAccess(userId);

    const hasPermission = (list: any[], permission: string) =>
      list.some(p =>
        (p.type === 'user' && p.identifier === userId) ||
        (p.type === 'role' && userRoles.includes(p.identifier)) ||
        (p.type === 'team' && userTeams.includes(p.identifier))
      );

    const isOwner = report.ownerId === userId || hasPermission(permissions.owners, 'owner');
    if (required === 'owner' && !isOwner) {
      throw new ForbiddenException('Only owners can perform this action');
    }
    if (required === 'edit' && !hasPermission(permissions.editors, 'edit') && !isOwner) {
      throw new ForbiddenException('Insufficient permissions to edit');
    }
    if (required === 'view' && !hasPermission(permissions.viewers, 'view') && !hasPermission(permissions.editors, 'edit') && !isOwner) {
      throw new ForbiddenException('Insufficient permissions to view');
    }
  }

  private async getUserAccess(userId: string): Promise<{ roles: string[]; teams: string[] }> {
    const user = await this.userRepository.findOne({
      where: { id: userId },
      select: { id: true, role: true, team_id: true },
    });

    return {
      roles: user?.role ? [user.role] : [],
      teams: user?.team_id ? [user.team_id] : [],
    };
  }

  private getDefaultVisualizationConfig(type: WidgetType): Record<string, any> {
    const configs: Record<WidgetType, Record<string, any>> = {
      [WidgetType.CHART_LINE]: { chartType: 'line', xAxis: '', yAxis: [], groupBy: '', colors: ['#3B82F6'] },
      [WidgetType.CHART_BAR]: { chartType: 'bar', xAxis: '', yAxis: [], groupBy: '', colors: ['#10B981'] },
      [WidgetType.CHART_PIE]: { chartType: 'pie', xAxis: '', yAxis: [], colors: ['#3B82F6', '#10B981', '#F59E0B', '#EF4444'] },
      [WidgetType.CHART_DONUT]: { chartType: 'donut', xAxis: '', yAxis: [], colors: ['#3B82F6', '#10B981', '#F59E0B', '#EF4444'] },
      [WidgetType.CHART_AREA]: { chartType: 'area', xAxis: '', yAxis: [], groupBy: '', colors: ['#3B82F6'] },
      [WidgetType.CHART_SCATTER]: { chartType: 'scatter', xAxis: '', yAxis: [], groupBy: '', colors: ['#3B82F6'] },
      [WidgetType.CHART_HEATMAP]: { chartType: 'heatmap', xAxis: '', yAxis: '', colorScale: 'blues' },
      [WidgetType.CHART_GAUGE]: { chartType: 'gauge', min: 0, max: 100, thresholds: [] },
      [WidgetType.CHART_KPI]: { format: 'number', prefix: '', suffix: '', decimals: 2, trend: true },
      [WidgetType.TABLE]: { columns: [], pagination: true, pageSize: 20, sortable: true, filterable: true },
      [WidgetType.PIVOT_TABLE]: { rows: [], columns: [], values: [], aggregator: 'sum' },
      [WidgetType.METRIC_CARD]: { format: 'number', prefix: '', suffix: '', decimals: 2, comparison: true },
      [WidgetType.PROGRESS_BAR]: { min: 0, max: 100, color: '#3B82F6', showLabel: true },
      [WidgetType.FUNNEL]: { stages: [], valueField: '', labelField: '' },
      [WidgetType.TREEMAP]: { hierarchy: [], valueField: '', colorField: '' },
      [WidgetType.SUNBURST]: { hierarchy: [], valueField: '' },
      [WidgetType.SANKEY]: { sourceField: '', targetField: '', valueField: '' },
      [WidgetType.MAP]: { geoField: '', valueField: '', mapType: 'choropleth' },
      [WidgetType.TEXT]: { content: '', markdown: true },
      [WidgetType.IMAGE]: { url: '', alt: '', link: '' },
      [WidgetType.IFRAME]: { url: '', height: 400 },
      [WidgetType.CUSTOM]: { component: '', props: {} },
    };
    return configs[type] || {};
  }

  private async executeSqlWidget(
    widget: Widget,
    parameters: Record<string, any>,
    organizationId: string,
  ): Promise<WidgetExecutionResult> {
    let dataset: Dataset | null = null;
    if (widget.datasetId) {
      dataset = await this.datasetRepository.findOne({ where: { id: widget.datasetId, organizationId } });
      if (!dataset) throw new NotFoundException('Widget dataset not found');
    }
    const sourceConnectionId = dataset?.sourceConnectionId || widget.metadata?.sourceConnectionId;
    if (!sourceConnectionId) {
      throw new BadRequestException('SQL widgets require a dataset or metadata.sourceConnectionId');
    }
    const dataSource = await this.dataSourceRepository.findOne({ where: { id: sourceConnectionId, organizationId } });
    if (!dataSource) throw new NotFoundException('Widget data source not found');
    const query = widget.query?.trim() || (dataset ? this.getDatasetQuery(dataset, dataSource.type) : '');
    if (!query) throw new BadRequestException('SQL widget query is required');
    const result = await this.executeQueryOnDataSource(dataSource, query, parameters || {});
    return {
      data: result.rows,
      metadata: { columns: result.columns, rowCount: result.rows.length, executionTimeMs: 0, cached: false },
    };
  }

  private async executeApiWidget(widget: Widget, parameters: Record<string, any>): Promise<WidgetExecutionResult> {
    const config = widget.apiConfig;
    if (!config?.url) throw new BadRequestException('API widget requires an endpoint URL');
    const method = String(config.method || 'GET').toUpperCase();
    if (method !== 'GET') throw new NotImplementedException('API widgets currently support safe GET requests only');

    let url: URL;
    try {
      url = new URL(config.url);
    } catch {
      throw new BadRequestException('API widget endpoint URL is invalid');
    }
    await this.assertPublicApiUrl(url);
    for (const [key, value] of Object.entries({ ...(config.params || {}), ...(parameters || {}) })) {
      url.searchParams.set(key, typeof value === 'string' ? value : JSON.stringify(value));
    }

    const headers: Record<string, string> = {};
    for (const [key, value] of Object.entries(config.headers || {})) {
      if (/^[!#$%&'*+.^_`|~0-9A-Za-z-]+$/.test(key) && typeof value === 'string') headers[key] = value;
    }
    const authentication = config.authentication;
    const credentials = authentication?.credentials || {};
    const authenticationType = authentication?.type?.toLowerCase();
    if ((authenticationType === 'bearer' || authenticationType === 'bearer_token') && credentials.token) {
      headers.Authorization = `Bearer ${credentials.token}`;
    } else if (authenticationType === 'api_key' && (credentials.key || credentials.name) && (credentials.value || credentials.token)) {
      const key = String(credentials.key || credentials.name);
      const value = String(credentials.value || credentials.token);
      if (String(credentials.location).toLowerCase() === 'query') url.searchParams.set(key, value);
      else headers[key] = value;
    } else if (authenticationType && !['none', 'bearer', 'bearer_token', 'api_key'].includes(authenticationType)) {
      throw new NotImplementedException(`API widget authentication type ${authentication.type} is not supported`);
    }

    const response = await fetch(url, {
      method,
      headers,
      redirect: 'error',
      signal: AbortSignal.timeout(10_000),
    });
    if (!response.ok) throw new BadRequestException(`API widget endpoint responded with HTTP ${response.status}`);
    if (!response.headers.get('content-type')?.toLowerCase().includes('application/json')) {
      throw new BadRequestException('API widget endpoint must return JSON');
    }

    const reader = response.body?.getReader();
    if (!reader) throw new BadRequestException('API widget endpoint returned an empty response');
    const chunks: Uint8Array[] = [];
    let responseBytes = 0;
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      responseBytes += value.byteLength;
      if (responseBytes > 5 * 1024 * 1024) {
        await reader.cancel();
        throw new BadRequestException('API widget response exceeds the 5 MiB limit');
      }
      chunks.push(value);
    }

    let payload: any;
    try {
      payload = JSON.parse(Buffer.concat(chunks).toString('utf8'));
    } catch {
      throw new BadRequestException('API widget endpoint returned invalid JSON');
    }
    const candidateRows = Array.isArray(payload)
      ? payload
      : payload && typeof payload === 'object'
        ? payload.data ?? payload.results ?? payload.records ?? [payload]
        : [payload];
    const rows = Array.isArray(candidateRows)
      ? candidateRows.map((row) => row && typeof row === 'object' ? row : { value: row })
      : [candidateRows && typeof candidateRows === 'object' ? candidateRows : { value: candidateRows }];
    const columns = Object.keys(rows[0] || {}).map((name) => ({ name, type: typeof rows[0][name] }));
    return {
      data: rows,
      metadata: { columns, rowCount: rows.length, executionTimeMs: 0, cached: false },
    };
  }

  private async assertPublicApiUrl(url: URL): Promise<void> {
    if (url.protocol !== 'https:' || url.username || url.password) {
      throw new BadRequestException('API widgets require an HTTPS URL without embedded credentials');
    }
    const hostname = url.hostname.replace(/^\[|\]$/g, '').toLowerCase();
    if (!hostname || hostname === 'localhost' || hostname.endsWith('.localhost') || hostname.endsWith('.local')) {
      throw new BadRequestException('API widget endpoint must use a public host');
    }
    const addresses = isIP(hostname)
      ? [{ address: hostname }]
      : await lookup(hostname, { all: true, verbatim: true });
    if (!addresses.length || addresses.some(({ address }) => !this.isPublicIpAddress(address))) {
      throw new BadRequestException('API widget endpoint must resolve only to public IP addresses');
    }
  }

  private isPublicIpAddress(address: string): boolean {
    const family = isIP(address);
    if (family === 4) {
      const [a, b] = address.split('.').map(Number);
      return !(
        a === 0 || a === 10 || a === 127 || a >= 224 ||
        (a === 100 && b >= 64 && b <= 127) ||
        (a === 169 && b === 254) ||
        (a === 172 && b >= 16 && b <= 31) ||
        (a === 192 && (b === 0 || b === 168)) ||
        (a === 198 && (b === 18 || b === 19))
      );
    }
    if (family === 6) {
      const firstSegment = parseInt(address.split(':')[0] || '0', 16);
      return (firstSegment & 0xe000) === 0x2000 && !address.toLowerCase().startsWith('2002:');
    }
    return false;
  }

  private async executeDatasetWidget(
    widget: Widget,
    parameters: Record<string, any>,
    organizationId: string,
  ): Promise<WidgetExecutionResult> {
    if (!widget.datasetId) throw new BadRequestException('Dataset widgets require a dataset');
    const dataset = await this.datasetRepository.findOne({ where: { id: widget.datasetId, organizationId } });
    if (!dataset) throw new NotFoundException('Widget dataset not found');
    if (dataset.sourceConnectionId) {
      const dataSource = await this.dataSourceRepository.findOne({
        where: { id: dataset.sourceConnectionId, organizationId },
      });
      if (!dataSource) throw new NotFoundException('Dataset data source not found');
      const result = await this.executeQueryOnDataSource(
        dataSource,
        this.getDatasetQuery(dataset, dataSource.type),
        parameters || {},
      );
      return {
        data: result.rows,
        metadata: { columns: result.columns, rowCount: result.rows.length, executionTimeMs: 0, cached: false },
      };
    }

    const data = dataset.sampleData || [];
    const columns = dataset.columns?.length
      ? dataset.columns.map(({ name, type }) => ({ name, type }))
      : Object.keys(data[0] || {}).map((name) => ({ name, type: typeof data[0][name] }));
    return { data, metadata: { columns, rowCount: data.length, executionTimeMs: 0, cached: false } };
  }

  private async executeCubeWidget(widget: Widget, parameters: Record<string, any>): Promise<WidgetExecutionResult> {
    throw new NotImplementedException('Cube widget execution requires a configured cube provider');
  }

  private async executeManualWidget(widget: Widget, parameters: Record<string, any>): Promise<WidgetExecutionResult> {
    const data = widget.metadata?.manualData || [];
    return {
      data,
      metadata: {
        columns: Object.keys(data[0] || {}).map(k => ({ name: k, type: 'string' })),
        rowCount: data.length,
        executionTimeMs: 0,
        cached: false,
      },
    };
  }

  private async executeRealtimeWidget(widget: Widget, parameters: Record<string, any>): Promise<WidgetExecutionResult> {
    throw new NotImplementedException('Realtime widget execution requires a configured stream provider');
  }

  private async checkWidgetAlerts(widget: Widget, result: WidgetExecutionResult): Promise<void> {
    if (!widget.alertConfig?.conditions) return;

    for (const condition of widget.alertConfig.conditions) {
      const columnData = result.data.map(row => row[condition.metric]).filter(v => v != null);
      if (columnData.length === 0) continue;

      const value = columnData.reduce((a, b) => a + Number(b), 0) / columnData.length;
      const triggered = this.evaluateCondition(condition.operator, value, condition.threshold);

      if (triggered) {
        // Create alert event
        this.eventEmitter.emit('bi.widget.alert.triggered', {
          widgetId: widget.id,
          condition,
          value,
          severity: condition.severity,
          timestamp: new Date(),
        });

        // Send notifications
        if (widget.alertConfig.notifications) {
          for (const notification of widget.alertConfig.notifications) {
            await this.sendAlertNotification(notification, widget, condition, value);
          }
        }
      }
    }
  }

  private evaluateCondition(operator: string, value: number, threshold: any): boolean {
    switch (operator) {
      case 'gt': return value > threshold;
      case 'lt': return value < threshold;
      case 'gte': return value >= threshold;
      case 'lte': return value <= threshold;
      case 'eq': return value === threshold;
      case 'neq': return value !== threshold;
      case 'between': return Array.isArray(threshold) && value >= threshold[0] && value <= threshold[1];
      case 'outside': return Array.isArray(threshold) && (value < threshold[0] || value > threshold[1]);
      case 'is_null': return value == null;
      case 'is_not_null': return value != null;
      default: return false;
    }
  }

  private evaluateAlertConditions(conditionOrConditions: any | any[], data: any[]): boolean {
    const conditions = Array.isArray(conditionOrConditions) ? conditionOrConditions : [conditionOrConditions];
    return conditions.every(condition => {
      const columnData = data.map(row => row[condition.metric]).filter(v => v != null);
      if (columnData.length === 0) return false;
      const value = columnData.reduce((a, b) => a + Number(b), 0) / columnData.length;
      return this.evaluateCondition(condition.operator, value, condition.threshold ?? condition.value);
    });
  }

  private determineAlertSeverity(conditionOrConditions: any | any[], data: any[]): AlertSeverity {
    const conditions = Array.isArray(conditionOrConditions) ? conditionOrConditions : [conditionOrConditions];
    let maxSeverity: AlertSeverity = AlertSeverity.INFO;
    for (const condition of conditions) {
      const columnData = data.map(row => row[condition.metric]).filter(v => v != null);
      if (columnData.length === 0) continue;
      const value = columnData.reduce((a, b) => a + Number(b), 0) / columnData.length;
      if (this.evaluateCondition(condition.operator, value, condition.threshold ?? condition.value)) {
        const severityOrder = [AlertSeverity.INFO, AlertSeverity.WARNING, AlertSeverity.CRITICAL];
        const conditionSeverity = condition.severity || AlertSeverity.WARNING;
        if (severityOrder.indexOf(conditionSeverity) > severityOrder.indexOf(maxSeverity)) {
          maxSeverity = conditionSeverity;
        }
      }
    }
    return maxSeverity;
  }

  private async sendAlertNotification(notification: any, target: Widget | Alert, condition: any, value: number): Promise<void> {
    const requestedChannel = notification?.channel || notification?.type;
    const channelMap: Record<string, 'email' | 'in_app' | 'sms' | 'push'> = {
      email: 'email',
      in_app: 'in_app',
      sms: 'sms',
      push: 'push',
    };
    const channel = channelMap[requestedChannel];
    if (!channel) {
      this.logger.warn(`BI alert ${target.id} requested unsupported notification channel: ${requestedChannel || 'unknown'}`);
      return;
    }

    const config = notification.config || {};
    const userId = config.userId || target.createdById;
    let defaultRecipient = userId;
    if ((channel === 'email' || channel === 'sms') && !config.to && !config.recipients?.length && userId) {
      const user = await this.userRepository.findOne({
        where: { id: userId, organization_id: target.organizationId },
        select: { id: true, email: true, phone: true },
      });
      defaultRecipient = channel === 'email' ? user?.email : user?.phone;
    }
    const recipients = Array.isArray(config.recipients) && config.recipients.length
      ? config.recipients
      : [config.to || defaultRecipient].filter(Boolean);
    const results = await Promise.all(recipients.map(async (recipient: string) => {
      const isUserChannel = channel === 'in_app' || channel === 'push';
      const sent = await this.notificationsService.send({
        channel,
        config: isUserChannel ? { ...config, userId: recipient } : { ...config, to: recipient },
        userId: isUserChannel ? recipient : userId,
        organizationId: target.organizationId,
        type: 'bi_alert',
        title: `BI alert: ${target instanceof Alert ? target.name : target.name}`,
        message: `Condition ${condition?.metric || 'unknown'} evaluated to ${value}.`,
        metadata: { targetId: target.id, condition, value },
        priority: (target instanceof Alert ? target.severity : condition?.severity) || 'normal',
      });
      return sent;
    }));
    if (results.some((sent) => sent)) {
      this.logger.log(`Delivered BI alert ${target.id} notification via ${channel}`);
    } else {
      this.logger.warn(`BI alert ${target.id} notification via ${channel} had no deliverable recipient`);
    }
  }

  private async cloneWidgetInternal(
    organizationId: string,
    userId: string,
    widgetId: string,
    overrides: Partial<Widget> = {},
  ): Promise<Widget> {
    const sourceWidget = await this.widgetRepository.findOne({
      where: { id: widgetId, organizationId },
    });

    if (!sourceWidget) {
      throw new NotFoundException('Widget not found');
    }

    const user = await this.userRepository.findOneByOrFail({ id: userId });
    const organization = await this.organizationRepository.findOneByOrFail({ id: organizationId });

    const clonedWidget = this.widgetRepository.create({
      ...sourceWidget,
      id: undefined,
      name: overrides.name || `${sourceWidget.name} (Copy)`,
      organization,
      createdBy: user,
      metadata: { ...sourceWidget.metadata, clonedFrom: widgetId, clonedAt: new Date() },
      ...overrides,
    });

    return this.widgetRepository.save(clonedWidget);
  }

  private async generateReportNumber(organizationId: string): Promise<string> {
    const year = new Date().getFullYear();
    const count = await this.reportRepository.count({ where: { organizationId } });
    return `RPT-${year}-${String(count + 1).padStart(6, '0')}`;
  }

  private async performReportExecution(executionId: string, useCache: boolean = true): Promise<void> {
    const execution = await this.reportExecutionRepository.findOne({
      where: { id: executionId },
      relations: ['report'],
    });

    if (!execution) return;

    execution.status = ExecutionStatus.RUNNING;
    execution.startedAt = new Date();
    await this.reportExecutionRepository.save(execution);

    try {
      const report = execution.report;
      const sources = report?.dataSources || [];
      if (!report || sources.length === 0) {
        throw new BadRequestException('Report requires at least one configured data source');
      }

      const datasets: Array<{ datasetId: string; name: string; columns: Array<{ name: string; type: string }>; data: any[] }> = [];
      for (const source of sources) {
        const dataset = await this.datasetRepository.findOne({
          where: { id: source.datasetId, organizationId: execution.organizationId },
        });
        if (!dataset) throw new NotFoundException(`Report dataset ${source.datasetId} not found`);

        if (!dataset.sourceConnectionId) {
          const data = dataset.sampleData || [];
          const columns = dataset.columns?.map(({ name, type }) => ({ name, type })) ||
            Object.keys(data[0] || {}).map((name) => ({ name, type: typeof data[0][name] }));
          datasets.push({ datasetId: dataset.id, name: dataset.name, columns, data });
          continue;
        }

        const dataSource = await this.dataSourceRepository.findOne({
          where: { id: dataset.sourceConnectionId, organizationId: execution.organizationId },
        });
        if (!dataSource) throw new NotFoundException(`Data source for dataset ${dataset.id} not found`);
        const query = source.query?.trim() || this.getDatasetQuery(dataset, dataSource.type);
        const result = await this.executeQueryOnDataSource(dataSource, query, {
          ...(execution.parameters || {}),
          ...(source.parameters || {}),
        });
        datasets.push({ datasetId: dataset.id, name: dataset.name, columns: result.columns, data: result.rows });
      }

      const format = execution.outputFormat || report.defaultFormat;
      let content: string;
      let contentType: string;
      if (format === ReportFormat.JSON) {
        contentType = 'application/json';
        content = JSON.stringify({ reportId: report.id, reportNumber: report.reportNumber, datasets }, null, 2);
      } else if (format === ReportFormat.CSV) {
        contentType = 'text/csv; charset=utf-8';
        const fields = [...new Set(datasets.flatMap((dataset) => dataset.columns.map((column) => column.name)))];
        const csvValue = (value: any) => {
          const text = value == null ? '' : typeof value === 'object' ? JSON.stringify(value) : String(value);
          return /[",\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
        };
        content = [['dataset', ...fields], ...datasets.flatMap((dataset) =>
          dataset.data.map((row) => [dataset.name, ...fields.map((field) => row[field])]),
        )].map((row) => row.map(csvValue).join(',')).join('\r\n');
      } else {
        throw new NotImplementedException(`Report output format ${format} is not supported yet`);
      }

      const outputSizeBytes = Buffer.byteLength(content, 'utf8');
      if (outputSizeBytes > 10 * 1024 * 1024) {
        throw new BadRequestException('Report output exceeds the 10 MiB inline result limit');
      }
      execution.status = ExecutionStatus.COMPLETED;
      execution.completedAt = new Date();
      execution.durationSeconds = Math.max(0, Math.round((execution.completedAt.getTime() - execution.startedAt.getTime()) / 1000));
      execution.outputSizeBytes = outputSizeBytes;
      execution.outputUrl = null;
      execution.rowCount = datasets.reduce((count, dataset) => count + dataset.data.length, 0);
      execution.metadata = { ...execution.metadata, content, contentType, datasetCount: datasets.length };
      await this.reportExecutionRepository.save(execution);

      this.eventEmitter.emit('bi.report.execution.completed', { execution });
    } catch (error) {
      execution.status = ExecutionStatus.FAILED;
      execution.completedAt = new Date();
      execution.errorMessage = error instanceof Error ? error.message : String(error);
      execution.errorDetails = error instanceof Error ? { stack: error.stack } : { error };
      await this.reportExecutionRepository.save(execution);

      this.eventEmitter.emit('bi.report.execution.failed', { execution, error });
    }
  }

  private async registerReportSchedule(report: Report): Promise<void> {
    if (!report.schedule?.enabled) return;
    const scheduledAt = report.schedule.nextRunAt ? new Date(report.schedule.nextRunAt) : undefined;
    report.schedule = {
      ...report.schedule,
      nextRunAt: scheduledAt && scheduledAt.getTime() > Date.now()
        ? scheduledAt
        : this.calculateNextReportRun(report.schedule),
    };
    await this.reportRepository.save(report);
  }

  private async removeReportSchedule(report: Report): Promise<void> {
    if (report.schedule) {
      report.schedule = { ...report.schedule, enabled: false, nextRunAt: undefined };
    }
  }

  private async performDatasetRefresh(dataset: Dataset): Promise<void> {
    if (!dataset.sourceConnectionId) {
      throw new BadRequestException('Dataset refresh requires a source connection');
    }
    const dataSource = await this.dataSourceRepository.findOne({
      where: { id: dataset.sourceConnectionId, organizationId: dataset.organizationId },
    });
    if (!dataSource) throw new NotFoundException('Dataset data source not found');

    const result = await this.executeQueryOnDataSource(
      dataSource,
      this.getDatasetQuery(dataset, dataSource.type),
    );
    const sampleData = result.rows.slice(0, 100);
    dataset.columns = result.columns.map(({ name, type }) => ({ name, type, nullable: true }));
    dataset.sampleData = sampleData;
    dataset.rowCount = result.rows.length;
    dataset.sizeBytes = Buffer.byteLength(JSON.stringify(result.rows), 'utf8');
    dataset.status = DatasetStatus.ACTIVE;
    dataset.lastRefreshedAt = new Date();
    dataset.nextRefreshAt = this.calculateNextRefresh(dataset.refreshPolicy);
  }

  private calculateNextRefresh(policy: any): Date | null {
    if (!policy?.enabled || policy.frequency === 'manual') return null;
    const now = new Date();
    switch (policy.frequency) {
      case 'hourly': return new Date(now.getTime() + 60 * 60 * 1000);
      case 'daily': return new Date(now.getTime() + 24 * 60 * 60 * 1000);
      case 'weekly': return new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000);
      case 'monthly': return new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000);
      case 'realtime': return new Date(now.getTime() + 60 * 1000);
      default: return new Date(now.getTime() + 24 * 60 * 60 * 1000);
    }
  }

  private async executeQueryOnDataSource(
    dataSource: BIDataSource,
    query: string,
    parameters: Record<string, any> = {},
  ): Promise<{ columns: Array<{ name: string; type: string }>; rows: any[]; data: any[] }> {
    const normalizedQuery = query.trim();
    if (!/^(select|with)\b/i.test(normalizedQuery) || /;\s*\S/.test(normalizedQuery)) {
      throw new BadRequestException('Analytics data source queries must be a single read-only SELECT statement');
    }

    const driverType = this.getTypeOrmDriver(dataSource.type);
    if (!driverType) {
      throw new BadRequestException(`Query execution is not supported for data source type ${dataSource.type}`);
    }

    const external = this.createExternalDataSource(driverType, this.decryptConnectionConfig(dataSource.connectionConfig ?? {}));
    try {
      await external.initialize();
      const [escapedQuery, escapedParameters] = external.driver.escapeQueryWithParameters(
        normalizedQuery,
        parameters || {},
        {},
      );
      const rows = await external.query(escapedQuery, escapedParameters);
      const firstRow = rows[0] ?? {};
      return {
        columns: Object.keys(firstRow).map((name) => ({ name, type: typeof firstRow[name] })),
        rows,
        data: rows,
      };
    } finally {
      if (external.isInitialized) await external.destroy();
    }
  }

  private getDatasetQuery(dataset: Dataset, sourceType: DataSourceType): string {
    if (![DatasetType.QUERY, DatasetType.VIEW, DatasetType.TABLE].includes(dataset.type)) {
      throw new NotImplementedException(`Dataset refresh is not implemented for type: ${dataset.type}`);
    }
    if (dataset.query?.trim()) return dataset.query.trim();
    return this.buildSampleTableQuery(dataset.sourceTable, sourceType)
      .replace(/^SELECT\s+TOP\s+100\s+/i, 'SELECT ')
      .replace(/\s+FETCH\s+FIRST\s+100\s+ROWS\s+ONLY\s*$/i, '')
      .replace(/\s+LIMIT\s+100\s*$/i, '');
  }

  private buildSampleTableQuery(sourceTable: string | undefined, sourceType: DataSourceType): string {
    const table = sourceTable?.trim();
    if (!table || !/^[A-Za-z_][A-Za-z0-9_$]*(?:\.[A-Za-z_][A-Za-z0-9_$]*)?$/.test(table)) {
      throw new BadRequestException('Source table must be a simple table name or schema.table identifier');
    }
    switch (sourceType) {
      case DataSourceType.SQL_SERVER:
        return `SELECT TOP 100 * FROM ${table}`;
      case DataSourceType.ORACLE:
        return `SELECT * FROM ${table} FETCH FIRST 100 ROWS ONLY`;
      default:
        return `SELECT * FROM ${table} LIMIT 100`;
    }
  }

  private async testConnection(type: DataSourceType, config: BIDataSource['connectionConfig']): Promise<{ connected: true; latencyMs: number; serverInfo?: unknown }> {
    const startTime = Date.now();
    if (type === DataSourceType.REST_API || type === DataSourceType.GRAPHQL) {
      const baseUrl = config?.baseUrl;
      if (!baseUrl) throw new BadRequestException('A base URL is required to test this data source');
      const headers: Record<string, string> = { ...(config.headers ?? {}) };
      if (String(config.auth?.type).toLowerCase() === 'bearer_token') {
        const token = config.auth.config?.token;
        if (token) headers.Authorization = `Bearer ${token}`;
      }
      const response = await fetch(baseUrl, { method: 'GET', headers, signal: AbortSignal.timeout(config.queryTimeout ?? 10_000) });
      if (!response.ok) throw new Error(`Endpoint responded with HTTP ${response.status}`);
      return { connected: true, latencyMs: Date.now() - startTime, serverInfo: { status: response.status } };
    }

    const driverType = this.getTypeOrmDriver(type);
    if (!driverType) throw new BadRequestException(`Connection testing is not supported for data source type ${type}`);
    const external = this.createExternalDataSource(driverType, config);
    try {
      await external.initialize();
      const rows = await external.query('SELECT 1 AS connected');
      return { connected: true, latencyMs: Date.now() - startTime, serverInfo: rows?.[0] };
    } finally {
      if (external.isInitialized) await external.destroy();
    }
  }

  private getTypeOrmDriver(type: DataSourceType): string | undefined {
    switch (type) {
      case DataSourceType.POSTGRESQL: return 'postgres';
      case DataSourceType.MYSQL: return 'mysql';
      case DataSourceType.SQL_SERVER: return 'mssql';
      case DataSourceType.ORACLE: return 'oracle';
      default: return undefined;
    }
  }

  private createExternalDataSource(driverType: string, config: BIDataSource['connectionConfig']): DataSource {
    if (!config?.connectionString && !config?.host) throw new BadRequestException('A connection string or host is required');
    return new DataSource({
      type: driverType,
      url: config.connectionString,
      host: config.host,
      port: config.port,
      username: config.username,
      password: config.password,
      database: config.database,
      schema: config.schema,
      ssl: config.ssl,
      connectTimeoutMS: config.connectionTimeout,
      extra: { connectionLimit: config.poolSize },
      logging: false,
      synchronize: false,
    } as any);
  }

  private encryptConnectionConfig(config: BIDataSource['connectionConfig']): BIDataSource['connectionConfig'] {
    const encrypted = { ...config };
    if (encrypted.password && !encrypted.password.startsWith('enc:v1:')) {
      encrypted.password = `enc:v1:${this.encryptionService.encrypt(encrypted.password)}`;
    }
    if (encrypted.auth?.config) {
      encrypted.auth = {
        ...encrypted.auth,
        config: { __encrypted: this.encryptionService.encrypt(JSON.stringify(encrypted.auth.config)) },
      };
    }
    return encrypted;
  }

  private decryptConnectionConfig(config: BIDataSource['connectionConfig']): BIDataSource['connectionConfig'] {
    const decrypted = { ...config };
    if (decrypted.password?.startsWith('enc:v1:')) {
      decrypted.password = this.encryptionService.decrypt(decrypted.password.slice('enc:v1:'.length));
    }
    const encryptedAuth = decrypted.auth?.config?.__encrypted;
    if (typeof encryptedAuth === 'string') {
      decrypted.auth = {
        ...decrypted.auth,
        config: JSON.parse(this.encryptionService.decrypt(encryptedAuth)),
      };
    }
    return decrypted;
  }

  private redactDataSource(dataSource: BIDataSource): BIDataSource {
    const config = dataSource.connectionConfig;
    const redactedConfig = config
      ? {
          ...config,
          password: undefined,
          connectionString: config.connectionString?.replace(/:\/\/([^:/]+):([^@]+)@/, '://$1:***@'),
          auth: config.auth ? { ...config.auth, config: {} } : undefined,
        }
      : config;
    return { ...dataSource, connectionConfig: redactedConfig };
  }

  private async testDataSourceConnection(dataSource: BIDataSource): Promise<void> {
    try {
      await this.testConnection(dataSource.type, this.decryptConnectionConfig(dataSource.connectionConfig ?? {}));
      dataSource.status = DataSourceStatus.ACTIVE;
      dataSource.monitoring = { ...dataSource.monitoring, enabled: dataSource.monitoring?.enabled ?? true, lastHealthCheckAt: new Date(), lastHealthStatus: 'healthy' };
      dataSource.metadata = { ...dataSource.metadata, lastConnectionError: undefined };
    } catch (error) {
      dataSource.status = DataSourceStatus.ERROR;
      dataSource.monitoring = { ...dataSource.monitoring, enabled: dataSource.monitoring?.enabled ?? true, lastHealthCheckAt: new Date(), lastHealthStatus: 'unhealthy' };
      dataSource.metadata = { ...dataSource.metadata, lastConnectionError: error instanceof Error ? error.message : String(error) };
      await this.dataSourceRepository.save(dataSource);
      throw error;
    }
    await this.dataSourceRepository.save(dataSource);
  }

  // ==================== SCHEDULED TASKS ====================

  @Cron(CronExpression.EVERY_MINUTE)
  async checkScheduledReports(): Promise<void> {
    const now = new Date();
    // JSONB operators are PostgreSQL-only and comparing a jsonb column to an
    // object with `find()` compares the whole document. Load the (small) set of
    // scheduled reports and evaluate the schedule in JS so this works on every
    // supported driver.
    const candidates = await this.reportRepository
      .createQueryBuilder('report')
      .where('report.organizationId IS NOT NULL')
      .andWhere('report.schedule IS NOT NULL')
      .orderBy('report.updatedAt', 'DESC')
      .take(500)
      .getMany();

    const reports = candidates.filter((report) => {
      if (!report.schedule?.enabled) return false;
      if (!report.schedule.nextRunAt) return false;
      const nextRunAt = new Date(report.schedule.nextRunAt);
      return !Number.isNaN(nextRunAt.getTime()) && nextRunAt <= now;
    });

    for (const report of reports) {
      try {
        const startsAt = report.schedule?.startDate ? new Date(report.schedule.startDate) : undefined;
        const endsAt = report.schedule?.endDate ? new Date(report.schedule.endDate) : undefined;
        if (startsAt && startsAt > now) continue;
        if (endsAt && endsAt < now) {
          report.schedule = { ...report.schedule, enabled: false, nextRunAt: undefined };
          await this.reportRepository.save(report);
          continue;
        }
        if (!report.ownerId) {
          this.logger.warn(`Skipping scheduled report ${report.id}: no owner is configured`);
          report.schedule = { ...report.schedule, nextRunAt: this.calculateNextReportRun(report.schedule) };
          await this.reportRepository.save(report);
          continue;
        }
        await this.executeReport(report.organizationId, report.ownerId, report.id, {
          async: true,
          useCache: false,
        });

        // Update next run time
        report.schedule = {
          ...report.schedule,
          nextRunAt: this.calculateNextReportRun(report.schedule),
        };
        await this.reportRepository.save(report);
      } catch (error) {
        this.logger.error(`Failed to execute scheduled report ${report.id}`, error);
      }
    }
  }

  private calculateNextReportRun(schedule: any): Date {
    const now = new Date();
    const startDate = schedule.startDate ? new Date(schedule.startDate) : undefined;
    const baseDate = startDate && startDate > now ? startDate : now;
    switch (schedule.frequency) {
      case 'daily': return new Date(baseDate.getTime() + 24 * 60 * 60 * 1000);
      case 'weekly': return new Date(baseDate.getTime() + 7 * 24 * 60 * 60 * 1000);
      case 'monthly': return new Date(baseDate.getTime() + 30 * 24 * 60 * 60 * 1000);
      case 'quarterly': return new Date(baseDate.getTime() + 90 * 24 * 60 * 60 * 1000);
      case 'yearly': return new Date(baseDate.getTime() + 365 * 24 * 60 * 60 * 1000);
      case 'custom': {
        if (!schedule.cron_expression) throw new BadRequestException('Custom report schedules require a cron expression');
        try {
          return new CronTime(schedule.cron_expression, schedule.timezone || 'UTC')
            .getNextDateFrom(baseDate, schedule.timezone || 'UTC')
            .toJSDate();
        } catch (error) {
          throw new BadRequestException(`Invalid report cron expression: ${error instanceof Error ? error.message : String(error)}`);
        }
      }
      default: throw new BadRequestException(`Unsupported report schedule frequency: ${schedule.frequency}`);
    }
  }

  @Cron(CronExpression.EVERY_5_MINUTES)
  async checkAlerts(): Promise<void> {
    const alerts = await this.alertRepository.find({
      where: { status: AlertStatus.ACTIVE },
      relations: ['widget', 'dataset'],
    });

    for (const alert of alerts) {
      try {
        let result: { data: any[] } | undefined;
        if (alert.widgetId) {
          result = await this.executeWidget(alert.organizationId, alert.widgetId, { useCache: false });
        } else if (alert.datasetId) {
          const dataset = await this.datasetRepository.findOne({
            where: { id: alert.datasetId, organizationId: alert.organizationId },
          });
          if (dataset?.sourceConnectionId) {
            const dataSource = await this.dataSourceRepository.findOne({
              where: { id: dataset.sourceConnectionId, organizationId: alert.organizationId },
            });
            if (dataSource) result = await this.executeQueryOnDataSource(dataSource, this.getDatasetQuery(dataset, dataSource.type));
          }
        }

        alert.lastEvaluatedAt = new Date();
        if (result && this.evaluateAlertConditions(alert.condition, result.data || [])) {
          alert.lastTriggeredAt = new Date();
          alert.triggerCount += 1;
          await this.alertRepository.save(alert);

          if (alert.notifications) {
            for (const notification of alert.notifications) {
              await this.sendAlertNotification(notification, alert, alert.condition, 0);
            }
          }

          this.eventEmitter.emit('bi.alert.triggered', { alert, result });
        } else {
          await this.alertRepository.save(alert);
        }
      } catch (error) {
        this.logger.error(`Failed to check alert ${alert.id}`, error);
      }
    }
  }

  @Cron(CronExpression.EVERY_MINUTE)
  async refreshDatasets(): Promise<void> {
    // Filter the JSONB refresh policy in JS: equality on a jsonb column would
    // only match a document that contains nothing but `{ "enabled": true }`,
    // silently skipping every dataset that also has a frequency/schedule.
    const dueDatasets = await this.datasetRepository.find({
      where: {
        nextRefreshAt: Between(new Date('2000-01-01'), new Date()),
      },
      take: 500,
    });
    const datasets = dueDatasets.filter((dataset) => dataset.refreshPolicy?.enabled === true);

    for (const dataset of datasets) {
      try {
        await this.performDatasetRefresh(dataset);
        dataset.lastRefreshedAt = new Date();
        dataset.nextRefreshAt = this.calculateNextRefresh(dataset.refreshPolicy);
        await this.datasetRepository.save(dataset);
      } catch (error) {
        this.logger.error(`Failed to refresh dataset ${dataset.id}`, error);
        dataset.nextRefreshAt = this.calculateNextRefresh(dataset.refreshPolicy);
        dataset.metadata = {
          ...dataset.metadata,
          lastRefreshError: error instanceof Error ? error.message : String(error),
        };
        await this.datasetRepository.save(dataset);
      }
    }
  }

  @Cron(CronExpression.EVERY_DAY_AT_3AM)
  async cleanupOldExecutions(): Promise<void> {
    const thirtyDaysAgo = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);
    await this.reportExecutionRepository
      .createQueryBuilder()
      .delete()
      .where('createdAt < :thirtyDaysAgo', { thirtyDaysAgo })
      .andWhere('status IN (:...statuses)', { statuses: [ExecutionStatus.COMPLETED, ExecutionStatus.FAILED] })
      .execute();
  }
}
