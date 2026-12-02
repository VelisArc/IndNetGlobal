import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsString,
  IsOptional,
  IsEnum,
  IsObject,
  IsArray,
  ValidateNested,
  IsNumber,
  IsBoolean,
  Min,
  Max,
  IsUUID,
} from 'class-validator';
import { Type } from 'class-transformer';

import {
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

export class DataSourceConfigDto {
  @ApiProperty()
  @IsString()
  host: string;

  @ApiProperty()
  @IsNumber()
  @Min(1)
  @Max(65535)
  port: number;

  @ApiProperty()
  @IsString()
  database: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  schema?: string;

  @ApiProperty()
  @IsString()
  username: string;

  @ApiProperty()
  @IsString()
  password: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  ssl?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  sslMode?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  @Min(1000)
  connectionTimeout?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  @Min(1000)
  queryTimeout?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  @Min(1)
  @Max(100)
  poolSize?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  readOnly?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  customParams?: Record<string, string>;
}

export class CredentialsConfigDto {
  @ApiProperty({ enum: ['username_password', 'service_account', 'oauth', 'api_key', 'certificate', 'iam_role', 'managed_identity'] })
  @IsString()
  type: 'username_password' | 'service_account' | 'oauth' | 'api_key' | 'certificate' | 'iam_role' | 'managed_identity';

  @ApiProperty()
  @IsBoolean()
  encrypted: boolean;

  @ApiProperty()
  @IsObject()
  fields: Record<string, string>;

  @ApiPropertyOptional()
  @IsOptional()
  @ValidateNested()
  @Type(() => RotationConfigDto)
  rotation?: RotationConfigDto;
}

export class RotationConfigDto {
  @ApiProperty()
  @IsBoolean()
  enabled: boolean;

  @ApiProperty()
  @IsNumber()
  @Min(1)
  @Max(365)
  intervalDays: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  lastRotatedAt?: string | null;
}

export class CapabilitiesConfigDto {
  @ApiProperty()
  @IsBoolean()
  supportsSQL: boolean;

  @ApiProperty()
  @IsBoolean()
  supportsDDL: boolean;

  @ApiProperty()
  @IsBoolean()
  supportsTransactions: boolean;

  @ApiProperty()
  @IsBoolean()
  supportsStreaming: boolean;

  @ApiProperty()
  @IsBoolean()
  supportsCDC: boolean;

  @ApiProperty()
  @IsBoolean()
  supportsPartitioning: boolean;

  @ApiProperty()
  @IsBoolean()
  supportsClustering: boolean;

  @ApiProperty()
  @IsBoolean()
  supportsMaterializedViews: boolean;

  @ApiProperty()
  @IsBoolean()
  supportsUDF: boolean;

  @ApiProperty()
  @IsNumber()
  @Min(1)
  maxConnections: number;

  @ApiProperty()
  @IsNumber()
  @Min(1000)
  maxQueryTimeMs: number;

  @ApiProperty()
  @IsNumber()
  @Min(1)
  maxResultSize: number;
}

export class PerformanceConfigDto {
  @ApiProperty()
  @IsBoolean()
  cacheEnabled: boolean;

  @ApiProperty()
  @IsNumber()
  @Min(60)
  cacheTTLSeconds: number;

  @ApiProperty()
  @IsBoolean()
  queryOptimization: boolean;

  @ApiProperty()
  @IsBoolean()
  partitionPruning: boolean;

  @ApiProperty()
  @IsBoolean()
  predicatePushdown: boolean;

  @ApiProperty()
  @IsBoolean()
  columnPruning: boolean;

  @ApiProperty()
  @IsBoolean()
  joinOptimization: boolean;

  @ApiProperty()
  @IsBoolean()
  statisticsEnabled: boolean;
}

export class MonitoringConfigDto {
  @ApiProperty()
  @IsString()
  healthCheckQuery: string;

  @ApiProperty()
  @IsNumber()
  @Min(1000)
  healthCheckIntervalMs: number;

  @ApiProperty()
  @IsNumber()
  @Min(1000)
  slowQueryThresholdMs: number;

  @ApiProperty()
  @IsBoolean()
  alertOnSlowQueries: boolean;

  @ApiProperty()
  @IsBoolean()
  alertOnErrors: boolean;

  @ApiProperty()
  @IsBoolean()
  metricsCollection: boolean;
}

export class CreateDataSourceDto {
  @ApiProperty()
  @IsString()
  @Min(1)
  @Max(255)
  name: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  description?: string;

  @ApiProperty({ enum: DataSourceType })
  @IsEnum(DataSourceType)
  type: string;

  @ApiProperty()
  @ValidateNested()
  @Type(() => DataSourceConfigDto)
  config: DataSourceConfigDto;

  @ApiProperty()
  @ValidateNested()
  @Type(() => CredentialsConfigDto)
  credentials: CredentialsConfigDto;

  @ApiPropertyOptional()
  @IsOptional()
  @ValidateNested()
  @Type(() => CapabilitiesConfigDto)
  capabilities?: CapabilitiesConfigDto;

  @ApiPropertyOptional()
  @IsOptional()
  @ValidateNested()
  @Type(() => PerformanceConfigDto)
  performance?: PerformanceConfigDto;

  @ApiPropertyOptional()
  @IsOptional()
  @ValidateNested()
  @Type(() => MonitoringConfigDto)
  monitoring?: MonitoringConfigDto;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  metadata?: Record<string, any>;
}

export class FieldSchemaDto {
  @ApiProperty()
  @IsString()
  name: string;

  @ApiProperty()
  @IsString()
  label: string;

  @ApiProperty({ enum: ['string', 'number', 'boolean', 'date', 'datetime', 'time', 'timestamp', 'json', 'array', 'object', 'geography', 'geometry'] })
  @IsString()
  type: 'string' | 'number' | 'boolean' | 'date' | 'datetime' | 'time' | 'timestamp' | 'json' | 'array' | 'object' | 'geography' | 'geometry';

  @ApiProperty()
  @IsBoolean()
  nullable: boolean;

  @ApiProperty()
  @IsBoolean()
  primaryKey: boolean;

  @ApiProperty()
  @IsBoolean()
  unique: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  defaultValue?: any;

  @ApiProperty()
  @IsString()
  description: string;

  @ApiProperty()
  @IsArray()
  @IsString({ each: true })
  tags: string[];

  @ApiProperty({ enum: ['dimension', 'measure', 'identifier', 'temporal', 'geographic', 'currency', 'percentage', 'ratio', 'unknown'] })
  @IsString()
  semanticType: 'dimension' | 'measure' | 'identifier' | 'temporal' | 'geographic' | 'currency' | 'percentage' | 'ratio' | 'unknown';

  @ApiProperty({ enum: ['sum', 'avg', 'min', 'max', 'count', 'count_distinct', 'median', 'stddev', 'variance', 'first', 'last', 'none'] })
  @IsString()
  aggregation: 'sum' | 'avg' | 'min' | 'max' | 'count' | 'count_distinct' | 'median' | 'stddev' | 'variance' | 'first' | 'last' | 'none';

  @ApiProperty()
  @IsString()
  format: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  validation?: Record<string, any>;

  @ApiPropertyOptional()
  @IsOptional()
  @ValidateNested()
  @Type(() => UIHintsDto)
  uiHints?: UIHintsDto;
}

export class UIHintsDto {
  @ApiProperty()
  @IsBoolean()
  visible: boolean;

  @ApiProperty()
  @IsBoolean()
  sortable: boolean;

  @ApiProperty()
  @IsBoolean()
  filterable: boolean;

  @ApiProperty()
  @IsBoolean()
  groupable: boolean;

  @ApiProperty()
  @IsBoolean()
  drillable: boolean;

  @ApiProperty({ enum: ['text', 'number', 'currency', 'percentage', 'date', 'datetime', 'duration', 'link', 'image', 'icon', 'badge', 'progress', 'sparkline'] })
  @IsString()
  displayType: 'text' | 'number' | 'currency' | 'percentage' | 'date' | 'datetime' | 'duration' | 'link' | 'image' | 'icon' | 'badge' | 'progress' | 'sparkline';

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  colorPalette?: string | null;

  @ApiPropertyOptional()
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => ConditionalFormattingDto)
  conditionalFormatting?: ConditionalFormattingDto[];
}

export class ConditionalFormattingDto {
  @ApiProperty()
  @IsString()
  condition: string;

  @ApiProperty()
  @IsObject()
  format: Record<string, any>;
}

