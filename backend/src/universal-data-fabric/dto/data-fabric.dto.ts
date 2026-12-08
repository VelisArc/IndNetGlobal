import {
  IsString,
  IsOptional,
  IsEnum,
  IsNumber,
  IsBoolean,
  IsObject,
  IsArray,
  ValidateNested,
  Min,
  Max,
  IsUUID,
  Length,
  ArrayMinSize,
} from 'class-validator';
import { Type } from 'class-transformer';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  DataSourceType,
  DataSourceStatus,
  ConnectionProtocol,
  VirtualDatasetStatus,
  DataQualityRuleType,
  DataQualitySeverity,
  SyncMode,
  PolicyType,
  LineageDirection,
} from '../entities/data-fabric.entity';

export class ConnectionConfigDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  host?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  @Min(1)
  @Max(65535)
  port?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  database?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  username?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  password?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  ssl?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  sslConfig?: Record<string, any>;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  url?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  apiKey?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  headers?: Record<string, string>;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  authType?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  authConfig?: Record<string, any>;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  bucket?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  region?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  topic?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  consumerGroup?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  customParams?: Record<string, any>;
}

export class HealthCheckConfigDto {
  @ApiProperty()
  @IsBoolean()
  enabled: boolean;

  @ApiProperty()
  @IsNumber()
  @Min(10)
  @Max(86400)
  intervalSeconds: number;

  @ApiProperty()
  @IsNumber()
  @Min(1)
  @Max(300)
  timeoutSeconds: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  query?: string;

  @ApiPropertyOptional()
  @IsOptional()
  expectedResult?: any;
}

export class SyncConfigDto {
  @ApiProperty()
  @IsEnum(SyncMode)
  mode: SyncMode;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  scheduleCron?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  @Min(1)
  @Max(100000)
  batchSize?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  @Min(1)
  @Max(100)
  parallelism?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  watermarkColumn?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  cdcConfig?: Record<string, any>;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  conflictResolution?: 'source_wins' | 'target_wins' | 'merge' | 'manual';
}

export class SlaConfigDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  @Min(1)
  freshnessHours?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(100)
  availabilityPercent?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  @Min(1)
  latencyMs?: number;
}

export class CostConfigDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  @Min(0)
  storageCostPerGbMonth?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  @Min(0)
  computeCostPerHour?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  @Min(0)
  networkCostPerGb?: number;
}

export class CreateDataSourceDto {
  @ApiProperty()
  @IsString()
  @Length(1, 255)
  name: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @Length(1, 255)
  displayName?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  description?: string;

  @ApiProperty()
  @IsEnum(DataSourceType)
  type: DataSourceType;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @Length(1, 100)
  subType?: string;

  @ApiProperty()
  @IsEnum(ConnectionProtocol)
  protocol: ConnectionProtocol;

  @ApiProperty()
  @ValidateNested()
  @Type(() => ConnectionConfigDto)
  connectionConfig: ConnectionConfigDto;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  driverConfig?: Record<string, any>;

  @ApiPropertyOptional()
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  capabilities?: string[];

  @ApiPropertyOptional()
  @IsOptional()
  @ValidateNested()
  @Type(() => HealthCheckConfigDto)
  healthCheckConfig?: HealthCheckConfigDto;

  @ApiPropertyOptional()
  @IsOptional()
  @ValidateNested()
  @Type(() => SyncConfigDto)
  syncConfig?: SyncConfigDto;

  @ApiPropertyOptional()
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  tags?: string[];

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  ownerId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsArray()
  @IsUUID('4', { each: true })
  stewardIds?: string[];

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  documentationUrl?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @ValidateNested()
  @Type(() => SlaConfigDto)
  slaConfig?: SlaConfigDto;

  @ApiPropertyOptional()
  @IsOptional()
  @ValidateNested()
  @Type(() => CostConfigDto)
  costConfig?: CostConfigDto;
}

export class UpdateDataSourceDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @Length(1, 255)
  displayName?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  description?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @ValidateNested()
  @Type(() => ConnectionConfigDto)
  connectionConfig?: ConnectionConfigDto;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  driverConfig?: Record<string, any>;

  @ApiPropertyOptional()
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  capabilities?: string[];

  @ApiPropertyOptional()
  @IsOptional()
  @ValidateNested()
  @Type(() => HealthCheckConfigDto)
  healthCheckConfig?: HealthCheckConfigDto;

  @ApiPropertyOptional()
  @IsOptional()
  @ValidateNested()
  @Type(() => SyncConfigDto)
  syncConfig?: SyncConfigDto;

  @ApiPropertyOptional()
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  tags?: string[];

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  ownerId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsArray()
  @IsUUID('4', { each: true })
  stewardIds?: string[];

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  documentationUrl?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @ValidateNested()
  @Type(() => SlaConfigDto)
  slaConfig?: SlaConfigDto;

  @ApiPropertyOptional()
  @IsOptional()
  @ValidateNested()
  @Type(() => CostConfigDto)
  costConfig?: CostConfigDto;
}

