import {
  IsString,
  IsOptional,
  IsEnum,
  IsNumber,
  IsBoolean,
  IsArray,
  ValidateNested,
  IsUUID,
  Min,
  Max,
  IsObject,
  IsUrl,
  IsDateString,
} from 'class-validator';
import { Type } from 'class-transformer';
import {
  DashboardType,
  WidgetType,
  DataSourceType,
  RefreshInterval,
  AlertSeverity,
  AlertStatus,
} from '../entities/advanced-analytics-dashboard.entity';

export class CreateDashboardDto {
  @IsString()
  name: string;

  @IsOptional()
  @IsString()
  description?: string;

  @IsOptional()
  @IsEnum(DashboardType)
  type?: DashboardType;

  @IsOptional()
  @IsObject()
  layout?: Record<string, any>;

  @IsOptional()
  @IsObject()
  theme?: Record<string, any>;

  @IsOptional()
  @IsObject()
  filters?: Record<string, any>;

  @IsOptional()
  @IsObject()
  variables?: Record<string, any>;

  @IsOptional()
  @IsObject()
  metadata?: Record<string, any>;

  @IsOptional()
  @IsBoolean()
  isPublic?: boolean;

  @IsOptional()
  @IsUUID()
  templateId?: string;
}

export class UpdateDashboardDto {
  @IsOptional()
  @IsString()
  name?: string;

  @IsOptional()
  @IsString()
  description?: string;

  @IsOptional()
  @IsEnum(DashboardType)
  type?: DashboardType;

  @IsOptional()
  @IsObject()
  layout?: Record<string, any>;

  @IsOptional()
  @IsObject()
  theme?: Record<string, any>;

  @IsOptional()
  @IsObject()
  filters?: Record<string, any>;

  @IsOptional()
  @IsObject()
  variables?: Record<string, any>;

  @IsOptional()
  @IsObject()
  metadata?: Record<string, any>;

  @IsOptional()
  @IsBoolean()
  isPublic?: boolean;

  @IsOptional()
  @IsBoolean()
  isFavorite?: boolean;
}

export class DashboardQueryDto {
  @IsOptional()
  @IsString()
  search?: string;

  @IsOptional()
  @IsEnum(DashboardType)
  type?: DashboardType;

  @IsOptional()
  @IsBoolean()
  isPublic?: boolean;

  @IsOptional()
  @IsBoolean()
  isFavorite?: boolean;

  @IsOptional()
  @IsString()
  createdById?: string;

  @IsOptional()
  @IsNumber()
  @Min(1)
  page?: number = 1;

  @IsOptional()
  @IsNumber()
  @Min(1)
  @Max(100)
  limit?: number = 20;

  @IsOptional()
  @IsString()
  sortBy?: 'createdAt' | 'updatedAt' | 'name' | 'viewCount' | 'type';

  @IsOptional()
  @IsString()
  sortOrder?: 'ASC' | 'DESC';
}

export class DashboardResponseDto {
  id: string;
  name: string;
  description: string;
  type: DashboardType;
  layout: Record<string, any>;
  theme: Record<string, any>;
  filters: Record<string, any>;
  variables: Record<string, any>;
  metadata: Record<string, any>;
  isPublic: boolean;
  isFavorite: boolean;
  viewCount: number;
  shareCount: number;
  organizationId: string;
  createdById: string;
  templateId: string;
  createdAt: Date;
  updatedAt: Date;
  organization?: any;
  widgets?: DashboardWidgetResponseDto[];
  shares?: DashboardShareResponseDto[];
  snapshots?: DashboardSnapshotResponseDto[];
}

export class CreateWidgetDto {
  @IsString()
  title: string;

  @IsOptional()
  @IsString()
  description?: string;

  @IsEnum(WidgetType)
  type: WidgetType;

  @IsOptional()
  @IsObject()
  visualizationConfig?: Record<string, any>;

  @IsOptional()
  @IsObject()
  queryConfig?: Record<string, any>;

  @IsOptional()
  @IsUUID()
  dataSourceId?: string;

  @IsOptional()
  @IsObject()
  transformConfig?: Record<string, any>;

  @IsOptional()
  @IsObject()
  displayConfig?: Record<string, any>;

  @IsOptional()
  @IsObject()
  drillDownConfig?: Record<string, any>;

  @IsOptional()
  @IsObject()
  alertConfig?: Record<string, any>;

  @IsOptional()
  @IsObject()
  cacheConfig?: Record<string, any>;

  @IsOptional()
  @IsObject()
  metadata?: Record<string, any>;

  @IsOptional()
  @IsObject()
  position?: Record<string, any>;

