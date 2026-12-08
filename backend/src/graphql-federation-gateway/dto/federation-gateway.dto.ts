import {
  IsString,
  IsOptional,
  IsEnum,
  IsUUID,
  IsObject,
  ValidateNested,
  IsArray,
  IsNumber,
  Min,
  Max,
  IsBoolean,
  IsUrl,
  IsInt,
} from 'class-validator';
import { Type } from 'class-transformer';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  GatewayStatus,
  GatewayType,
} from '../entities/federation-gateway.entity';

export class GatewayConfigurationDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  supergraphSdl?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  introspection?: boolean = true;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  playground?: boolean = true;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  cors?: {
    origin: string | string[];
    credentials: boolean;
  };

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  rateLimiting?: {
    enabled: boolean;
    points: number;
    duration: number;
    blockDuration?: number;
  };

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  cache?: {
    enabled: boolean;
    ttl?: number;
    maxSize?: number;
  };

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  compression?: boolean = true;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  persistedQueries?: {
    enabled: boolean;
    ttl?: number;
  };

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  telemetry?: {
    enabled: boolean;
    samplingRate?: number;
    endpoint?: string;
  };
}

export class GatewayMetadataDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  version?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  environment?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  region?: string;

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
  @IsUrl()
  documentationUrl?: string;
}

export class GatewayHealthCheckDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  enabled?: boolean = true;

  @ApiPropertyOptional()
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(300)
  intervalSeconds?: number = 30;

  @ApiPropertyOptional()
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(60)
  timeoutSeconds?: number = 10;

  @ApiPropertyOptional()
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(10)
  healthyThreshold?: number = 2;

  @ApiPropertyOptional()
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(10)
  unhealthyThreshold?: number = 3;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  path?: string = '/health';
}

export class CreateGatewayDto {
  @ApiProperty()
  @IsString()
  name: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  description?: string;

  @ApiProperty({ enum: GatewayType })
  @IsEnum(GatewayType)
  type: GatewayType;

  @ApiProperty()
  @IsUrl()
  endpoint: string;

  @ApiPropertyOptional()
  @IsOptional()
  @ValidateNested()
  @Type(() => GatewayConfigurationDto)
  configuration?: GatewayConfigurationDto;

  @ApiPropertyOptional()
  @IsOptional()
  @ValidateNested()
  @Type(() => GatewayMetadataDto)
  metadata?: GatewayMetadataDto;

  @ApiPropertyOptional()
  @IsOptional()
  @ValidateNested()
  @Type(() => GatewayHealthCheckDto)
  healthCheck?: GatewayHealthCheckDto;
}

export class UpdateGatewayDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  name?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  description?: string;

  @ApiPropertyOptional({ enum: GatewayType })
  @IsOptional()
  @IsEnum(GatewayType)
  type?: GatewayType;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUrl()
  endpoint?: string;

  @ApiPropertyOptional({ enum: GatewayStatus })
  @IsOptional()
  @IsEnum(GatewayStatus)
  status?: GatewayStatus;

  @ApiPropertyOptional()
  @IsOptional()
  @ValidateNested()
  @Type(() => GatewayConfigurationDto)
  configuration?: GatewayConfigurationDto;

  @ApiPropertyOptional()
  @IsOptional()
  @ValidateNested()
  @Type(() => GatewayMetadataDto)
  metadata?: GatewayMetadataDto;

  @ApiPropertyOptional()
  @IsOptional()
  @ValidateNested()
  @Type(() => GatewayHealthCheckDto)
  healthCheck?: GatewayHealthCheckDto;
}

export class GatewayQueryDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  search?: string;

  @ApiPropertyOptional({ enum: GatewayStatus })
  @IsOptional()
  @IsEnum(GatewayStatus)
  status?: GatewayStatus;

  @ApiPropertyOptional({ enum: GatewayType })
  @IsOptional()
  @IsEnum(GatewayType)
  type?: GatewayType;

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

export class SubgraphConfigurationDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  headers?: Record<string, string>;

  @ApiPropertyOptional()
  @IsOptional()
  @IsInt()
  @Min(100)
  @Max(300000)
  timeoutMs?: number = 30000;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  retryPolicy?: {
    maxRetries: number;
    backoffMs: number;
  };

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  circuitBreaker?: {
    enabled: boolean;
    threshold: number;
    timeoutMs: number;
  };

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  batching?: {
    enabled: boolean;
    maxBatchSize?: number;
    maxWaitMs?: number;
  };
}

export class SubgraphMetadataDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  version?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  team?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUrl()
  repository?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUrl()
  documentationUrl?: string;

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