export class ForeignKeyDto {
  @ApiProperty()
  @IsArray()
  @IsString({ each: true })
  fields: string[];

  @ApiProperty()
  @IsString()
  referencedDataset: string;

  @ApiProperty()
  @IsArray()
  @IsString({ each: true })
  referencedFields: string[];
}

export class IndexDto {
  @ApiProperty()
  @IsString()
  name: string;

  @ApiProperty()
  @IsArray()
  @IsString({ each: true })
  fields: string[];

  @ApiProperty({ enum: ['btree', 'hash', 'gin', 'gist', 'brin'] })
  @IsString()
  type: 'btree' | 'hash' | 'gin' | 'gist' | 'brin';
}

export class PartitioningConfigDto {
  @ApiProperty()
  @IsBoolean()
  enabled: boolean;

  @ApiProperty({ enum: ['range', 'list', 'hash', 'composite'] })
  @IsString()
  type: 'range' | 'list' | 'hash' | 'composite';

  @ApiProperty()
  @IsArray()
  @IsString({ each: true })
  fields: string[];

  @ApiProperty()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => PartitionDto)
  partitions: PartitionDto[];
}

export class PartitionDto {
  @ApiProperty()
  @IsString()
  name: string;

  @ApiProperty()
  @IsString()
  expression: string;
}

export class SchemaConfigDto {
  @ApiProperty()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => FieldSchemaDto)
  fields: FieldSchemaDto[];

  @ApiProperty()
  @IsArray()
  @IsString({ each: true })
  primaryKeys: string[];

  @ApiPropertyOptional()
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => ForeignKeyDto)
  foreignKeys?: ForeignKeyDto[];

  @ApiPropertyOptional()
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => IndexDto)
  indexes?: IndexDto[];

  @ApiPropertyOptional()
  @IsOptional()
  @ValidateNested()
  @Type(() => PartitioningConfigDto)
  partitioning?: PartitioningConfigDto;
}

export class SourceConfigDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  query?: string | null;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  table?: string | null;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  view?: string | null;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  filePath?: string | null;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  apiEndpoint?: string | null;

  @ApiProperty({ enum: ['manual', 'scheduled', 'incremental', 'realtime', 'cdc'] })
  @IsString()
  refreshStrategy: 'manual' | 'scheduled' | 'incremental' | 'realtime' | 'cdc';

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  refreshSchedule?: string | null;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  incrementalField?: string | null;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  watermarkField?: string | null;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  lookbackWindow?: string | null;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  partitionFilter?: Record<string, any> | null;
}

export class TransformationStepDto {
  @ApiProperty()
  @IsUUID()
  id: string;

  @ApiProperty()
  @IsString()
  name: string;

  @ApiProperty({ enum: ['filter', 'select', 'rename', 'cast', 'calculate', 'aggregate', 'join', 'union', 'pivot', 'unpivot', 'window', 'script', 'custom'] })
  @IsString()
  type: 'filter' | 'select' | 'rename' | 'cast' | 'calculate' | 'aggregate' | 'join' | 'union' | 'pivot' | 'unpivot' | 'window' | 'script' | 'custom';

  @ApiProperty()
  @IsObject()
  config: Record<string, any>;

  @ApiProperty()
  @IsBoolean()
  enabled: boolean;

  @ApiProperty()
  @IsNumber()
  @Min(0)
  order: number;
}

export class QualityCheckDto {
  @ApiProperty()
  @IsUUID()
  id: string;

  @ApiProperty()
  @IsString()
  name: string;

  @ApiProperty({ enum: ['completeness', 'uniqueness', 'validity', 'consistency', 'accuracy', 'timeliness', 'custom'] })
  @IsString()
  type: 'completeness' | 'uniqueness' | 'validity' | 'consistency' | 'accuracy' | 'timeliness' | 'custom';

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  field?: string | null;

  @ApiProperty()
  @IsString()
  condition: string;

  @ApiProperty()
  @IsNumber()
  @Min(0)
  @Max(100)
  threshold: number;

  @ApiProperty({ enum: ['info', 'warning', 'error'] })
  @IsString()
  severity: 'info' | 'warning' | 'error';

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  schedule?: string | null;
}

export class QualityConfigDto {
  @ApiProperty()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => QualityCheckDto)
  checks: QualityCheckDto[];

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  lastRunAt?: string | null;

  @ApiPropertyOptional()
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => QualityResultDto)
  lastResults?: QualityResultDto[];

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(100)
  score?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  profile?: Record<string, any> | null;
}

export class QualityResultDto {
  @ApiProperty()
  @IsUUID()
  checkId: string;

  @ApiProperty()
  @IsBoolean()
  passed: boolean;

  @ApiProperty()
  @IsNumber()
  value: number;

  @ApiProperty()
  @IsNumber()
  threshold: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  details?: Record<string, any>;
}

export class LineageConfigDto {
  @ApiProperty()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => UpstreamDto)
  upstream: UpstreamDto[];

  @ApiProperty()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => DownstreamDto)
  downstream: DownstreamDto[];

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  columnLineage?: Record<string, any>;
}

export class UpstreamDto {
  @ApiProperty()
  @IsUUID()
  datasetId: string;

  @ApiProperty({ enum: ['direct', 'indirect'] })
  @IsString()
  type: 'direct' | 'indirect';

  @ApiProperty()
  @IsArray()
  @IsString({ each: true })
  transformations: string[];
}

export class DownstreamDto {
  @ApiProperty()
  @IsUUID()
  datasetId: string;

  @ApiProperty({ enum: ['direct', 'indirect'] })
  @IsString()
  type: 'direct' | 'indirect';

  @ApiProperty()
  @IsArray()
  @IsString({ each: true })
  consumers: string[];
}

export class AccessConfigDto {
  @ApiProperty()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => RoleAccessDto)
  roles: RoleAccessDto[];

  @ApiProperty()
  @IsBoolean()
  public: boolean;

  @ApiProperty()
  @IsBoolean()
  shareable: boolean;

  @ApiProperty()
  @IsBoolean()
  embeddable: boolean;
}

export class RoleAccessDto {
  @ApiProperty()
  @IsString()
  role: string;

  @ApiProperty()
  @IsArray()
  @IsString({ each: true })
  permissions: string[];

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  rowLevelSecurity?: Record<string, any> | null;

  @ApiPropertyOptional()
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  columnLevelSecurity?: string[] | null;
}

export class CachingConfigDto {
  @ApiProperty()
  @IsBoolean()
  enabled: boolean;

  @ApiProperty({ enum: ['full', 'partial', 'query_result', 'materialized_view'] })
  @IsString()
  strategy: 'full' | 'partial' | 'query_result' | 'materialized_view';

  @ApiProperty()
  @IsNumber()
  @Min(60)
  ttlSeconds: number;

  @ApiProperty()
  @IsNumber()
  @Min(1)
  maxSizeMB: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  warmingSchedule?: string | null;

  @ApiPropertyOptional()
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  partitions?: string[];
}

export class VersioningConfigDto {
  @ApiProperty()
  @IsString()
  currentVersion: string;

  @ApiProperty()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => VersionDto)
  versions: VersionDto[];

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  autoVersion?: boolean;
}

export class VersionDto {
  @ApiProperty()
  @IsString()
  version: string;

  @ApiProperty()
  @IsString()
  changelog: string;

  @ApiProperty()
  @IsString()
  createdAt: string;

  @ApiProperty()
  @IsString()
  createdBy: string;

  @ApiProperty()
  @IsObject()
  schemaSnapshot: Record<string, any>;

  @ApiProperty()
  @IsNumber()
  rowCount: number;

  @ApiProperty()
  @IsBoolean()
  isActive: boolean;
}

export class UsageStatsDto {
  @ApiProperty()
  @IsNumber()
  @Min(0)
  viewCount: number;

  @ApiProperty()
  @IsNumber()
  @Min(0)
  queryCount: number;

  @ApiProperty()
  @IsNumber()
  @Min(0)
  uniqueUsers: number;

  @ApiProperty()
  @IsNumber()
  @Min(0)
  avgQueryTimeMs: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  lastQueriedAt?: string | null;

  @ApiPropertyOptional()
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => PopularFieldDto)
  popularFields?: PopularFieldDto[];

  @ApiPropertyOptional()
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => PopularFilterDto)
  popularFilters?: PopularFilterDto[];
}

export class PopularFieldDto {
  @ApiProperty()
  @IsString()
  field: string;

