import { IsString, IsOptional, IsEnum, IsUUID, IsObject, ValidateNested, IsArray, IsNumber, Min, Max, IsBoolean, IsDate, IsInt, IsUrl } from 'class-validator';
import { Type } from 'class-transformer';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  DataAssetType,
  DataQualityDimension,
  RuleType,
  CheckStatus,
  LineageDirection,
} from '../entities/data-quality.entity';

export class DataAssetColumnDto {
  @ApiProperty()
  @IsString()
  name: string;

  @ApiProperty()
  @IsString()
  type: string;

  @ApiProperty()
  @IsBoolean()
  nullable: boolean;

  @ApiProperty()
  @IsBoolean()
  primaryKey: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  description?: string;

  @ApiProperty()
  @IsBoolean()
  pii: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  tags?: string[];
}

export class DataAssetMetadataDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  owner?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  team?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  tags?: string[];

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  domain?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsEnum(['public', 'internal', 'confidential', 'restricted'])
  classification?: 'public' | 'internal' | 'confidential' | 'restricted';

  @ApiPropertyOptional()
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  complianceLabels?: string[];

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  refreshFrequency?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsInt()
  @Min(1)
  retentionDays?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUrl()
  documentationUrl?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  businessGlossaryTerms?: string[];
}

export class CreateDataAssetDto {
  @ApiProperty()
  @IsString()
  name: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  description?: string;

  @ApiProperty({ enum: DataAssetType })
  @IsEnum(DataAssetType)
  type: DataAssetType;

  @ApiProperty()
  @IsString()
  connectionId: string;

  @ApiProperty()
  @IsString()
  schemaName: string;

  @ApiProperty()
  @IsString()
  objectName: string;

  @ApiPropertyOptional()
  @IsOptional()
  @ValidateNested({ each: true })
  @Type(() => DataAssetColumnDto)
  columns?: DataAssetColumnDto[];

  @ApiPropertyOptional()
  @IsOptional()
  @ValidateNested()
  @Type(() => DataAssetMetadataDto)
  metadata?: DataAssetMetadataDto;
}

export class QualityRuleParametersDto {
  @ApiProperty()
  @IsObject()
  parameters: Record<string, any>;
}

export class QualityRuleThresholdsDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  warning?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  critical?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsEnum(['lt', 'lte', 'gt', 'gte', 'eq', 'neq'])
  operator?: 'lt' | 'lte' | 'gt' | 'gte' | 'eq' | 'neq';
}

export class QualityRuleScheduleDto {
  @ApiProperty()
  @IsString()
  frequency: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  timezone?: string;

  @ApiProperty()
  @IsBoolean()
  enabled: boolean;
}

export class QualityRuleMetadataDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  owner?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  team?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  tags?: string[];

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  createdBy?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUrl()
  documentationUrl?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  businessContext?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsEnum(['low', 'medium', 'high', 'critical'])
  severity?: 'low' | 'medium' | 'high' | 'critical';
}

export class CreateQualityRuleDto {
  @ApiProperty()
  @IsUUID()
  dataAssetId: string;

  @ApiProperty()
  @IsString()
  name: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  description?: string;

  @ApiProperty({ enum: DataQualityDimension })
  @IsEnum(DataQualityDimension)
  dimension: DataQualityDimension;

  @ApiProperty({ enum: RuleType })
  @IsEnum(RuleType)
  ruleType: RuleType;

  @ApiProperty()
  @IsString()
  ruleDefinition: string;

  @ApiPropertyOptional()
  @IsOptional()
  @ValidateNested()
  @Type(() => QualityRuleParametersDto)
  parameters?: QualityRuleParametersDto;

  @ApiPropertyOptional()
  @IsOptional()
  @ValidateNested()
  @Type(() => QualityRuleThresholdsDto)
  thresholds?: QualityRuleThresholdsDto;

  @ApiPropertyOptional()
  @IsOptional()
  @ValidateNested()
  @Type(() => QualityRuleScheduleDto)
  schedule?: QualityRuleScheduleDto;

  @ApiPropertyOptional()
  @IsOptional()
  @ValidateNested()
  @Type(() => QualityRuleMetadataDto)
  metadata?: QualityRuleMetadataDto;
}