  @IsOptional()
  @IsNumber()
  @Min(0)
  zIndex?: number;

  @IsOptional()
  @IsBoolean()
  enabled?: boolean;

  @IsOptional()
  @IsBoolean()
  isFullWidth?: boolean;

  @IsOptional()
  @IsNumber()
  @Min(100)
  refreshIntervalMs?: number;
}

export class UpdateWidgetDto {
  @IsOptional()
  @IsString()
  title?: string;

  @IsOptional()
  @IsString()
  description?: string;

  @IsOptional()
  @IsEnum(WidgetType)
  type?: WidgetType;

  @IsOptional()
  @IsObject()
  visualizationConfig?: Record<string, any>;

  @IsOptional()
  @IsObject()
  queryConfig?: Record<string, any>;

  @IsOptional()
  @IsUUID()
  dataSourceId?: string;

  @IsOptional()
  @IsObject()
  transformConfig?: Record<string, any>;

  @IsOptional()
  @IsObject()
  displayConfig?: Record<string, any>;

  @IsOptional()
  @IsObject()
  drillDownConfig?: Record<string, any>;

  @IsOptional()
  @IsObject()
  alertConfig?: Record<string, any>;

  @IsOptional()
  @IsObject()
  cacheConfig?: Record<string, any>;

  @IsOptional()
  @IsObject()
  metadata?: Record<string, any>;

  @IsOptional()
  @IsObject()
  position?: Record<string, any>;

  @IsOptional()
  @IsNumber()
  @Min(0)
  zIndex?: number;

  @IsOptional()
  @IsBoolean()
  enabled?: boolean;

  @IsOptional()
  @IsBoolean()
  isFullWidth?: boolean;

  @IsOptional()
  @IsNumber()
  @Min(100)
  refreshIntervalMs?: number;
}

export class DashboardWidgetResponseDto {
  id: string;
  dashboardId: string;
  title: string;
  description: string;
  type: WidgetType;
  visualizationConfig: Record<string, any>;
  queryConfig: Record<string, any>;
  dataSourceId: string;
  transformConfig: Record<string, any>;
  displayConfig: Record<string, any>;
  drillDownConfig: Record<string, any>;
  alertConfig: Record<string, any>;
  cacheConfig: Record<string, any>;
  metadata: Record<string, any>;
  position: Record<string, any>;
  zIndex: number;
  enabled: boolean;
  isFullWidth: boolean;
  refreshIntervalMs: number;
  lastRefreshedAt: Date;
  lastData: Record<string, any>;
  lastError: Record<string, any>;
  createdAt: Date;
  updatedAt: Date;
  dataSource?: DataSourceResponseDto;
  dataSnapshots?: WidgetDataSnapshotResponseDto[];
}

export class CreateDataSourceDto {
  @IsString()
  name: string;

  @IsOptional()
  @IsString()
  description?: string;

  @IsEnum(DataSourceType)
  type: DataSourceType;

  @IsOptional()
  @IsObject()
  connectionConfig?: Record<string, any>;

  @IsOptional()
  @IsObject()
  credentials?: Record<string, any>;

  @IsOptional()
  @IsObject()
  sslConfig?: Record<string, any>;

  @IsOptional()
  @IsObject()
  metadata?: Record<string, any>;

  @IsOptional()
  @IsNumber()
  @Min(1000)
  queryTimeoutMs?: number;

  @IsOptional()
  @IsNumber()
  @Min(1)
  @Max(1000)
  maxConnections?: number;

  @IsOptional()
  @IsBoolean()
  readOnly?: boolean;
}

export class UpdateDataSourceDto {
  @IsOptional()
  @IsString()
  name?: string;

  @IsOptional()
  @IsString()
  description?: string;

  @IsOptional()
  @IsObject()
  connectionConfig?: Record<string, any>;

  @IsOptional()
  @IsObject()
  credentials?: Record<string, any>;

  @IsOptional()
  @IsObject()
  sslConfig?: Record<string, any>;

  @IsOptional()
  @IsObject()
  metadata?: Record<string, any>;

  @IsOptional()
  @IsNumber()
  @Min(1000)
  queryTimeoutMs?: number;

  @IsOptional()
  @IsNumber()
  @Min(1)
  @Max(1000)
  maxConnections?: number;

  @IsOptional()
  @IsBoolean()
  readOnly?: boolean;
}