  @ApiProperty()
  @IsNumber()
  @Min(0)
  count: number;
}

export class PopularFilterDto {
  @ApiProperty()
  @IsString()
  field: string;

  @ApiProperty()
  value: any;

  @ApiProperty()
  @IsNumber()
  @Min(0)
  count: number;
}

export class CreateDatasetDto {
  @ApiProperty()
  @IsString()
  @Min(1)
  @Max(255)
  name: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  description?: string;

  @ApiProperty({ enum: DatasetType })
  @IsEnum(DatasetType)
  type: string;

  @ApiProperty()
  @IsUUID()
  dataSourceId: string;

  @ApiProperty()
  @ValidateNested()
  @Type(() => SchemaConfigDto)
  schema: SchemaConfigDto;

  @ApiProperty()
  @ValidateNested()
  @Type(() => SourceConfigDto)
  source: SourceConfigDto;

  @ApiPropertyOptional()
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => TransformationStepDto)
  transformations?: TransformationStepDto[];

  @ApiPropertyOptional()
  @IsOptional()
  @ValidateNested()
  @Type(() => QualityConfigDto)
  quality?: QualityConfigDto;

  @ApiPropertyOptional()
  @IsOptional()
  @ValidateNested()
  @Type(() => LineageConfigDto)
  lineage?: LineageConfigDto;

  @ApiPropertyOptional()
  @IsOptional()
  @ValidateNested()
  @Type(() => AccessConfigDto)
  access?: AccessConfigDto;

  @ApiPropertyOptional()
  @IsOptional()
  @ValidateNested()
  @Type(() => CachingConfigDto)
  caching?: CachingConfigDto;

  @ApiPropertyOptional()
  @IsOptional()
  @ValidateNested()
  @Type(() => VersioningConfigDto)
  versioning?: VersioningConfigDto;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  metadata?: Record<string, any>;
}

export class ChartConfigDto {
  @ApiProperty()
  @ValidateNested()
  @Type(() => AxisConfigDto)
  xAxis: AxisConfigDto;

  @ApiProperty()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => YAxisConfigDto)
  yAxis: YAxisConfigDto[];

  @ApiProperty()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => SeriesConfigDto)
  series: SeriesConfigDto[];

  @ApiPropertyOptional()
  @IsOptional()
  @ValidateNested()
  @Type(() => TooltipConfigDto)
  tooltip?: TooltipConfigDto;

  @ApiPropertyOptional()
  @IsOptional()
  @ValidateNested()
  @Type(() => LegendConfigDto)
  legend?: LegendConfigDto;

  @ApiPropertyOptional()
  @IsOptional()
  @ValidateNested()
  @Type(() => GridConfigDto)
  grid?: GridConfigDto;

  @ApiPropertyOptional()
  @IsOptional()
  @ValidateNested()
  @Type(() => ZoomConfigDto)
  zoom?: ZoomConfigDto;

  @ApiPropertyOptional()
  @IsOptional()
  @ValidateNested()
  @Type(() => BrushConfigDto)
  brush?: BrushConfigDto;

  @ApiPropertyOptional()
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => DataZoomConfigDto)
  dataZoom?: DataZoomConfigDto[];

  @ApiPropertyOptional()
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => VisualMapConfigDto)
  visualMap?: VisualMapConfigDto[];
}

export class AxisConfigDto {
  @ApiProperty()
  @IsString()
  field: string;

  @ApiProperty({ enum: ['category', 'time', 'value', 'log'] })
  @IsString()
  type: 'category' | 'time' | 'value' | 'log';

  @ApiProperty()
  @IsString()
  title: string;

  @ApiProperty()
  @IsString()
  format: string;

  @ApiProperty({ enum: ['asc', 'desc', 'none'] })
  @IsString()
  sort: 'asc' | 'desc' | 'none';

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  limit?: number;

  @ApiProperty()
  @IsBoolean()
  gridLines: boolean;

  @ApiProperty()
  @IsBoolean()
  axisLine: boolean;

  @ApiProperty()
  @ValidateNested()
  @Type(() => LabelsConfigDto)
  labels: LabelsConfigDto;
}

export class YAxisConfigDto extends AxisConfigDto {
  @ApiProperty({ enum: ['value', 'log', 'category'] })
  @IsString()
  type: 'value' | 'log' | 'category';

  @ApiProperty({ enum: ['left', 'right'] })
  @IsString()
  position: 'left' | 'right';

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  min?: number | null;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  max?: number | null;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  scale?: boolean;
}

export class LabelsConfigDto {
  @ApiProperty()
  @IsBoolean()
  show: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  rotate?: number;

  @ApiProperty()
  @IsString()
  format: string;

  @ApiProperty()
  @IsNumber()
  fontSize: number;
}

export class SeriesConfigDto {
  @ApiProperty()
  @IsString()
  field: string;

  @ApiProperty()
  @IsString()
  name: string;

  @ApiProperty()
  @IsString()
  type: string;

  @ApiProperty()
  @IsString()
  aggregation: string;

  @ApiProperty()
  @IsString()
  color: string;

  @ApiProperty({ enum: ['solid', 'dashed', 'dotted'] })
  @IsString()
  lineStyle: 'solid' | 'dashed' | 'dotted';

  @ApiProperty()
  @IsNumber()
  @Min(0.5)
  @Max(10)
  lineWidth: number;

  @ApiProperty()
  @IsBoolean()
  showSymbol: boolean;

  @ApiProperty({ enum: ['circle', 'rect', 'triangle', 'diamond', 'pin', 'arrow', 'none'] })
  @IsString()
  symbol: 'circle' | 'rect' | 'triangle' | 'diamond' | 'pin' | 'arrow' | 'none';

  @ApiProperty()
  @IsNumber()
  @Min(2)
  @Max(20)
  symbolSize: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  stack?: string | null;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  areaStyle?: Record<string, any> | null;

  @ApiProperty()
  @ValidateNested()
  @Type(() => LabelsConfigDto)
  label: LabelsConfigDto;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  emphasis?: Record<string, any>;
}

export class TooltipConfigDto {
  @ApiProperty({ enum: ['item', 'axis', 'none'] })
  @IsString()
  trigger: 'item' | 'axis' | 'none';

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  formatter?: string | null;

  @ApiProperty()
  @IsString()
  backgroundColor: string;

  @ApiProperty()
  @IsString()
  borderColor: string;

  @ApiProperty()
  @IsNumber()
  @Min(0)
  @Max(10)
  borderWidth: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  textStyle?: Record<string, any>;
}

export class LegendConfigDto {
  @ApiProperty()
  @IsBoolean()
  show: boolean;

  @ApiProperty({ enum: ['top', 'bottom', 'left', 'right'] })
  @IsString()
  position: 'top' | 'bottom' | 'left' | 'right';

  @ApiProperty({ enum: ['horizontal', 'vertical'] })
  @IsString()
  orient: 'horizontal' | 'vertical';

  @ApiProperty()
  @IsBoolean()
  selectedMode: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  formatter?: string | null;
}

export class GridConfigDto {
  @ApiProperty()
  top: number | string;

  @ApiProperty()
  right: number | string;

  @ApiProperty()
  bottom: number | string;

  @ApiProperty()
  left: number | string;

  @ApiProperty()
  @IsBoolean()
  containLabel: boolean;
}

export class ZoomConfigDto {
  @ApiProperty()
  @IsBoolean()
  enabled: boolean;

  @ApiProperty({ enum: ['slider', 'inside'] })
  @IsString()
  type: 'slider' | 'inside';

  @ApiProperty()
  @IsArray()
  @IsNumber({}, { each: true })
  xAxisIndex: number[];

  @ApiProperty()
  @IsArray()
  @IsNumber({}, { each: true })
  yAxisIndex: number[];
}

export class BrushConfigDto {
  @ApiProperty()
  @IsBoolean()
  enabled: boolean;

  @ApiProperty({ enum: ['rect', 'polygon'] })
  @IsString()
  type: 'rect' | 'polygon';
}

export class DataZoomConfigDto {
  @ApiProperty({ enum: ['slider', 'inside'] })
  @IsString()
  type: 'slider' | 'inside';

  @ApiProperty()
  @IsArray()
  @IsNumber({}, { each: true })
  xAxisIndex: number[];

  @ApiProperty()
  @IsArray()
  @IsNumber({}, { each: true })
  yAxisIndex: number[];

  @ApiProperty()
  @IsNumber()
  @Min(0)
  @Max(100)
  start: number;