export class LineageColumnMappingDto {
  @ApiProperty()
  @IsString()
  sourceColumn: string;

  @ApiProperty()
  @IsString()
  targetColumn: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  transformation?: string;
}

export class CreateLineageDto {
  @ApiProperty()
  @IsUUID()
  sourceAssetId: string;

  @ApiProperty()
  @IsUUID()
  targetAssetId: string;

  @ApiProperty()
  @IsString()
  relationshipType: string;

  @ApiPropertyOptional()
  @IsOptional()
  @ValidateNested()
  @Type(() => Object)
  transformation?: Record<string, any>;

  @ApiPropertyOptional()
  @IsOptional()
  @ValidateNested({ each: true })
  @Type(() => LineageColumnMappingDto)
  columnMapping?: LineageColumnMappingDto[];
}

export class IncidentImpactDto {
  @ApiProperty()
  @IsArray()
  @IsString({ each: true })
  affectedAssets: string[];

  @ApiPropertyOptional()
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  downstreamSystems?: string[];

  @ApiProperty()
  @IsString()
  businessImpact: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  estimatedDataLoss?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  affectedRows?: number;
}

export class IncidentRootCauseDto {
  @ApiProperty()
  @IsString()
  category: string;

  @ApiProperty()
  @IsString()
  description: string;

  @ApiProperty()
  @IsArray()
  @IsString({ each: true })
  evidence: string[];

  @ApiProperty()
  @IsNumber()
  @Min(0)
  @Max(1)
  confidence: number;
}

export class IncidentResolutionDto {
  @ApiProperty()
  @IsString()
  action: string;

  @ApiProperty()
  @IsString()
  resolvedBy: string;

  @ApiProperty()
  @IsDate()
  @Type(() => Date)
  resolvedAt: Date;

  @ApiProperty()
  @IsString()
  verificationMethod: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  preventiveMeasures?: string[];
}

export class CreateIncidentDto {
  @ApiProperty()
  @IsUUID()
  dataAssetId: string;

  @ApiProperty()
  @IsString()
  title: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  description?: string;

  @ApiProperty()
  @IsEnum(['data_freshness', 'schema_change', 'anomaly', 'rule_violation', 'pipeline_failure', 'access_issue', 'completeness_drop', 'accuracy_issue'])
  type: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsEnum(['info', 'warning', 'critical'])
  severity?: 'info' | 'warning' | 'critical' = 'warning';

  @ApiPropertyOptional()
  @IsOptional()
  @ValidateNested()
  @Type(() => IncidentImpactDto)
  impact?: IncidentImpactDto;

  @ApiPropertyOptional()
  @IsOptional()
  @ValidateNested()
  @Type(() => IncidentRootCauseDto)
  rootCause?: IncidentRootCauseDto;

  @ApiPropertyOptional()
  @IsOptional()
  @ValidateNested()
  @Type(() => IncidentResolutionDto)
  resolution?: IncidentResolutionDto;

  @ApiPropertyOptional()
  @IsOptional()
  @ValidateNested()
  @Type(() => Object)
  detection?: {
    method?: string;
    detectedAt?: Date;
    detectedBy?: string;
    modelId?: string;
    ruleId?: string;
  };

  @ApiPropertyOptional()
  @IsOptional()
  @ValidateNested()
  @Type(() => Object)
  metadata?: Record<string, any>;
}

export class AnomalyModelConfigDto {
  @ApiProperty()
  @IsString()
  lookbackWindow: string;

  @ApiProperty()
  @IsString()
  predictionHorizon: string;

  @ApiProperty()
  @IsNumber()
  @Min(0)
  @Max(1)
  sensitivity: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  seasonality?: string[];

  @ApiProperty()
  @IsObject()
  hyperparameters: Record<string, any>;

  @ApiPropertyOptional()
  @IsOptional()
  @ValidateNested()
  @Type(() => Object)
  metadata?: Record<string, any>;
}

export class CreateAnomalyModelDto {
  @ApiProperty()
  @IsUUID()
  dataAssetId: string;