export class DataSourceResponseDto {
  id: string;
  name: string;
  description: string;
  type: DataSourceType;
  connectionConfig: Record<string, any>;
  credentials: Record<string, any>;
  sslConfig: Record<string, any>;
  status: string;
  schema: Record<string, any>;
  metadata: Record<string, any>;
  queryTimeoutMs: number;
  maxConnections: number;
  readOnly: boolean;
  lastTestedAt: Date;
  lastTestResult: Record<string, any>;
  organizationId: string;
  createdById: string;
  createdAt: Date;
  updatedAt: Date;
  widgets?: DashboardWidgetResponseDto[];
}

export class TestDataSourceDto {
  @IsObject()
  connectionConfig: Record<string, any>;

  @IsOptional()
  @IsObject()
  credentials?: Record<string, any>;

  @IsOptional()
  @IsObject()
  sslConfig?: Record<string, any>;
}

export class DataSourceQueryDto {
  @IsString()
  name: string;

  @IsOptional()
  @IsString()
  description?: string;

  @IsString()
  query: string;

  @IsOptional()
  @IsObject()
  parameters?: Record<string, any>;

  @IsOptional()
  @IsObject()
  resultSchema?: Record<string, any>;

  @IsOptional()
  @IsObject()
  metadata?: Record<string, any>;
}

export class ExecuteQueryDto {
  @IsString()
  query: string;

  @IsOptional()
  @IsObject()
  parameters?: Record<string, any>;

  @IsOptional()
  @IsNumber()
  @Min(1000)
  timeoutMs?: number;

  @IsOptional()
  @IsNumber()
  @Min(1)
  limit?: number;
}

export class QueryResultDto {
  columns: string[];
  rows: any[][];
  rowCount: number;
  executionTimeMs: number;
  schema: Record<string, any>;
}

export class DashboardShareResponseDto {
  id: string;
  dashboardId: string;
  sharedWithUserId: string;
  sharedWithOrganizationId: string;
  sharedWithGroupId: string;
  permission: string;
  expiresAt: Date;
  sharedById: string;
  metadata: Record<string, any>;
  createdAt: Date;
  updatedAt: Date;
}

export class ShareDashboardDto {
  @IsOptional()
  @IsUUID()
  sharedWithUserId?: string;

  @IsOptional()
  @IsUUID()
  sharedWithOrganizationId?: string;

  @IsOptional()
  @IsUUID()
  sharedWithGroupId?: string;

  @IsEnum(['view', 'edit', 'admin'])
  permission: string;

  @IsOptional()
  @IsDateString()
  expiresAt?: Date;
}

export class DashboardSnapshotResponseDto {
  id: string;
  dashboardId: string;
  name: string;
  description: string;
  layout: Record<string, any>;
  widgetData: Record<string, any>;
  filters: Record<string, any>;
  variables: Record<string, any>;
  createdById: string;
  metadata: Record<string, any>;
  createdAt: Date;
}

export class CreateSnapshotDto {
  @IsString()
  name: string;

  @IsOptional()
  @IsString()
  description?: string;

  @IsOptional()
  @IsObject()
  metadata?: Record<string, any>;
}

export class WidgetDataSnapshotResponseDto {
  id: string;
  widgetId: string;
  data: Record<string, any>;
  metadata: Record<string, any>;
  createdAt: Date;
}

export class CreateAlertDto {
  @IsOptional()
  @IsUUID()
  widgetId?: string;

  @IsOptional()
  @IsUUID()
  dashboardId?: string;

  @IsString()
  name: string;

  @IsOptional()
  @IsString()
  description?: string;

  @IsObject()
  condition: Record<string, any>;

  @IsOptional()
  @IsEnum(AlertSeverity)
  severity?: AlertSeverity;

  @IsOptional()
  @IsObject()
  threshold?: Record<string, any>;

  @IsOptional()
  @IsObject()
  metadata?: Record<string, any>;
}

export class UpdateAlertDto {
  @IsOptional()
  @IsString()
  name?: string;

  @IsOptional()
  @IsString()
  description?: string;

  @IsOptional()
  @IsObject()
  condition?: Record<string, any>;

  @IsOptional()
  @IsEnum(AlertSeverity)
  severity?: AlertSeverity;

  @IsOptional()
  @IsObject()
  threshold?: Record<string, any>;

  @IsOptional()
  @IsObject()
  metadata?: Record<string, any>;

  @IsOptional()
  @IsEnum(AlertStatus)
  status?: AlertStatus;
}