export class DataSourceListQueryDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsEnum(DataSourceType)
  type?: DataSourceType;

  @ApiPropertyOptional()
  @IsOptional()
  @IsEnum(DataSourceStatus)
  status?: DataSourceStatus;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  search?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  @Min(1)
  page?: number = 1;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  @Min(1)
  @Max(100)
  limit?: number = 20;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  sortBy?: string = 'createdAt';

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  sortOrder?: 'asc' | 'desc' = 'desc';
}

export class ColumnSchemaDto {
  @ApiProperty()
  @IsString()
  name: string;

  @ApiProperty()
  @IsString()
  type: string;

  @ApiProperty()
  @IsBoolean()
  nullable: boolean;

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
  @IsBoolean()
  pii?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  classification?: string;
}

export class ForeignKeyDto {
  @ApiProperty()
  @IsArray()
  @IsString({ each: true })
  columns: string[];

  @ApiProperty()
  @IsString()
  referencedDataset: string;

  @ApiProperty()
  @IsArray()
  @IsString({ each: true })
  referencedColumns: string[];
}

export class SchemaDto {
  @ApiProperty()
  @ValidateNested({ each: true })
  @Type(() => ColumnSchemaDto)
  @ArrayMinSize(1)
  columns: ColumnSchemaDto[];

  @ApiProperty()
  @IsArray()
  @IsString({ each: true })
  primaryKeys: string[];

  @ApiPropertyOptional()
  @IsOptional()
  @ValidateNested({ each: true })
  @Type(() => ForeignKeyDto)
  foreignKeys?: ForeignKeyDto[];
}

export class PartitionConfigDto {
  @ApiProperty()
  @IsString()
  strategy: 'range' | 'hash' | 'list' | 'time';

  @ApiProperty()
  @IsArray()
  @IsString({ each: true })
  columns: string[];

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  @Min(1)
  @Max(10000)
  numPartitions?: number;
}

export class CachingConfigDto {
  @ApiProperty()
  @IsBoolean()
  enabled: boolean;

  @ApiProperty()
  @IsNumber()
  @Min(60)
  @Max(2592000)
  ttlSeconds: number;

  @ApiProperty()
  @IsString()
  storageTier: 'memory' | 'ssd' | 'hdd';

  @ApiProperty()
  @IsNumber()
  @Min(1)
  @Max(10000)
  maxSizeGb: number;
}

export class MaterializationConfigDto {
  @ApiProperty()
  @IsString()
  scheduleCron: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  storageLocation?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  incrementalColumn?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  partitionColumns?: string[];
}

export class CreateVirtualDatasetDto {
  @ApiProperty()
  @IsString()
  @Length(1, 255)
  name: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @Length(1, 255)
  displayName?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  description?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  sourceId?: string;

  @ApiProperty()
  @IsString()
  sqlDefinition: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @Length(1, 50)
  dialect?: string = 'ansi';

  @ApiProperty()
  @ValidateNested()
  @Type(() => SchemaDto)
  schema: SchemaDto;

  @ApiPropertyOptional()
  @IsOptional()
  @ValidateNested()
  @Type(() => PartitionConfigDto)
  partitionConfig?: PartitionConfigDto;

  @ApiPropertyOptional()
  @IsOptional()
  @ValidateNested()
  @Type(() => CachingConfigDto)
  cachingConfig?: CachingConfigDto;

  @ApiPropertyOptional()
  @IsOptional()
  @IsArray()
  @IsUUID('4', { each: true })
  accessPolicyIds?: string[];

  @ApiPropertyOptional()
  @IsOptional()
  @IsArray()
  @IsUUID('4', { each: true })
  qualityRuleIds?: string[];

  @ApiPropertyOptional()
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  tags?: string[];

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  ownerId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsArray()
  @IsUUID('4', { each: true })
  stewardIds?: string[];

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  isMaterialized?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @ValidateNested()
  @Type(() => MaterializationConfigDto)
  materializationConfig?: MaterializationConfigDto;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  documentation?: string;
}

export class UpdateVirtualDatasetDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @Length(1, 255)
  displayName?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  description?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  sqlDefinition?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @ValidateNested()
  @Type(() => SchemaDto)
  schema?: SchemaDto;

  @ApiPropertyOptional()
  @IsOptional()
  @ValidateNested()
  @Type(() => PartitionConfigDto)
  partitionConfig?: PartitionConfigDto;

  @ApiPropertyOptional()
  @IsOptional()
  @ValidateNested()
  @Type(() => CachingConfigDto)
  cachingConfig?: CachingConfigDto;

  @ApiPropertyOptional()
  @IsOptional()
  @IsArray()
  @IsUUID('4', { each: true })
  accessPolicyIds?: string[];

  @ApiPropertyOptional()
  @IsOptional()
  @IsArray()
  @IsUUID('4', { each: true })
  qualityRuleIds?: string[];

  @ApiPropertyOptional()
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  tags?: string[];

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  ownerId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsArray()
  @IsUUID('4', { each: true })
  stewardIds?: string[];

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  isMaterialized?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @ValidateNested()
  @Type(() => MaterializationConfigDto)
  materializationConfig?: MaterializationConfigDto;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  documentation?: string;
}

export class VirtualDatasetListQueryDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsEnum(VirtualDatasetStatus)
  status?: VirtualDatasetStatus;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  sourceId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  ownerId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  search?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  @Min(1)
  page?: number = 1;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  @Min(1)
  @Max(100)
  limit?: number = 20;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  sortBy?: string = 'createdAt';

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  sortOrder?: 'asc' | 'desc' = 'desc';
}

export class RuleDefinitionDto {
  @ApiProperty()
  @IsString()
  dimension: string;

  @ApiProperty()
  @IsString()
  condition: string;

  @ApiProperty()
  @IsNumber()
  threshold: number;

  @ApiProperty()
  @IsString()
  operator: 'gt' | 'gte' | 'lt' | 'lte' | 'eq' | 'neq' | 'between' | 'not_between' | 'in' | 'not_in' | 'is_null' | 'is_not_null' | 'regex' | 'custom';

  @ApiPropertyOptional()
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  groupingColumns?: string[];

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  filterCondition?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  customSql?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  parameters?: Record<string, any>;
}

export class NotificationConfigDto {
  @ApiProperty()
  @IsBoolean()
  enabled: boolean;

  @ApiProperty()
  @IsArray()
  @IsString({ each: true })
  channels: string[];

  @ApiProperty()
  @IsArray()
  @IsString({ each: true })
  recipients: string[];

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  threshold?: number;
}

export class RemediationConfigDto {
  @ApiProperty()
  @IsBoolean()
  autoRemediate: boolean;

  @ApiProperty()
  @IsString()
  action: 'quarantine' | 'correct' | 'alert' | 'drop';

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  correctionLogic?: string;
}

export class CreateQualityRuleDto {
  @ApiProperty()
  @IsString()
  @Length(1, 255)
  name: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  description?: string;

  @ApiProperty()
  @IsEnum(DataQualityRuleType)
  type: DataQualityRuleType;

  @ApiProperty()
  @IsEnum(DataQualitySeverity)
  severity: DataQualitySeverity;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  datasetId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  sourceId?: string;

  @ApiProperty()
  @ValidateNested()
  @Type(() => RuleDefinitionDto)
  ruleDefinition: RuleDefinitionDto;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  scheduleCron?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @ValidateNested()
  @Type(() => NotificationConfigDto)
  notificationConfig?: NotificationConfigDto;

  @ApiPropertyOptional()
  @IsOptional()
  @ValidateNested()
  @Type(() => RemediationConfigDto)
  remediationConfig?: RemediationConfigDto;
}

export class QualityRuleListQueryDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsEnum(DataQualityRuleType)
  type?: DataQualityRuleType;

  @ApiPropertyOptional()
  @IsOptional()
  @IsEnum(DataQualitySeverity)
  severity?: DataQualitySeverity;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  datasetId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  sourceId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  status?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  @Min(1)
  page?: number = 1;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  @Min(1)
  @Max(100)
  limit?: number = 20;
}

export class LineageQueryDto {
  @ApiProperty()
  @IsUUID()
  entityId: string;

  @ApiProperty()
  @IsString()
  entityType: string;

  @ApiProperty()
  @IsEnum(LineageDirection)
  direction: 'upstream' | 'downstream' | 'both';

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  @Min(1)
  @Max(10)
  depth?: number = 3;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  includeColumnLineage?: boolean = false;
}

export class PolicyDefinitionDto {
  @ApiProperty()
  @IsObject()
  definition: Record<string, any>;
}