  @ApiProperty()
  @IsNumber()
  @Min(0)
  @Max(100)
  end: number;
}

export class VisualMapConfigDto {
  @ApiProperty({ enum: ['continuous', 'piecewise'] })
  @IsString()
  type: 'continuous' | 'piecewise';

  @ApiProperty()
  @IsNumber()
  dimension: number;

  @ApiProperty()
  @IsNumber()
  min: number;

  @ApiProperty()
  @IsNumber()
  max: number;

  @ApiProperty()
  @IsObject()
  inRange: Record<string, any>;

  @ApiProperty()
  @IsObject()
  outOfRange: Record<string, any>;

  @ApiProperty()
  @IsBoolean()
  calculable: boolean;
}

export class ChartQueryDto {
  @ApiProperty()
  @IsArray()
  @IsString({ each: true })
  dimensions: string[];

  @ApiProperty()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => MeasureConfigDto)
  measures: MeasureConfigDto[];

  @ApiProperty()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => FilterConfigDto)
  filters: FilterConfigDto[];

  @ApiPropertyOptional()
  @IsOptional()
  @ValidateNested()
  @Type(() => TimeRangeConfigDto)
  timeRange?: TimeRangeConfigDto | null;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  @Min(1)
  @Max(10000)
  limit?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  @Min(0)
  offset?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => OrderByConfigDto)
  orderBy?: OrderByConfigDto[];

  @ApiPropertyOptional()
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => HavingConfigDto)
  having?: HavingConfigDto[];
}

export class MeasureConfigDto {
  @ApiProperty()
  @IsString()
  field: string;

  @ApiProperty()
  @IsString()
  aggregation: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  alias?: string | null;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  format?: string | null;
}

export class FilterConfigDto {
  @ApiProperty()
  @IsString()
  field: string;

  @ApiProperty({ enum: ['equals', 'not_equals', 'gt', 'gte', 'lt', 'lte', 'in', 'not_in', 'between', 'contains', 'starts_with', 'ends_with', 'is_null', 'is_not_null', 'regex'] })
  @IsString()
  operator: 'equals' | 'not_equals' | 'gt' | 'gte' | 'lt' | 'lte' | 'in' | 'not_in' | 'between' | 'contains' | 'starts_with' | 'ends_with' | 'is_null' | 'is_not_null' | 'regex';

  @ApiPropertyOptional()
  @IsOptional()
  value?: any;

  @ApiPropertyOptional()
  @IsOptional()
  @IsArray()
  values?: any[];
}

export class TimeRangeConfigDto {
  @ApiProperty()
  @IsString()
  field: string;

  @ApiProperty({ enum: ['last_7_days', 'last_30_days', 'last_90_days', 'last_12_months', 'this_week', 'this_month', 'this_quarter', 'this_year', 'custom'] })
  @IsString()
  range: 'last_7_days' | 'last_30_days' | 'last_90_days' | 'last_12_months' | 'this_week' | 'this_month' | 'this_quarter' | 'this_year' | 'custom';

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  customStart?: string | null;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  customEnd?: string | null;

  @ApiProperty({ enum: ['now', 'data_max'] })
  @IsString()
  relativeTo: 'now' | 'data_max';
}

export class OrderByConfigDto {
  @ApiProperty()
  @IsString()
  field: string;

  @ApiProperty({ enum: ['asc', 'desc'] })
  @IsString()
  direction: 'asc' | 'desc';
}

export class HavingConfigDto {
  @ApiProperty()
  @IsString()
  field: string;

  @ApiProperty()
  @IsString()
  aggregation: string;

  @ApiProperty()
  @IsString()
  operator: string;

  @ApiProperty()
  value: any;
}

export class InteractionsConfigDto {
  @ApiPropertyOptional()
  @IsOptional()
  @ValidateNested()
  @Type(() => DrillDownConfigDto)
  drillDown?: DrillDownConfigDto;

  @ApiPropertyOptional()
  @IsOptional()
  @ValidateNested()
  @Type(() => CrossFilterConfigDto)
  crossFilter?: CrossFilterConfigDto;

  @ApiPropertyOptional({ enum: ['filter', 'drill', 'url', 'custom', 'none'] })
  @IsOptional()
  @IsString()
  clickAction?: 'filter' | 'drill' | 'url' | 'custom' | 'none';

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  clickUrl?: string | null;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  customAction?: string | null;
}

export class DrillDownConfigDto {
  @ApiProperty()
  @IsBoolean()
  enabled: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  targetChartId?: string | null;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  targetDashboardId?: string | null;

  @ApiProperty()
  @IsArray()
  @IsString({ each: true })
  fields: string[];
}

export class CrossFilterConfigDto {
  @ApiProperty()
  @IsBoolean()
  enabled: boolean;

  @ApiProperty()
  @IsArray()
  @IsString({ each: true })
  fields: string[];

  @ApiProperty()
  @IsArray()
  @IsUUID('4', { each: true })
  charts: string[];
}

export class StylingConfigDto {
  @ApiProperty({ enum: ['light', 'dark', 'auto', 'custom'] })
  @IsString()
  theme: 'light' | 'dark' | 'auto' | 'custom';

  @ApiProperty()
  @IsString()
  backgroundColor: string;

  @ApiProperty()
  @IsArray()
  @IsString({ each: true })
  colorPalette: string[];

  @ApiProperty()
  @IsString()
  fontFamily: string;

  @ApiProperty()
  @IsNumber()
  @Min(8)
  @Max(24)
  fontSize: number;

  @ApiProperty()
  @IsNumber()
  @Min(0)
  @Max(20)
  borderRadius: number;

  @ApiProperty()
  @IsBoolean()
  shadow: boolean;

  @ApiProperty()
  @ValidateNested()
  @Type(() => AnimationConfigDto)
  animation: AnimationConfigDto;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  customCSS?: string | null;
}

export class AnimationConfigDto {
  @ApiProperty()
  @IsBoolean()
  enabled: boolean;

  @ApiProperty()
  @IsNumber()
  @Min(0)
  @Max(5000)
  duration: number;

  @ApiProperty()
  @IsString()
  easing: string;
}

export class VersioningConfigDto {
  @ApiProperty()
  @IsString()
  currentVersion: string;

  @ApiProperty()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => VersionDto)
  versions: VersionDto[];
}

export class CreateChartDto {
  @ApiProperty()
  @IsString()
  @Min(1)
  @Max(255)
  name: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  description?: string;

  @ApiProperty({ enum: ChartType })
  @IsEnum(ChartType)
  type: string;

  @ApiProperty()
  @IsUUID()
  datasetId: string;

  @ApiProperty()
  @ValidateNested()
  @Type(() => ChartConfigDto)
  config: ChartConfigDto;

  @ApiProperty()
  @ValidateNested()
  @Type(() => ChartQueryDto)
  query: ChartQueryDto;

  @ApiPropertyOptional()
  @IsOptional()
  @ValidateNested()
  @Type(() => InteractionsConfigDto)
  interactions?: InteractionsConfigDto;

  @ApiPropertyOptional()
  @IsOptional()
  @ValidateNested()
  @Type(() => StylingConfigDto)
  styling?: StylingConfigDto;

  @ApiPropertyOptional()
  @IsOptional()
  @ValidateNested()
  @Type(() => VersioningConfigDto)
  versioning?: VersioningConfigDto;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  metadata?: Record<string, any>;
}

export class DashboardLayoutDto {
  @ApiProperty({ enum: ['grid', 'free', 'responsive', 'tabs'] })
  @IsString()
  type: 'grid' | 'free' | 'responsive' | 'tabs';

  @ApiProperty()
  @IsNumber()
  @Min(1)
  @Max(24)
  columns: number;

  @ApiProperty()
  @IsNumber()
  @Min(10)
  @Max(200)
  rowHeight: number;

  @ApiProperty()
  @IsArray()
  @IsNumber({}, { each: true })
  margin: [number, number];

  @ApiProperty()
  @IsObject()
  breakpoints: Record<string, number>;

  @ApiProperty()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => WidgetLayoutDto)
  widgets: WidgetLayoutDto[];
}

export class WidgetLayoutDto {
  @ApiProperty()
  @IsUUID()
  id: string;

  @ApiProperty()
  @IsNumber()
  @Min(0)
  x: number;

  @ApiProperty()
  @IsNumber()
  @Min(0)
  y: number;

  @ApiProperty()
  @IsNumber()
  @Min(1)
  @Max(24)
  w: number;

