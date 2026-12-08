import {
  IsString,
  IsOptional,
  IsEnum,
  IsUUID,
  IsObject,
  ValidateNested,
  IsArray,
  IsNumber,
  IsInt,
  Min,
  Max,
  IsBoolean,
  IsDate,
  IsUrl,
} from 'class-validator';
import { Type } from 'class-transformer';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  ProcessModelType,
  ProcessModelStatus,
  EventLogStatus,
  ConformanceStatus,
} from '../entities/process-mining.entity';

export class EventLogSchemaDto {
  @ApiProperty()
  @IsString()
  caseIdColumn: string;

  @ApiProperty()
  @IsString()
  activityColumn: string;

  @ApiProperty()
  @IsString()
  timestampColumn: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  resourceColumn?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  lifecycleColumn?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  additionalColumns?: string[];
}

export class EventLogMetadataDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  uploadedBy?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  fileName?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  fileSize?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsEnum(['csv', 'xes', 'json', 'parquet'])
  format?: 'csv' | 'xes' | 'json' | 'parquet';

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  delimiter?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  encoding?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  tags?: string[];

  @ApiPropertyOptional()
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  complianceLabels?: string[];
}

export class CreateEventLogDto {
  @ApiProperty()
  @IsString()
  name: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  description?: string;

  @ApiProperty()
  @IsString()
  sourceSystem: string;

  @ApiProperty()
  @IsString()
  processName: string;

  @ApiProperty()
  @ValidateNested()
  @Type(() => EventLogSchemaDto)
  schema: EventLogSchemaDto;

  @ApiPropertyOptional()
  @IsOptional()
  @ValidateNested()
  @Type(() => EventLogMetadataDto)
  metadata?: EventLogMetadataDto;
}

export class UpdateEventLogDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  name?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  description?: string;

  @ApiPropertyOptional({ enum: EventLogStatus })
  @IsOptional()
  @IsEnum(EventLogStatus)
  status?: EventLogStatus;

  @ApiPropertyOptional()
  @IsOptional()
  @ValidateNested()
  @Type(() => EventLogMetadataDto)
  metadata?: EventLogMetadataDto;
}

export class EventLogQueryDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  search?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  sourceSystem?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  processName?: string;

  @ApiPropertyOptional({ enum: EventLogStatus })
  @IsOptional()
  @IsEnum(EventLogStatus)
  status?: EventLogStatus;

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

export class ProcessModelDiscoveryParametersDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(1)
  noiseThreshold?: number = 0.01;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(1)
  frequencyThreshold?: number = 0.01;

  @ApiPropertyOptional()
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  activityFilter?: string[];

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  caseFilter?: Record<string, any>;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  algorithmSpecific?: Record<string, any>;
}

export class ProcessModelMetadataDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  discoveredBy?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  algorithm?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  algorithmVersion?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  tags?: string[];

  @ApiPropertyOptional()
  @IsOptional()
  @IsUrl()
  documentationUrl?: string;
}

export class CreateProcessModelDto {
  @ApiProperty()
  @IsUUID()
  eventLogId: string;

  @ApiProperty()
  @IsString()
  name: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  description?: string;

  @ApiProperty({ enum: ProcessModelType })
  @IsEnum(ProcessModelType)
  type: ProcessModelType;

  @ApiPropertyOptional()
  @IsOptional()
  @ValidateNested()
  @Type(() => ProcessModelDiscoveryParametersDto)
  discoveryParameters?: ProcessModelDiscoveryParametersDto;

  @ApiPropertyOptional()
  @IsOptional()
  @ValidateNested()
  @Type(() => ProcessModelMetadataDto)
  metadata?: ProcessModelMetadataDto;
}

export class UpdateProcessModelDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  name?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  description?: string;

  @ApiPropertyOptional({ enum: ProcessModelType })
  @IsOptional()
  @IsEnum(ProcessModelType)
  type?: ProcessModelType;

  @ApiPropertyOptional({ enum: ProcessModelStatus })
  @IsOptional()
  @IsEnum(ProcessModelStatus)
  status?: ProcessModelStatus;

  @ApiPropertyOptional()
  @IsOptional()
  @ValidateNested()
  @Type(() => ProcessModelDiscoveryParametersDto)
  discoveryParameters?: ProcessModelDiscoveryParametersDto;

  @ApiPropertyOptional()
  @IsOptional()
  @ValidateNested()
  @Type(() => ProcessModelMetadataDto)
  metadata?: ProcessModelMetadataDto;
}

export class ConformanceCheckConfigurationDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsEnum(['token_replay', 'alignment', 'heuristic'])
  alignmentAlgorithm?: 'token_replay' | 'alignment' | 'heuristic' = 'alignment';

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  costModel?: Record<string, number>;

  @ApiPropertyOptional()
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(10000)
  maxAlignments?: number = 1000;

  @ApiPropertyOptional()
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(3600)
  timeoutSeconds?: number = 300;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  caseFilter?: Record<string, any>;
}

export class CreateConformanceCheckDto {
  @ApiProperty()
  @IsUUID()
  eventLogId: string;

  @ApiProperty()
  @IsUUID()
  processModelId: string;

  @ApiPropertyOptional()
  @IsOptional()
  @ValidateNested()
  @Type(() => ConformanceCheckConfigurationDto)
  configuration?: ConformanceCheckConfigurationDto;
}

export class SimulationParametersDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(1000000)
  numCases?: number = 1000;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  @Min(1)
  duration?: number; // simulation time in hours

  @ApiPropertyOptional()
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => Object)
  resourcePools?: Array<{
    name: string;
    capacity: number;
    costPerHour?: number;
    schedule?: {
      type: 'fixed' | 'shift' | 'calendar';
      config: Record<string, any>;
    };
  }>;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  arrivalRate?: {
    type: 'constant' | 'poisson' | 'distribution';
    config: Record<string, any>;
  };

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  processingTimes?: Record<string, {
    type: 'constant' | 'normal' | 'exponential' | 'uniform' | 'distribution';
    config: Record<string, any>;
  }>;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  routingProbabilities?: Record<string, Record<string, number>>;

  @ApiPropertyOptional()
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => Object)
  whatIfChanges?: Array<{
    type: 'add_resource' | 'remove_resource' | 'change_capacity' | 'change_processing_time' | 'add_activity' | 'remove_activity' | 'change_routing';
    config: Record<string, any>;
  }>;
}

export class CreateSimulationDto {
  @ApiProperty()
  @IsUUID()
  processModelId: string;

  @ApiProperty()
  @IsString()
  name: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  description?: string;

  @ApiProperty()
  @IsEnum(['monte_carlo', 'discrete_event', 'what_if', 'optimization'])
  simulationType: string;

  @ApiProperty()
  @ValidateNested()
  @Type(() => SimulationParametersDto)
  parameters: SimulationParametersDto;
}

export class ProcessAnalyticsConfigurationDto {
  @ApiProperty()
  @IsObject()
  configuration: Record<string, any>;
}

export class CreateProcessAnalyticsDto {
  @ApiProperty()
  @IsUUID()
  eventLogId: string;

  @ApiProperty()
  @IsEnum([
    'performance',
    'bottleneck',
    'rework',
    'compliance',
    'resource',
    'variant',
    'social_network',
    'decision_point',
    'predictive',
    'root_cause',
  ])
  analysisType: string;

  @ApiProperty()
  @IsString()
  name: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  description?: string;

  @ApiProperty()
  @ValidateNested()
  @Type(() => ProcessAnalyticsConfigurationDto)
  configuration: ProcessAnalyticsConfigurationDto;
}

export class ProcessQueryDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  caseId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  activities?: string[];

  @ApiPropertyOptional()
  @IsOptional()
  @IsDate()
  @Type(() => Date)
  startDate?: Date;

  @ApiPropertyOptional()
  @IsOptional()
  @IsDate()
  @Type(() => Date)
  endDate?: Date;

  @ApiPropertyOptional()
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  resources?: string[];

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  attributes?: Record<string, any>;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  @Min(1)
  @Max(10000)
  limit?: number = 100;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  @Min(0)
  offset?: number = 0;
}

export class VariantAnalysisDto {
  @ApiProperty()
  @IsArray()
  @IsString({ each: true })
  activities: string[];

  @ApiProperty()
  @IsNumber()
  frequency: number;

  @ApiProperty()
  @IsNumber()
  percentage: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  avgDuration?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  medianDuration?: number;
}