export class ScopeConfigDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsArray()
  @IsUUID('4', { each: true })
  datasetIds?: string[];

  @ApiPropertyOptional()
  @IsOptional()
  @IsArray()
  @IsUUID('4', { each: true })
  sourceIds?: string[];

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  tagFilters?: Record<string, string[]>;

  @ApiPropertyOptional()
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  classificationFilters?: string[];

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  piiOnly?: boolean;
}

export class CreatePolicyDto {
  @ApiProperty()
  @IsString()
  @Length(1, 255)
  name: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  description?: string;

  @ApiProperty()
  @IsEnum(PolicyType)
  type: PolicyType;

  @ApiProperty()
  @IsString()
  @Length(1, 100)
  scope: string;

  @ApiProperty()
  @ValidateNested()
  @Type(() => ScopeConfigDto)
  scopeConfig: ScopeConfigDto;

  @ApiProperty()
  @ValidateNested()
  @Type(() => PolicyDefinitionDto)
  policyDefinition: PolicyDefinitionDto;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  enforcementMode?: string = 'monitor';

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  @Min(1)
  @Max(1000)
  priority?: number = 100;

  @ApiPropertyOptional()
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  tags?: string[];
}

export class PolicyListQueryDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsEnum(PolicyType)
  type?: PolicyType;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  scope?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  status?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  @Min(1)
  page?: number = 1;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  @Min(1)
  @Max(100)
  limit?: number = 20;
}

export class DataSourceResponseDto {
  @ApiProperty()
  id: string;

  @ApiProperty()
  organizationId: string;

  @ApiProperty()
  name: string;

  @ApiProperty()
  displayName: string;

  @ApiProperty()
  description: string;

  @ApiProperty()
  type: DataSourceType;

  @ApiProperty()
  subType: string;

  @ApiProperty()
  protocol: ConnectionProtocol;

  @ApiProperty()
  connectionConfig: Record<string, any>;

  @ApiProperty()
  driverConfig: Record<string, any>;

  @ApiProperty()
  capabilities: string[];

  @ApiProperty()
  status: DataSourceStatus;

  @ApiProperty()
  healthCheckConfig: Record<string, any>;

  @ApiProperty()
  lastHealthCheckAt: Date;

  @ApiProperty()
  lastHealthCheckStatus: string;

  @ApiProperty()
  lastHealthCheckError: string;

  @ApiProperty()
  syncConfig: Record<string, any>;

  @ApiProperty()
  schemaCache: Record<string, any>;

  @ApiProperty()
  sampleData: Record<string, any>;

  @ApiProperty()
  tags: string[];

  @ApiProperty()
  ownerId: string;

  @ApiProperty()
  stewardIds: string[];

  @ApiProperty()
  documentationUrl: string;

  @ApiProperty()
  slaConfig: Record<string, any>;

  @ApiProperty()
  costConfig: Record<string, any>;

  @ApiProperty()
  createdBy: string;

  @ApiProperty()
  createdAt: Date;

  @ApiProperty()
  updatedAt: Date;

  @ApiProperty()
  lastSyncedAt: Date;

  @ApiProperty()
  nextSyncAt: Date;
}

export class VirtualDatasetResponseDto {
  @ApiProperty()
  id: string;

  @ApiProperty()
  organizationId: string;

  @ApiProperty()
  name: string;

  @ApiProperty()
  displayName: string;

  @ApiProperty()
  description: string;

  @ApiProperty()
  sourceId: string;

  @ApiProperty()
  sqlDefinition: string;

  @ApiProperty()
  dialect: string;

  @ApiProperty()
  status: VirtualDatasetStatus;

  @ApiProperty()
  schema: Record<string, any>;

  @ApiProperty()
  partitionConfig: Record<string, any>;

  @ApiProperty()
  cachingConfig: Record<string, any>;

  @ApiProperty()
  accessPolicyIds: string[];

  @ApiProperty()
  qualityRuleIds: string[];

  @ApiProperty()
  tags: string[];

  @ApiProperty()
  ownerId: string;

  @ApiProperty()
  stewardIds: string[];

  @ApiProperty()
  version: number;

  @ApiProperty()
  isMaterialized: boolean;

  @ApiProperty()
  materializationConfig: Record<string, any>;

  @ApiProperty()
  lastMaterializedAt: Date;

  @ApiProperty()
  rowCount: number;

  @ApiProperty()
  sizeBytes: number;

  @ApiProperty()
  queryStats: Record<string, any>;

  @ApiProperty()
  documentation: string;

  @ApiProperty()
  createdBy: string;