  @ApiProperty()
  @IsNumber()
  @Min(1)
  @Max(100)
  h: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  @Min(1)
  minW?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  @Min(1)
  minH?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  maxW?: number | null;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  maxH?: number | null;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  static?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  draggable?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  resizable?: boolean;
}

export class DashboardThemeDto {
  @ApiProperty()
  @IsString()
  name: string;

  @ApiProperty()
  @IsString()
  backgroundColor: string;

  @ApiProperty()
  @IsString()
  textColor: string;

  @ApiProperty()
  @IsString()
  borderColor: string;

  @ApiProperty()
  @IsString()
  primaryColor: string;

  @ApiProperty()
  @IsString()
  secondaryColor: string;

  @ApiProperty()
  @IsString()
  fontFamily: string;

  @ApiProperty()
  @IsNumber()
  @Min(0)
  @Max(20)
  borderRadius: number;

  @ApiProperty()
  @IsBoolean()
  shadow: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  customCSS?: string | null;
}

export class FilterConfigDto {
  @ApiProperty()
  @IsUUID()
  id: string;

  @ApiProperty()
  @IsString()
  name: string;

  @ApiProperty()
  @IsString()
  field: string;

  @ApiProperty({ enum: ['select', 'multiselect', 'date_range', 'date_picker', 'text', 'number', 'boolean', 'slider'] })
  @IsString()
  type: 'select' | 'multiselect' | 'date_range' | 'date_picker' | 'text' | 'number' | 'boolean' | 'slider';

  @ApiPropertyOptional()
  @IsOptional()
  defaultValue?: any;

  @ApiPropertyOptional()
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => OptionDto)
  options?: OptionDto[];

  @ApiProperty()
  @IsBoolean()
  required: boolean;

  @ApiProperty()
  @IsBoolean()
  pinned: boolean;

  @ApiProperty()
  @IsArray()
  @IsUUID('4', { each: true })
  affects: string[];

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  cascading?: Record<string, any> | null;
}

export class OptionDto {
  @ApiProperty()
  value: any;

  @ApiProperty()
  @IsString()
  label: string;
}

export class SharingConfigDto {
  @ApiProperty()
  @IsBoolean()
  public: boolean;

  @ApiProperty()
  @IsBoolean()
  embedEnabled: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  embedToken?: string | null;

  @ApiPropertyOptional()
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  embedDomainWhitelist?: string[];

  @ApiProperty()
  @IsBoolean()
  passwordProtected: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  passwordHash?: string | null;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  expiryDate?: string | null;

  @ApiPropertyOptional()
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => AccessLogDto)
  accessLog?: AccessLogDto[];
}

export class AccessLogDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  userId?: string | null;

  @ApiProperty()
  @IsString()
  ip: string;

  @ApiProperty()
  @IsString()
  userAgent: string;

  @ApiProperty()
  @IsString()
  timestamp: string;

  @ApiProperty()
  @IsString()
  action: string;
}

export class PermissionDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  userId?: string | null;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  roleId?: string | null;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  teamId?: string | null;

  @ApiProperty({ enum: SharingPermission })
  @IsEnum(SharingPermission)
  permission: SharingPermission;

  @ApiProperty()
  @IsString()
  grantedAt: string;

  @ApiProperty()
  @IsUUID()
  grantedBy: string;
}

export class SchedulingConfigDto {
  @ApiProperty()
  @IsBoolean()
  enabled: boolean;

  @ApiProperty({ enum: ScheduleFrequency })
  @IsEnum(ScheduleFrequency)
  frequency: ScheduleFrequency;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  cron?: string | null;

  @ApiProperty()
  @IsString()
  timezone: string;

  @ApiProperty()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => RecipientDto)
  recipients: RecipientDto[];

  @ApiProperty()
  @ValidateNested()
  @Type(() => SchedulingOptionsDto)
  options: SchedulingOptionsDto;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  lastSentAt?: string | null;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  nextSendAt?: string | null;
}

export class RecipientDto {
  @ApiProperty({ enum: ['email', 'slack', 'teams', 'webhook', 'user'] })
  @IsString()
  type: 'email' | 'slack' | 'teams' | 'webhook' | 'user';

  @ApiProperty()
  @IsString()
  address: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  name?: string | null;

  @ApiProperty({ enum: ReportFormat })
  @IsEnum(ReportFormat)
  format: ReportFormat;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  condition?: string | null;

  @ApiPropertyOptional()
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  cc?: string[];

  @ApiPropertyOptional()
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  bcc?: string[];
}

export class SchedulingOptionsDto {
  @ApiProperty()
  @IsBoolean()
  includeFilters: boolean;

  @ApiProperty()
  @IsBoolean()
  includeParameters: boolean;

  @ApiProperty()
  @IsBoolean()
  attachData: boolean;

  @ApiProperty()
  @IsBoolean()
  compressAttachment: boolean;

  @ApiProperty()
  @IsNumber()
  @Min(1)
  @Max(100)
  maxFileSizeMB: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  passwordProtect?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  password?: string | null;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  watermark?: string | null;
}

export class CreateDashboardDto {
  @ApiProperty()
  @IsString()
  @Min(1)
  @Max(255)
  name: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  description?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  tags?: string[];

  @ApiProperty()
  @ValidateNested()
  @Type(() => DashboardLayoutDto)
  layout: DashboardLayoutDto;

  @ApiProperty()
  @ValidateNested()
  @Type(() => DashboardThemeDto)
  theme: DashboardThemeDto;

  @ApiPropertyOptional()
  @IsOptional()
  @ValidateNested()
  @Type(() => FilterConfigDto)
  filters?: FilterConfigDto;

  @ApiPropertyOptional()
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => ParameterDto)
  parameters?: ParameterDto[];

  @ApiPropertyOptional()
  @IsOptional()
  @ValidateNested()
  @Type(() => SharingConfigDto)
  sharing?: SharingConfigDto;

  @ApiPropertyOptional()
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => PermissionDto)
  permissions?: PermissionDto[];

  @ApiPropertyOptional()
  @IsOptional()
  @ValidateNested()
  @Type(() => SchedulingConfigDto)
  scheduling?: SchedulingConfigDto;

  @ApiPropertyOptional()
  @IsOptional()
  @ValidateNested()
  @Type(() => VersioningConfigDto)
  versioning?: VersioningConfigDto;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  metadata?: Record<string, any>;
}

export class ReportContentDto {
  @ApiProperty({ enum: ['dashboard', 'custom', 'template'] })
  @IsString()
  type: 'dashboard' | 'custom' | 'template';

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  template?: string | null;

  @ApiProperty()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => ReportSectionDto)
  sections: ReportSectionDto[];

  @ApiProperty()
  @ValidateNested()
  @Type(() => HeaderConfigDto)
  header: HeaderConfigDto;

  @ApiProperty()
  @ValidateNested()
  @Type(() => FooterConfigDto)
  footer: FooterConfigDto;
}

export class ReportSectionDto {
  @ApiProperty()
  @IsUUID()
  id: string;

  @ApiProperty({ enum: ['chart', 'table', 'text', 'image', 'kpi', 'page_break'] })
  @IsString()
  type: 'chart' | 'table' | 'text' | 'image' | 'kpi' | 'page_break';

  @ApiProperty()
  @IsObject()
  config: Record<string, any>;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  chartId?: string | null;

  @ApiProperty()
  @IsNumber()
  @Min(0)
  order: number;

  @ApiProperty()
  @IsBoolean()
  pageBreak: boolean;
}

export class HeaderConfigDto {
  @ApiProperty()
  @IsBoolean()
  enabled: boolean;

  @ApiProperty()
  @IsString()
  title: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  subtitle?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  logo?: string | null;

  @ApiProperty()
  @IsBoolean()
  showDate: boolean;

  @ApiProperty()
  @IsBoolean()
  showFilters: boolean;

  @ApiProperty()
  @IsBoolean()
  showParameters: boolean;
}

export class FooterConfigDto {
  @ApiProperty()
  @IsBoolean()
  enabled: boolean;

  @ApiProperty()
  @IsString()
  text: string;

  @ApiProperty()
  @IsBoolean()
  showPageNumbers: boolean;

  @ApiProperty()
  @IsBoolean()
  showConfidentiality: boolean;

  @ApiProperty({ enum: ['public', 'internal', 'confidential', 'restricted'] })
  @IsString()
  confidentiality: 'public' | 'internal' | 'confidential' | 'restricted';
}

