import {
  IsString,
  IsOptional,
  IsEnum,
  IsObject,
  ValidateNested,
  IsArray,
  IsBoolean,
  IsNumber,
  IsUUID,
  Min,
  Max,
} from 'class-validator';
import { Type } from 'class-transformer';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  DataSourceType,
  DataSourceStatus,
  AuthenticationType,
} from '../entities/data-source.entity';

export class DataSourceConnectionConfigDto {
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
  schema?: string;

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
  sslConfig?: { ca?: string; cert?: string; key?: string };

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  connectionString?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  @Min(1)
  @Max(100)
  poolSize?: number;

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
  @IsString()
  baseUrl?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  headers?: Record<string, string>;

  @ApiPropertyOptional()
  @IsOptional()
  @ValidateNested()
  @Type(() => Object)
  auth?: {
    type: AuthenticationType;
    config: Record<string, any>;
  };

  @ApiPropertyOptional()
  @IsOptional()
  @ValidateNested()
  @Type(() => Object)
  pagination?: {
    type: 'offset' | 'cursor' | 'page' | 'link';
    config: Record<string, any>;
  };

  @ApiPropertyOptional()
  @IsOptional()
  @ValidateNested()
  @Type(() => Object)
  rateLimit?: {
    requestsPerSecond: number;
    burst?: number;
  };

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  path?: string;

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
  @IsObject()
  formatOptions?: Record<string, any>;
}

export class DataSourceSchemaDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => Object)
  tables?: Array<{
    name: string;
    columns: Array<{
      name: string;
      type: string;
      nullable: boolean;
      primaryKey: boolean;
      description?: string;
    }>;
    primaryKeys?: string[];
    foreignKeys?: Array<{
      column: string;
      referencedTable: string;
      referencedColumn: string;
    }>;
    indexes?: Array<{
      name: string;
      columns: string[];
      unique: boolean;
    }>;
    rowCount?: number;
    sizeBytes?: number;
  }>;

  @ApiPropertyOptional()
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => Object)
  views?: Array<{
    name: string;
    definition: string;
    columns: Array<{ name: string; type: string }>;
  }>;

  @ApiPropertyOptional()
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => Object)
  procedures?: Array<{
    name: string;
    parameters: Array<{ name: string; type: string; mode: 'IN' | 'OUT' | 'INOUT' }>;
  }>;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  lastRefreshedAt?: Date;
}

export class DataSourceCapabilitiesDto {
  @ApiProperty()
  @IsBoolean()
  read: boolean;

  @ApiProperty()
  @IsBoolean()
  write: boolean;

  @ApiProperty()
  @IsBoolean()
  streaming: boolean;

  @ApiProperty()
  @IsBoolean()
  transactions: boolean;

  @ApiProperty()
  @IsBoolean()
  ddl: boolean;

  @ApiProperty()
  @IsBoolean()
  storedProcedures: boolean;

  @ApiProperty()
  @IsBoolean()
  materializedViews: boolean;

  @ApiProperty()
  @IsBoolean()
  partitioning: boolean;

  @ApiProperty()
  @IsBoolean()
  clustering: boolean;

  @ApiProperty()
  @IsBoolean()
  fullTextSearch: boolean;

  @ApiProperty()
  @IsBoolean()
  geospatial: boolean;

  @ApiProperty()
  @IsBoolean()
  jsonSupport: boolean;

  @ApiProperty()
  @IsBoolean()
  arraySupport: boolean;
}

export class DataSourcePerformanceDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  avgQueryTimeMs?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  maxQueryTimeMs?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  queriesPerSecond?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  concurrentConnections?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  cacheHitRatio?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  lastBenchmarkAt?: Date;
}

export class DataSourceMonitoringDto {
  @ApiProperty()
  @IsBoolean()
  enabled: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  @Min(1000)
  healthCheckInterval?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @ValidateNested()
  @Type(() => Object)
  alertThresholds?: {
    queryTimeMs?: number;
    errorRate?: number;
    connectionUsage?: number;
  };

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  lastHealthCheckAt?: Date;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  lastHealthStatus?: 'healthy' | 'degraded' | 'unhealthy';
}

export class DataSourceAccessControlDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  roles?: string[];

  @ApiPropertyOptional()
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  users?: string[];

  @ApiPropertyOptional()
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  teams?: string[];

  @ApiPropertyOptional()
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  allowedOperations?: string[];

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  rowLevelSecurity?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  columnMasking?: Record<string, string>;
}