export class AlertResponseDto {
  id: string;
  widgetId: string;
  dashboardId: string;
  organizationId: string;
  name: string;
  description: string;
  condition: Record<string, any>;
  severity: AlertSeverity;
  status: AlertStatus;
  currentValue: Record<string, any>;
  threshold: Record<string, any>;
  metadata: Record<string, any>;
  triggeredAt: Date;
  acknowledgedAt: Date;
  acknowledgedById: string;
  resolvedAt: Date;
  resolvedById: string;
  notificationCount: number;
  lastNotifiedAt: Date;
  createdAt: Date;
  updatedAt: Date;
  widget?: DashboardWidgetResponseDto;
}

export class CreateReportScheduleDto {
  @IsOptional()
  @IsUUID()
  dashboardId?: string;

  @IsString()
  name: string;

  @IsOptional()
  @IsString()
  description?: string;

  @IsOptional()
  @IsObject()
  filters?: Record<string, any>;

  @IsOptional()
  @IsObject()
  variables?: Record<string, any>;

  @IsEnum(['pdf', 'png', 'csv', 'json', 'html'])
  format: string;

  @IsObject()
  deliveryConfig: Record<string, any>;

  @IsEnum(['once', 'daily', 'weekly', 'monthly', 'quarterly', 'cron'])
  frequency: string;

  @IsOptional()
  @IsString()
  cronExpression?: string;

  @IsOptional()
  @IsObject()
  metadata?: Record<string, any>;
}

export class UpdateReportScheduleDto {
  @IsOptional()
  @IsString()
  name?: string;

  @IsOptional()
  @IsString()
  description?: string;

  @IsOptional()
  @IsObject()
  filters?: Record<string, any>;

  @IsOptional()
  @IsObject()
  variables?: Record<string, any>;

  @IsOptional()
  @IsEnum(['pdf', 'png', 'csv', 'json', 'html'])
  format?: string;

  @IsOptional()
  @IsObject()
  deliveryConfig?: Record<string, any>;

  @IsOptional()
  @IsEnum(['once', 'daily', 'weekly', 'monthly', 'quarterly', 'cron'])
  frequency?: string;

  @IsOptional()
  @IsString()
  cronExpression?: string;

  @IsOptional()
  @IsObject()
  metadata?: Record<string, any>;

  @IsOptional()
  @IsEnum(['active', 'paused', 'completed', 'failed'])
  status?: string;
}

export class ReportScheduleResponseDto {
  id: string;
  dashboardId: string;
  organizationId: string;
  name: string;
  description: string;
  filters: Record<string, any>;
  variables: Record<string, any>;
  format: string;
  deliveryConfig: Record<string, any>;
  frequency: string;
  cronExpression: string;
  nextRunAt: Date;
  lastRunAt: Date;
  status: string;
  metadata: Record<string, any>;
  createdById: string;
  createdAt: Date;
  updatedAt: Date;
}

export class CreateExportDto {
  @IsOptional()
  @IsUUID()
  dashboardId?: string;

  @IsOptional()
  @IsObject()
  filters?: Record<string, any>;

  @IsOptional()
  @IsObject()
  variables?: Record<string, any>;

  @IsEnum(['pdf', 'png', 'csv', 'json', 'html', 'xlsx'])
  format: string;

  @IsOptional()
  @IsObject()
  metadata?: Record<string, any>;
}

export class ExportResponseDto {
  id: string;
  dashboardId: string;
  organizationId: string;
  userId: string;
  filters: Record<string, any>;
  variables: Record<string, any>;
  format: string;
  status: string;
  downloadUrl: string;
  expiresAt: Date;
  error: Record<string, any>;
  metadata: Record<string, any>;
  createdAt: Date;
  updatedAt: Date;
}

export class CreateAnnotationDto {
  @IsOptional()
  @IsUUID()
  dashboardId?: string;

  @IsOptional()
  @IsUUID()
  widgetId?: string;

  @IsString()
  title: string;

  @IsOptional()
  @IsString()
  description?: string;

  @IsOptional()
  @IsObject()
  timeRange?: Record<string, any>;

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  tags?: string[];

  @IsOptional()
  @IsObject()
  metadata?: Record<string, any>;
}

export class AnnotationResponseDto {
  id: string;
  dashboardId: string;
  widgetId: string;
  organizationId: string;
  title: string;
  description: string;
  timeRange: Record<string, any>;
  tags: string[];
  metadata: Record<string, any>;
  createdById: string;
  createdAt: Date;
  updatedAt: Date;
}

export class DashboardDataDto {
  widgets: Array<{
    widgetId: string;
    data: any;
    error: any;
    lastRefreshedAt: Date;
  }>;
  filters: Record<string, any>;
  variables: Record<string, any>;
  timestamp: Date;
}

export class RealTimeUpdateDto {
  widgetId: string;
  data: any;
  timestamp: Date;
}