export class CreateReportDto {
  @ApiProperty()
  @IsString()
  @Min(1)
  @Max(255)
  name: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  description?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  tags?: string[];

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  dashboardId?: string | null;

  @ApiProperty()
  @ValidateNested()
  @Type(() => ReportContentDto)
  content: ReportContentDto;

  @ApiProperty()
  @ValidateNested()
  @Type(() => SchedulingConfigDto)
  schedule: SchedulingConfigDto;

  @ApiPropertyOptional()
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => ParameterDto)
  parameters?: ParameterDto[];

  @ApiPropertyOptional()
  @IsOptional()
  @ValidateNested()
  @Type(() => VersioningConfigDto)
  versioning?: VersioningConfigDto;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  metadata?: Record<string, any>;
}

export class AlertConditionConfigDto {
  @ApiProperty({ enum: AlertCondition })
  @IsEnum(AlertCondition)
  type: AlertCondition;

  @ApiProperty()
  @IsString()
  metric: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  field?: string | null;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  aggregation?: string | null;

  @ApiProperty()
  @IsNumber()
  threshold: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  secondaryThreshold?: number | null;

  @ApiProperty({ enum: ['gt', 'lt', 'eq', 'neq', 'between', 'outside'] })
  @IsString()
  comparison: 'gt' | 'lt' | 'eq' | 'neq' | 'between' | 'outside';

  @ApiProperty()
  @IsString()
  timeWindow: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  groupBy?: string[];

  @ApiPropertyOptional()
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => FilterConfigDto)
  filters?: FilterConfigDto[];

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  customExpression?: string | null;
}

export class NotificationConfigDto {
  @ApiProperty()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => NotificationChannelDto)
  channels: NotificationChannelDto[];

  @ApiProperty()
  @IsNumber()
  @Min(0)
  @Max(1440)
  cooldownMinutes: number;

  @ApiProperty()
  @IsNumber()
  @Min(1)
  @Max(100)
  maxNotificationsPerHour: number;

  @ApiPropertyOptional()
  @IsOptional()
  @ValidateNested()
  @Type(() => EscalationConfigDto)
  escalation?: EscalationConfigDto;

  @ApiPropertyOptional()
  @IsOptional()
  @ValidateNested()
  @Type(() => ResolutionConfigDto)
  resolution?: ResolutionConfigDto;
}

export class NotificationChannelDto {
  @ApiProperty({ enum: ['email', 'slack', 'teams', 'webhook', 'pagerduty', 'opsgenie', 'sms', 'push', 'in_app'] })
  @IsString()
  type: 'email' | 'slack' | 'teams' | 'webhook' | 'pagerduty' | 'opsgenie' | 'sms' | 'push' | 'in_app';

  @ApiProperty()
  @IsObject()
  config: Record<string, any>;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  template?: string | null;

  @ApiPropertyOptional()
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  severityFilter?: string[];
}

export class EscalationConfigDto {
  @ApiProperty()
  @IsBoolean()
  enabled: boolean;

  @ApiProperty()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => EscalationLevelDto)
  levels: EscalationLevelDto[];
}

export class EscalationLevelDto {
  @ApiProperty()
  @IsNumber()
  @Min(1)
  @Max(1440)
  delayMinutes: number;

  @ApiProperty()
  @IsArray()
  @IsString({ each: true })
  channels: string[];

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  condition?: string | null;
}

export class ResolutionConfigDto {
  @ApiProperty()
  @IsBoolean()
  autoResolve: boolean;

  @ApiProperty()
  @IsBoolean()
  notifyOnResolution: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  resolutionCondition?: string | null;
}

export class SchedulingConfigDto {
  @ApiProperty()
  @IsBoolean()
  enabled: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  cron?: string | null;

  @ApiProperty()
  @IsString()
  timezone: string;

  @ApiProperty()
  @IsBoolean()
  businessHoursOnly: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @ValidateNested()
  @Type(() => BusinessHoursConfigDto)
  businessHours?: BusinessHoursConfigDto | null;
}

export class BusinessHoursConfigDto {
  @ApiProperty()
  @IsString()
  start: string;

  @ApiProperty()
  @IsString()
  end: string;

  @ApiProperty()
  @IsArray()
  @IsNumber({}, { each: true })
  days: number[];

  @ApiProperty()
  @IsString()
  timezone: string;
}

export class CreateAlertDto {
  @ApiProperty()
  @IsString()
  @Min(1)
  @Max(255)
  name: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  description?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  datasetId?: string | null;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  chartId?: string | null;

  @ApiProperty()
  @ValidateNested()
  @Type(() => AlertConditionConfigDto)
  condition: AlertConditionConfigDto;

  @ApiProperty({ enum: AlertSeverity })
  @IsEnum(AlertSeverity)
  severity: AlertSeverity;

  @ApiProperty()
  @ValidateNested()
  @Type(() => NotificationConfigDto)
  notification: NotificationConfigDto;

  @ApiProperty()
  @ValidateNested()
  @Type(() => SchedulingConfigDto)
  scheduling: SchedulingConfigDto;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  metadata?: Record<string, any>;
}

export class NLQueryDto {
  @ApiProperty()
  @IsString()
  question: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  datasetId?: string | null;
}

export class MLModelConfigDto {
  @ApiProperty()
  @IsString()
  targetField: string;

  @ApiProperty()
  @IsArray()
  @IsString({ each: true })
  featureFields: string[];

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  timeField?: string | null;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  @Min(1)
  forecastHorizon?: number | null;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  frequency?: string | null;

  @ApiProperty()
  @IsObject()
  hyperparameters: Record<string, any>;

  @ApiProperty()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => PreprocessingStepDto)
  preprocessing: PreprocessingStepDto[];

  @ApiProperty()
  @ValidateNested()
  @Type(() => ValidationConfigDto)
  validation: ValidationConfigDto;
}

export class PreprocessingStepDto {
  @ApiProperty()
  @IsString()
  step: string;

  @ApiProperty()
  @IsObject()
  config: Record<string, any>;
}

export class ValidationConfigDto {
  @ApiProperty({ enum: ['holdout', 'kfold', 'timeseries_split', 'walk_forward'] })
  @IsString()
  method: 'holdout' | 'kfold' | 'timeseries_split' | 'walk_forward';

  @ApiProperty()
  @IsNumber()
  @Min(0.1)
  @Max(0.5)
  testSize: number;

  @ApiProperty()
  @IsNumber()
  @Min(2)
  @Max(10)
  cvFolds: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  @Min(1)
  stride?: number | null;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  @Min(0)
  gap?: number | null;
}

export class CreateMLModelDto {
  @ApiProperty()
  @IsString()
  @Min(1)
  @Max(255)
  name: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  description?: string;

  @ApiProperty()
  @IsString()
  @Min(1)
  @Max(100)
  modelType: string;

  @ApiProperty()
  @IsString()
  @Min(1)
  @Max(100)
  algorithm: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  datasetId?: string | null;

  @ApiProperty()
  @ValidateNested()
  @Type(() => MLModelConfigDto)
  config: MLModelConfigDto;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  metadata?: Record<string, any>;
}

export class SemanticEntityDto {
  @ApiProperty()
  @IsString()
  name: string;

  @ApiProperty()
  @IsString()
  label: string;

  @ApiProperty()
  @IsString()
  description: string;

  @ApiProperty({ enum: ['dimension', 'measure', 'entity', 'relationship'] })
  @IsString()
  type: 'dimension' | 'measure' | 'entity' | 'relationship';

  @ApiProperty()
  @IsUUID()
  datasetId: string;

  @ApiProperty()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => SemanticFieldDto)
  fields: SemanticFieldDto[];

  @ApiProperty()
  @IsArray()
  @IsString({ each: true })
  primaryKey: string[];

  @ApiProperty()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => SemanticRelationshipDto)
  relationships: SemanticRelationshipDto[];

  @ApiProperty()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => SemanticCalculationDto)
  calculations: SemanticCalculationDto[];
}

export class SemanticFieldDto {
  @ApiProperty()
  @IsString()
  name: string;

  @ApiProperty()
  @IsString()
  label: string;

  @ApiProperty()
  @IsString()
  description: string;

  @ApiProperty({ enum: ['string', 'number', 'boolean', 'date', 'datetime'] })
  @IsString()
  type: 'string' | 'number' | 'boolean' | 'date' | 'datetime';

  @ApiProperty()
  @IsString()
  semanticType: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  aggregation?: string | null;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  format?: string | null;