export class DataSourceMetadataDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  tags?: string[];

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  category?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  owner?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  documentation?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  relatedDataSources?: string[];

  @ApiPropertyOptional({ enum: ['public', 'internal', 'confidential', 'restricted'] })
  @IsOptional()
  @IsString()
  dataClassification?: 'public' | 'internal' | 'confidential' | 'restricted';

  @ApiPropertyOptional()
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  complianceTags?: string[];
}

export class CreateDataSourceDto {
  @ApiProperty()
  @IsString()
  name: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  description?: string;

  @ApiProperty({ enum: DataSourceType })
  @IsEnum(DataSourceType)
  type: DataSourceType;

  @ApiPropertyOptional({ enum: DataSourceStatus })
  @IsOptional()
  @IsEnum(DataSourceStatus)
  status?: DataSourceStatus;

  @ApiPropertyOptional()
  @IsOptional()
  @ValidateNested()
  @Type(() => DataSourceConnectionConfigDto)
  connectionConfig?: DataSourceConnectionConfigDto;

  @ApiPropertyOptional()
  @IsOptional()
  @ValidateNested()
  @Type(() => DataSourceSchemaDto)
  schema?: DataSourceSchemaDto;

  @ApiPropertyOptional()
  @IsOptional()
  @ValidateNested()
  @Type(() => DataSourceCapabilitiesDto)
  capabilities?: DataSourceCapabilitiesDto;

  @ApiPropertyOptional()
  @IsOptional()
  @ValidateNested()
  @Type(() => DataSourcePerformanceDto)
  performance?: DataSourcePerformanceDto;

  @ApiPropertyOptional()
  @IsOptional()
  @ValidateNested()
  @Type(() => DataSourceMonitoringDto)
  monitoring?: DataSourceMonitoringDto;

  @ApiPropertyOptional()
  @IsOptional()
  @ValidateNested()
  @Type(() => DataSourceAccessControlDto)
  accessControl?: DataSourceAccessControlDto;

  @ApiPropertyOptional()
  @IsOptional()
  @ValidateNested()
  @Type(() => DataSourceMetadataDto)
  metadata?: DataSourceMetadataDto;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  isSystem?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  allowQueryBuilder?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  readOnly?: boolean;
}

export class UpdateDataSourceDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  name?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  description?: string;

  @ApiPropertyOptional({ enum: DataSourceType })
  @IsOptional()
  @IsEnum(DataSourceType)
  type?: DataSourceType;

  @ApiPropertyOptional({ enum: DataSourceStatus })
  @IsOptional()
  @IsEnum(DataSourceStatus)
  status?: DataSourceStatus;

  @ApiPropertyOptional()
  @IsOptional()
  @ValidateNested()
  @Type(() => DataSourceConnectionConfigDto)
  connectionConfig?: DataSourceConnectionConfigDto;

  @ApiPropertyOptional()
  @IsOptional()
  @ValidateNested()
  @Type(() => DataSourceSchemaDto)
  schema?: DataSourceSchemaDto;

  @ApiPropertyOptional()
  @IsOptional()
  @ValidateNested()
  @Type(() => DataSourceCapabilitiesDto)
  capabilities?: DataSourceCapabilitiesDto;

  @ApiPropertyOptional()
  @IsOptional()
  @ValidateNested()
  @Type(() => DataSourcePerformanceDto)
  performance?: DataSourcePerformanceDto;

  @ApiPropertyOptional()
  @IsOptional()
  @ValidateNested()
  @Type(() => DataSourceMonitoringDto)
  monitoring?: DataSourceMonitoringDto;

  @ApiPropertyOptional()
  @IsOptional()
  @ValidateNested()
  @Type(() => DataSourceAccessControlDto)
  accessControl?: DataSourceAccessControlDto;

  @ApiPropertyOptional()
  @IsOptional()
  @ValidateNested()
  @Type(() => DataSourceMetadataDto)
  metadata?: DataSourceMetadataDto;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  allowQueryBuilder?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  readOnly?: boolean;
}

export class TestConnectionDto {
  @ApiProperty()
  @ValidateNested()
  @Type(() => DataSourceConnectionConfigDto)
  connectionConfig: DataSourceConnectionConfigDto;
}

export class TestDataSourceDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  config?: Record<string, any>;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  credentials?: Record<string, any>;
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

  @ApiPropertyOptional({ enum: DataSourceStatus })
  @IsOptional()
  @IsEnum(DataSourceStatus)
  status?: DataSourceStatus;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  createdById?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  isSystem?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  tags?: string[];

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