  @ApiProperty()
  createdAt: Date;

  @ApiProperty()
  updatedAt: Date;

  @ApiProperty()
  publishedAt: Date;

  @ApiProperty()
  publishedBy: string;
}

export class QualityRuleResponseDto {
  @ApiProperty()
  id: string;

  @ApiProperty()
  organizationId: string;

  @ApiProperty()
  name: string;

  @ApiProperty()
  description: string;

  @ApiProperty()
  type: DataQualityRuleType;

  @ApiProperty()
  severity: DataQualitySeverity;

  @ApiProperty()
  datasetId: string;

  @ApiProperty()
  sourceId: string;

  @ApiProperty()
  ruleDefinition: Record<string, any>;

  @ApiProperty()
  scheduleCron: string;

  @ApiProperty()
  status: string;

  @ApiProperty()
  notificationConfig: Record<string, any>;

  @ApiProperty()
  remediationConfig: Record<string, any>;

  @ApiProperty()
  createdBy: string;

  @ApiProperty()
  createdAt: Date;

  @ApiProperty()
  updatedAt: Date;

  @ApiProperty()
  lastRunAt: Date;

  @ApiProperty()
  lastRunStatus: string;

  @ApiProperty()
  lastRunResult: Record<string, any>;
}

export class QualityResultResponseDto {
  @ApiProperty()
  id: string;

  @ApiProperty()
  organizationId: string;

  @ApiProperty()
  ruleId: string;

  @ApiProperty()
  datasetId: string;

  @ApiProperty()
  sourceId: string;

  @ApiProperty()
  passed: boolean;

  @ApiProperty()
  score: number;

  @ApiProperty()
  recordsChecked: number;

  @ApiProperty()
  recordsPassed: number;

  @ApiProperty()
  recordsFailed: number;

  @ApiProperty()
  details: Array<any>;

  @ApiProperty()
  executionTimeMs: number;

  @ApiProperty()
  triggeredBy: string;

  @ApiProperty()
  createdAt: Date;
}

export class LineageNodeDto {
  @ApiProperty()
  id: string;

  @ApiProperty()
  type: string;

  @ApiProperty()
  name: string;

  @ApiProperty()
  metadata: Record<string, any>;
}

export class LineageEdgeDto {
  @ApiProperty()
  source: string;

  @ApiProperty()
  target: string;

  @ApiProperty()
  relationshipType: string;

  @ApiProperty()
  transformationLogic: string;

  @ApiProperty()
  columnMappings: Array<any>;

  @ApiProperty()
  confidence: number;
}

export class LineageGraphDto {
  @ApiProperty()
  nodes: LineageNodeDto[];

  @ApiProperty()
  edges: LineageEdgeDto[];
}

export class PolicyResponseDto {
  @ApiProperty()
  id: string;

  @ApiProperty()
  organizationId: string;

  @ApiProperty()
  name: string;

  @ApiProperty()
  description: string;

  @ApiProperty()
  type: PolicyType;

  @ApiProperty()
  scope: string;

  @ApiProperty()
  scopeConfig: Record<string, any>;

  @ApiProperty()
  policyDefinition: Record<string, any>;

  @ApiProperty()
  enforcementMode: string;

  @ApiProperty()
  status: string;

  @ApiProperty()
  priority: number;

  @ApiProperty()
  tags: string[];

  @ApiProperty()
  createdBy: string;

  @ApiProperty()
  createdAt: Date;

  @ApiProperty()
  updatedAt: Date;
}

export class CatalogEntryResponseDto {
  @ApiProperty()
  id: string;

  @ApiProperty()
  organizationId: string;

  @ApiProperty()
  name: string;

  @ApiProperty()
  displayName: string;

  @ApiProperty()
  description: string;

  @ApiProperty()
  type: string;

  @ApiProperty()
  sourceId: string;

  @ApiProperty()
  datasetId: string;

  @ApiProperty()
  classification: string;

  @ApiProperty()
  tags: string[];

  @ApiProperty()
  businessGlossaryTerms: Array<any>;

  @ApiProperty()
  technicalMetadata: Record<string, any>;

  @ApiProperty()
  usageStats: Record<string, any>;

  @ApiProperty()
  qualityScore: number;

  @ApiProperty()
  trustScore: number;

  @ApiProperty()
  ownerId: string;

  @ApiProperty()
  stewardIds: string[];

  @ApiProperty()
  status: string;

  @ApiProperty()
  createdBy: string;

  @ApiProperty()
  createdAt: Date;

  @ApiProperty()
  updatedAt: Date;
}