  @ApiProperty()
  @IsString()
  metric: string;

  @ApiProperty()
  @IsEnum(['isolation_forest', 'lstm', 'arima', 'prophet', 'statistical', 'custom'])
  modelType: string;

  @ApiProperty()
  @ValidateNested()
  @Type(() => AnomalyModelConfigDto)
  configuration: AnomalyModelConfigDto;
}

export class DataContractSchemaDto {
  @ApiProperty()
  @ValidateNested({ each: true })
  @Type(() => Object)
  fields: Array<{
    name: string;
    type: string;
    nullable: boolean;
    description?: string;
    constraints?: string[];
  }>;

  @ApiProperty()
  @IsString()
  version: string;
}

export class DataContractSlaDto {
  @ApiProperty()
  @IsString()
  freshness: string;

  @ApiProperty()
  @IsNumber()
  @Min(0)
  @Max(1)
  availability: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  @Min(0)
  latencyMs?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(1)
  completenessThreshold?: number;
}

export class CreateDataContractDto {
  @ApiProperty()
  @IsUUID()
  producerAssetId: string;

  @ApiProperty()
  @IsUUID()
  consumerAssetId: string;

  @ApiProperty()
  @IsString()
  name: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  description?: string;

  @ApiProperty()
  @ValidateNested()
  @Type(() => DataContractSchemaDto)
  schema: DataContractSchemaDto;

  @ApiPropertyOptional()
  @IsOptional()
  @ValidateNested()
  @Type(() => DataContractSlaDto)
  sla?: DataContractSlaDto;

  @ApiPropertyOptional()
  @IsOptional()
  @ValidateNested()
  @Type(() => Object)
  metadata?: Record<string, any>;
}

export class DashboardLayoutItemDto {
  @ApiProperty()
  @IsString()
  id: string;

  @ApiProperty()
  @IsEnum(['metric_card', 'chart', 'table', 'heatmap', 'lineage_graph', 'incident_list'])
  type: 'metric_card' | 'chart' | 'table' | 'heatmap' | 'lineage_graph' | 'incident_list';

  @ApiProperty()
  @IsString()
  title: string;

  @ApiProperty()
  @ValidateNested()
  @Type(() => Object)
  position: { x: number; y: number; w: number; h: number };

  @ApiProperty()
  @IsObject()
  config: Record<string, any>;

  @ApiPropertyOptional()
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  dataAssetIds?: string[];

  @ApiPropertyOptional()
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  ruleIds?: string[];
}

export class CreateDashboardDto {
  @ApiProperty()
  @IsString()
  name: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  description?: string;

  @ApiProperty()
  @ValidateNested({ each: true })
  @Type(() => DashboardLayoutItemDto)
  layout: DashboardLayoutItemDto[];

  @ApiPropertyOptional()
  @IsOptional()
  @ValidateNested()
  @Type(() => Object)
  filters?: Record<string, any>;

  @ApiPropertyOptional()
  @IsOptional()
  @ValidateNested()
  @Type(() => Object)
  metadata?: Record<string, any>;
}

export class DataAssetQueryDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  search?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsEnum(DataAssetType)
  type?: DataAssetType;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  connectionId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  domain?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  team?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  @Min(1)
  @Max(100)
  limit?: number = 20;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  @Min(0)
  offset?: number = 0;
}

export class QualityCheckQueryDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  dataAssetId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  ruleId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsEnum(CheckStatus)
  status?: CheckStatus;

  @ApiPropertyOptional()
  @IsOptional()
  @IsDate()
  @Type(() => Date)
  from?: Date;

  @ApiPropertyOptional()
  @IsOptional()
  @IsDate()
  @Type(() => Date)
  to?: Date;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  @Min(1)
  @Max(1000)
  limit?: number = 100;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  @Min(0)
  offset?: number = 0;
}

export class LineageQueryDto {
  @ApiProperty()
  @IsUUID()
  assetId: string;

  @ApiProperty()
  @IsEnum(LineageDirection)
  direction: LineageDirection;

  @ApiPropertyOptional()
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(10)
  depth?: number = 3;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  includeColumnMapping?: boolean = false;
}