export class CreateSubgraphDto {
  @ApiProperty()
  @IsUUID()
  gatewayId: string;

  @ApiProperty()
  @IsString()
  name: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  description?: string;

  @ApiProperty()
  @IsUrl()
  routingUrl: string;

  @ApiProperty()
  @IsString()
  schemaSdl: string;

  @ApiPropertyOptional()
  @IsOptional()
  @ValidateNested()
  @Type(() => SubgraphConfigurationDto)
  configuration?: SubgraphConfigurationDto;

  @ApiPropertyOptional()
  @IsOptional()
  @ValidateNested()
  @Type(() => SubgraphMetadataDto)
  metadata?: SubgraphMetadataDto;
}

export class UpdateSubgraphDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  name?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  description?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUrl()
  routingUrl?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  schemaSdl?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsEnum(['active', 'inactive', 'degraded', 'composing'])
  status?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @ValidateNested()
  @Type(() => SubgraphConfigurationDto)
  configuration?: SubgraphConfigurationDto;

  @ApiPropertyOptional()
  @IsOptional()
  @ValidateNested()
  @Type(() => SubgraphMetadataDto)
  metadata?: SubgraphMetadataDto;
}

export class PolicyConfigurationDto {
  @ApiProperty()
  @IsObject()
  configuration: Record<string, any>;
}

export class PolicyMatchConditionsDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  operations?: string[];

  @ApiPropertyOptional()
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  types?: string[];

  @ApiPropertyOptional()
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  fields?: string[];

  @ApiPropertyOptional()
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  roles?: string[];

  @ApiPropertyOptional()
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  clients?: string[];

  @ApiPropertyOptional()
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  ipRanges?: string[];
}

export class PolicyMetadataDto {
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
  @IsUrl()
  documentationUrl?: string;
}

export class CreatePolicyDto {
  @ApiProperty()
  @IsUUID()
  gatewayId: string;

  @ApiProperty()
  @IsString()
  name: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  description?: string;

  @ApiProperty()
  @IsString()
  type: string;

  @ApiProperty()
  @ValidateNested()
  @Type(() => PolicyConfigurationDto)
  configuration: PolicyConfigurationDto;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  enabled?: boolean = true;

  @ApiPropertyOptional()
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(1000)
  priority?: number = 0;

  @ApiPropertyOptional()
  @IsOptional()
  @ValidateNested()
  @Type(() => PolicyMatchConditionsDto)
  matchConditions?: PolicyMatchConditionsDto;

  @ApiPropertyOptional()
  @IsOptional()
  @ValidateNested()
  @Type(() => PolicyMetadataDto)
  metadata?: PolicyMetadataDto;
}

export class UpdatePolicyDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  name?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  description?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @ValidateNested()
  @Type(() => PolicyConfigurationDto)
  configuration?: PolicyConfigurationDto;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  enabled?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(1000)
  priority?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @ValidateNested()
  @Type(() => PolicyMatchConditionsDto)
  matchConditions?: PolicyMatchConditionsDto;

  @ApiPropertyOptional()
  @IsOptional()
  @ValidateNested()
  @Type(() => PolicyMetadataDto)
  metadata?: PolicyMetadataDto;
}

export class CompositionRequestDto {
  @ApiProperty()
  @IsUUID()
  gatewayId: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  dryRun?: boolean = false;

  @ApiPropertyOptional()
  @IsOptional()
  @IsArray()
  @IsUUID('4', { each: true })
  subgraphIds?: string[];
}

export class CompositionResultDto {
  @ApiProperty()
  success: boolean;

  @ApiPropertyOptional()
  supergraphSdl?: string;

  @ApiPropertyOptional()
  errors?: Array<{
    message: string;
    subgraph?: string;
    locations?: Array<{ line: number; column: number }>;
  }>;

  @ApiPropertyOptional()
  warnings?: Array<{
    message: string;
    subgraph?: string;
  }>;

  @ApiPropertyOptional()
  compositionTimeMs?: number;
}

export class QueryExecutionDto {
  @ApiProperty()
  @IsUUID()
  gatewayId: string;

  @ApiProperty()
  @IsString()
  query: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  variables?: Record<string, any>;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  operationName?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  context?: Record<string, any>;
}

export class QueryExecutionResultDto {
  @ApiProperty()
  data?: Record<string, any>;

  @ApiPropertyOptional()
  errors?: Array<{
    message: string;
    locations?: Array<{ line: number; column: number }>;
    path?: (string | number)[];
    extensions?: Record<string, any>;
  }>;

  @ApiProperty()
  extensions?: Record<string, any>;
}