  @ApiProperty()
  @IsBoolean()
  visible: boolean;

  @ApiProperty()
  @IsArray()
  @IsString({ each: true })
  synonyms: string[];

  @ApiProperty()
  @IsArray()
  @IsString({ each: true })
  examples: string[];
}

export class SemanticRelationshipDto {
  @ApiProperty()
  @IsString()
  name: string;

  @ApiProperty()
  @IsString()
  targetEntity: string;

  @ApiProperty({ enum: ['one_to_one', 'one_to_many', 'many_to_one', 'many_to_many'] })
  @IsString()
  type: 'one_to_one' | 'one_to_many' | 'many_to_one' | 'many_to_many';

  @ApiProperty()
  @IsArray()
  @IsString({ each: true })
  sourceFields: string[];

  @ApiProperty()
  @IsArray()
  @IsString({ each: true })
  targetFields: string[];
}

export class SemanticCalculationDto {
  @ApiProperty()
  @IsString()
  name: string;

  @ApiProperty()
  @IsString()
  label: string;

  @ApiProperty()
  @IsString()
  expression: string;

  @ApiProperty()
  @IsString()
  returnType: string;

  @ApiProperty()
  @IsString()
  description: string;

  @ApiProperty()
  @IsArray()
  @IsString({ each: true })
  tags: string[];
}

export class SemanticMetricDto {
  @ApiProperty()
  @IsString()
  name: string;

  @ApiProperty()
  @IsString()
  label: string;

  @ApiProperty()
  @IsString()
  description: string;

  @ApiProperty({ enum: ['simple', 'ratio', 'derived', 'composite', 'window', 'custom'] })
  @IsString()
  type: 'simple' | 'ratio' | 'derived' | 'composite' | 'window' | 'custom';

  @ApiProperty()
  @IsString()
  formula: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  numerator?: string | null;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  denominator?: string | null;

  @ApiProperty()
  @IsArray()
  @IsString({ each: true })
  dimensions: string[];

  @ApiProperty()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => FilterConfigDto)
  filters: FilterConfigDto[];

  @ApiProperty({ enum: ['day', 'week', 'month', 'quarter', 'year', 'auto'] })
  @IsString()
  timeGrain: 'day' | 'week' | 'month' | 'quarter' | 'year' | 'auto';

  @ApiProperty()
  @IsString()
  format: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  owner?: string | null;

  @ApiProperty()
  @IsArray()
  @IsString({ each: true })
  tags: string[];

  @ApiProperty()
  @IsBoolean()
  certified: boolean;
}

export class SemanticDimensionDto {
  @ApiProperty()
  @IsString()
  name: string;

  @ApiProperty()
  @IsString()
  label: string;

  @ApiProperty()
  @IsString()
  description: string;

  @ApiProperty({ enum: ['categorical', 'temporal', 'geographic', 'hierarchical', 'custom'] })
  @IsString()
  type: 'categorical' | 'temporal' | 'geographic' | 'hierarchical' | 'custom';

  @ApiPropertyOptional()
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => HierarchyLevelDto)
  hierarchy?: HierarchyLevelDto[] | null;

  @ApiPropertyOptional()
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => DimensionValueDto)
  values?: DimensionValueDto[] | null;

  @ApiProperty()
  @IsArray()
  @IsString({ each: true })
  tags: string[];
}

export class HierarchyLevelDto {
  @ApiProperty()
  @IsNumber()
  @Min(0)
  level: number;

  @ApiProperty()
  @IsString()
  field: string;

  @ApiProperty()
  @IsString()
  label: string;
}

export class DimensionValueDto {
  @ApiProperty()
  value: any;

  @ApiProperty()
  @IsString()
  label: string;
}

export class BusinessViewDto {
  @ApiProperty()
  @IsString()
  name: string;

  @ApiProperty()
  @IsString()
  label: string;

  @ApiProperty()
  @IsString()
  description: string;

  @ApiProperty()
  @IsArray()
  @IsString({ each: true })
  entities: string[];

  @ApiProperty()
  @IsArray()
  @IsString({ each: true })
  metrics: string[];

  @ApiProperty()
  @IsArray()
  @IsString({ each: true })
  dimensions: string[];

  @ApiProperty()
  @IsObject()
  defaultFilters: Record<string, any>;

  @ApiProperty()
  @IsArray()
  @IsString({ each: true })
  audience: string[];

  @ApiProperty()
  @IsBoolean()
  certified: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  owner?: string | null;
}

export class GovernanceConfigDto {
  @ApiProperty()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => OwnerDto)
  owners: OwnerDto[];

  @ApiProperty({ enum: ['public', 'internal', 'confidential', 'restricted'] })
  @IsString()
  sensitivity: 'public' | 'internal' | 'confidential' | 'restricted';

  @ApiProperty()
  @IsArray()
  @IsString({ each: true })
  complianceTags: string[];

  @ApiProperty()
  @IsBoolean()
  dataLineage: boolean;

  @ApiProperty()
  @IsBoolean()
  auditLog: boolean;
}

export class OwnerDto {
  @ApiProperty()
  @IsUUID()
  userId: string;

  @ApiProperty({ enum: ['owner', 'steward', 'consumer'] })
  @IsString()
  role: 'owner' | 'steward' | 'consumer';
}

export class CreateSemanticLayerDto {
  @ApiProperty()
  @IsString()
  @Min(1)
  @Max(255)
  name: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  description?: string;

  @ApiProperty()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => SemanticEntityDto)
  entities: SemanticEntityDto[];

  @ApiProperty()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => SemanticMetricDto)
  metrics: SemanticMetricDto[];

  @ApiProperty()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => SemanticDimensionDto)
  dimensions: SemanticDimensionDto[];

  @ApiProperty()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => BusinessViewDto)
  businessViews: BusinessViewDto[];

  @ApiProperty()
  @ValidateNested()
  @Type(() => GovernanceConfigDto)
  governance: GovernanceConfigDto;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  metadata?: Record<string, any>;
}

export class DataSourceQueryDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  search?: string;

  @ApiPropertyOptional({ enum: DataSourceType })
  @IsOptional()
  @IsEnum(DataSourceType)
  type?: DataSourceType;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  status?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  @Min(1)
  @Type(() => Number)
  page?: number = 1;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  @Min(1)
  @Max(100)
  @Type(() => Number)
  limit?: number = 20;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  sortBy?: string = 'createdAt';

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  sortOrder?: 'ASC' | 'DESC' = 'DESC';
}

export class DatasetQueryDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  search?: string;

  @ApiPropertyOptional({ enum: DatasetType })
  @IsOptional()
  @IsEnum(DatasetType)
  type?: DatasetType;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  status?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  dataSourceId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  @Min(1)
  @Type(() => Number)
  page?: number = 1;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  @Min(1)
  @Max(100)
  @Type(() => Number)
  limit?: number = 20;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  sortBy?: string = 'createdAt';

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  sortOrder?: 'ASC' | 'DESC' = 'DESC';
}

export class ChartQueryDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  search?: string;

  @ApiPropertyOptional({ enum: ChartType })
  @IsOptional()
  @IsEnum(ChartType)
  type?: ChartType;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  datasetId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  @Min(1)
  @Type(() => Number)
  page?: number = 1;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  @Min(1)
  @Max(100)
  @Type(() => Number)
  limit?: number = 20;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  sortBy?: string = 'createdAt';

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  sortOrder?: 'ASC' | 'DESC' = 'DESC';
}

export class DashboardQueryDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  search?: string;

  @ApiPropertyOptional({ enum: DashboardStatus })
  @IsOptional()
  @IsEnum(DashboardStatus)
  status?: DashboardStatus;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  ownerId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  tags?: string[];

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  @Min(1)
  @Type(() => Number)
  page?: number = 1;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  @Min(1)
  @Max(100)
  @Type(() => Number)
  limit?: number = 20;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  sortBy?: string = 'updatedAt';

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  sortOrder?: 'ASC' | 'DESC' = 'DESC';
}

export class ReportQueryDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  search?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  status?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  @Min(1)
  @Type(() => Number)
  page?: number = 1;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  @Min(1)
  @Max(100)
  @Type(() => Number)
  limit?: number = 20;
}

export class AlertQueryDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  search?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  status?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  datasetId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  chartId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  @Min(1)
  @Type(() => Number)
  page?: number = 1;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  @Min(1)
  @Max(100)
  @Type(() => Number)
  limit?: number = 20;
}

export class MLModelQueryDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  search?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  modelType?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  status?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  @Min(1)
  @Type(() => Number)
  page?: number = 1;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  @Min(1)
  @Max(100)
  @Type(() => Number)
  limit?: number = 20;
}

export class DataSourceResponseDto {
  @ApiProperty()
  id: string;

  @ApiProperty()
  name: string;

  @ApiPropertyOptional()
  description?: string;

  @ApiProperty({ enum: DataSourceType })
  type: string;

  @ApiProperty()
  config: DataSourceConfigDto;

  @ApiProperty()
  credentials: CredentialsConfigDto;

  @ApiProperty()
  capabilities: CapabilitiesConfigDto;

  @ApiProperty()
  performance: PerformanceConfigDto;

  @ApiProperty()
  monitoring: MonitoringConfigDto;

  @ApiProperty()
  status: string;

  @ApiProperty()
  metadata: Record<string, any>;

  @ApiPropertyOptional()
  lastTestedAt?: Date;

  @ApiPropertyOptional()
  lastErrorAt?: Date;

  @ApiPropertyOptional()
  lastErrorMessage?: string;

  @ApiProperty()
  createdAt: Date;

  @ApiProperty()
  updatedAt: Date;
}

export class DatasetResponseDto {
  @ApiProperty()
  id: string;

  @ApiProperty()
  name: string;

  @ApiPropertyOptional()
  description?: string;

  @ApiProperty({ enum: DatasetType })
  type: string;

  @ApiProperty()
  dataSourceId: string;

  @ApiProperty()
  schema: SchemaConfigDto;

  @ApiProperty()
  source: SourceConfigDto;

  @ApiProperty()
  transformations: TransformationStepDto[];

  @ApiProperty()
  quality: QualityConfigDto;

  @ApiProperty()
  lineage: LineageConfigDto;

  @ApiProperty()
  access: AccessConfigDto;

  @ApiProperty()
  caching: CachingConfigDto;

  @ApiProperty()
  versioning: VersioningConfigDto;

  @ApiProperty()
  status: string;

  @ApiProperty()
  usageStats: UsageStatsDto;

  @ApiProperty()
  metadata: Record<string, any>;

  @ApiPropertyOptional()
  lastRefreshedAt?: Date;

  @ApiPropertyOptional()
  nextRefreshAt?: Date;

  @ApiProperty()
  createdAt: Date;

  @ApiProperty()
  updatedAt: Date;
}

export class ChartResponseDto {
  @ApiProperty()
  id: string;

  @ApiProperty()
  name: string;

  @ApiPropertyOptional()
  description?: string;

  @ApiProperty({ enum: ChartType })
  type: string;

  @ApiProperty()
  datasetId: string;

  @ApiProperty()
  config: ChartConfigDto;

  @ApiProperty()
  query: ChartQueryDto;

  @ApiProperty()
  interactions: InteractionsConfigDto;

  @ApiProperty()
  styling: StylingConfigDto;

  @ApiProperty()
  versioning: VersioningConfigDto;

  @ApiProperty()
  metadata: Record<string, any>;

  @ApiProperty()
  createdAt: Date;

  @ApiProperty()
  updatedAt: Date;
}

export class DashboardResponseDto {
  @ApiProperty()
  id: string;

  @ApiProperty()
  name: string;

  @ApiPropertyOptional()
  description?: string;

  @ApiProperty()
  tags: string[];

  @ApiProperty({ enum: DashboardStatus })
  status: DashboardStatus;

  @ApiProperty()
  layout: DashboardLayoutDto;

  @ApiProperty()
  theme: DashboardThemeDto;

  @ApiProperty()
  filters: FilterConfigDto;

  @ApiProperty()
  parameters: ParameterDto[];

  @ApiProperty()
  sharing: SharingConfigDto;

  @ApiProperty()
  permissions: PermissionDto[];

  @ApiProperty()
  scheduling: SchedulingConfigDto;

  @ApiProperty()
  versioning: VersioningConfigDto;

  @ApiProperty()
  viewCount: number;

  @ApiProperty()
  shareCount: number;

  @ApiProperty()
  favoriteCount: number;

  @ApiProperty()
  rating: number;

  @ApiProperty()
  metadata: Record<string, any>;

  @ApiPropertyOptional()
  publishedAt?: Date;

  @ApiPropertyOptional()
  lastViewedAt?: Date;

  @ApiProperty()
  createdAt: Date;

  @ApiProperty()
  updatedAt: Date;
}

export class ReportResponseDto {
  @ApiProperty()
  id: string;

  @ApiProperty()
  name: string;

  @ApiPropertyOptional()
  description?: string;

  @ApiProperty()
  tags: string[];

  @ApiProperty()
  status: string;

  @ApiProperty()
  content: ReportContentDto;

  @ApiProperty()
  schedule: SchedulingConfigDto;

  @ApiProperty()
  parameters: ParameterDto[];

  @ApiProperty()
  versioning: VersioningConfigDto;

  @ApiProperty()
  runCount: number;

  @ApiProperty()
  failureCount: number;

  @ApiProperty()
  metadata: Record<string, any>;

  @ApiPropertyOptional()
  lastRunAt?: Date;

  @ApiPropertyOptional()
  nextRunAt?: Date;

  @ApiProperty()
  createdAt: Date;

  @ApiProperty()
  updatedAt: Date;
}

export class AlertResponseDto {
  @ApiProperty()
  id: string;

  @ApiProperty()
  name: string;

  @ApiPropertyOptional()
  description?: string;

  @ApiProperty()
  condition: AlertConditionConfigDto;

  @ApiProperty({ enum: AlertSeverity })
  severity: AlertSeverity;

  @ApiProperty()
  notification: NotificationConfigDto;

  @ApiProperty()
  scheduling: SchedulingConfigDto;

  @ApiProperty()
  status: string;

  @ApiProperty()
  state: Record<string, any>;

  @ApiProperty()
  history: Record<string, any>[];

  @ApiProperty()
  metadata: Record<string, any>;

  @ApiProperty()
  createdAt: Date;

  @ApiProperty()
  updatedAt: Date;
}

export class NLQueryResponseDto {
  @ApiProperty()
  id: string;

  @ApiProperty()
  question: string;

  @ApiPropertyOptional()
  generatedSQL?: string;

  @ApiPropertyOptional()
  generatedQuery?: string;

  @ApiProperty()
  result: Record<string, any>;

  @ApiProperty()
  intent: Record<string, any>;

  @ApiProperty()
  status: string;

  @ApiPropertyOptional()
  error?: string;

  @ApiProperty()
  clarifications: Record<string, any>[];

  @ApiProperty()
  feedback: Record<string, any>;

  @ApiProperty()
  metadata: Record<string, any>;

  @ApiPropertyOptional()
  executedAt?: Date;

  @ApiProperty()
  createdAt: Date;
}

export class MLModelResponseDto {
  @ApiProperty()
  id: string;

  @ApiProperty()
  name: string;

  @ApiPropertyOptional()
  description?: string;

  @ApiProperty()
  modelType: string;

  @ApiProperty()
  algorithm: string;

  @ApiProperty()
  config: MLModelConfigDto;

  @ApiProperty()
  training: Record<string, any>;

  @ApiProperty()
  metrics: Record<string, any>;

  @ApiProperty()
  deployment: Record<string, any>;

  @ApiProperty()
  monitoring: Record<string, any>;

  @ApiProperty()
  metadata: Record<string, any>;

  @ApiProperty()
  createdAt: Date;

  @ApiProperty()
  updatedAt: Date;
}

export class SemanticLayerResponseDto {
  @ApiProperty()
  id: string;

  @ApiProperty()
  name: string;

  @ApiPropertyOptional()
  description?: string;

  @ApiProperty()
  entities: SemanticEntityDto[];

  @ApiProperty()
  metrics: SemanticMetricDto[];

  @ApiProperty()
  dimensions: SemanticDimensionDto[];

  @ApiProperty()
  businessViews: BusinessViewDto[];

  @ApiProperty()
  governance: GovernanceConfigDto;

  @ApiProperty()
  metadata: Record<string, any>;

  @ApiProperty()
  version: number;

  @ApiProperty()
  createdAt: Date;

  @ApiProperty()
  updatedAt: Date;
}

export class PaginatedResponseDto<T> {
  @ApiProperty()
  data: T[];

  @ApiProperty()
  total: number;

  @ApiProperty()
  page: number;

  @ApiProperty()
  limit: number;

  @ApiProperty()
  totalPages: number;
}