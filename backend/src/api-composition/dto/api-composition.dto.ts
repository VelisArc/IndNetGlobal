import {
  IsString,
  IsOptional,
  IsEnum,
  IsUUID,
  IsNumber,
  IsBoolean,
  IsObject,
  IsArray,
  ValidateNested,
  Min,
  Max,
  Length,
} from 'class-validator';
import { Type } from 'class-transformer';
import {
  SubgraphStatus,
  CompositionStatus,
  GatewayStatus,
  SchemaChangeType,
  ApiMeshPolicyType,
} from '../entities/api-composition.entity';

export class CreateSubgraphDto {
  @IsString()
  @Length(1, 100)
  name: string;

  @IsOptional()
  @IsString()
  description?: string;

  @IsString()
  @Length(1, 500)
  routingUrl: string;

  @IsOptional()
  @IsString()
  schema?: string;

  @IsOptional()
  @IsObject()
  schemaSDL?: Record<string, any>;

  @IsOptional()
  @IsObject()
  headers?: Record<string, string>;

  @IsOptional()
  @IsObject()
  introspectionHeaders?: Record<string, string>;

  @IsOptional()
  @IsBoolean()
  introspectionEnabled?: boolean;

  @IsOptional()
  @IsNumber()
  @Min(100)
  @Max(60000)
  timeoutMs?: number;

  @IsOptional()
  @IsObject()
  healthCheck?: Record<string, any>;

  @IsOptional()
  @IsObject()
  metadata?: Record<string, any>;

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  tags?: string[];
}

export class UpdateSubgraphDto {
  @IsOptional()
  @IsString()
  @Length(1, 100)
  name?: string;

  @IsOptional()
  @IsString()
  description?: string;

  @IsOptional()
  @IsString()
  @Length(1, 500)
  routingUrl?: string;

  @IsOptional()
  @IsString()
  schema?: string;

  @IsOptional()
  @IsObject()
  schemaSDL?: Record<string, any>;

  @IsOptional()
  @IsEnum(SubgraphStatus)
  status?: SubgraphStatus;

  @IsOptional()
  @IsObject()
  headers?: Record<string, string>;

  @IsOptional()
  @IsObject()
  introspectionHeaders?: Record<string, string>;

  @IsOptional()
  @IsBoolean()
  introspectionEnabled?: boolean;

  @IsOptional()
  @IsNumber()
  @Min(100)
  @Max(60000)
  timeoutMs?: number;

  @IsOptional()
  @IsObject()
  healthCheck?: Record<string, any>;

  @IsOptional()
  @IsObject()
  metadata?: Record<string, any>;

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  tags?: string[];
}

export class SubgraphFilterDto {
  @IsOptional()
  @IsEnum(SubgraphStatus)
  status?: SubgraphStatus;

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  tags?: string[];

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
  sortBy?: string = 'createdAt';

  @IsOptional()
  @IsString()
  sortOrder?: 'ASC' | 'DESC' = 'DESC';
}

export class CreateCompositionDto {
  @IsString()
  @Length(1, 100)
  name: string;

  @IsOptional()
  @IsString()
  description?: string;

  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => Object)
  subgraphConfigs: {
    subgraphId: string;
    config?: Record<string, any>;
    isActive?: boolean;
  }[];

  @IsOptional()
  @IsObject()
  federationConfig?: Record<string, any>;
}

export class UpdateCompositionDto {
  @IsOptional()
  @IsString()
  @Length(1, 100)
  name?: string;

  @IsOptional()
  @IsString()
  description?: string;

  @IsOptional()
  @IsEnum(CompositionStatus)
  status?: CompositionStatus;

  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => Object)
  subgraphConfigs?: {
    subgraphId: string;
    config?: Record<string, any>;
    isActive?: boolean;
  }[];

  @IsOptional()
  @IsObject()
  federationConfig?: Record<string, any>;
}

export class CompositionFilterDto {
  @IsOptional()
  @IsEnum(CompositionStatus)
  status?: CompositionStatus;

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
  sortBy?: string = 'createdAt';

  @IsOptional()
  @IsString()
  sortOrder?: 'ASC' | 'DESC' = 'DESC';
}

export class CreateGatewayDto {
  @IsString()
  @Length(1, 100)
  name: string;

  @IsOptional()
  @IsString()
  description?: string;

  @IsString()
  @Length(1, 100)
  host: string;

  @IsOptional()
  @IsNumber()
  @Min(1)
  @Max(65535)
  port?: number;

  @IsOptional()
  @IsString()
  @Length(1, 100)
  graphqlPath?: string;

  @IsOptional()
  @IsUUID()
  compositionId?: string;

  @IsOptional()
  @IsObject()
  configuration?: Record<string, any>;

  @IsOptional()
  @IsObject()
  cors?: Record<string, any>;

  @IsOptional()
  @IsObject()
  rateLimiting?: Record<string, any>;

  @IsOptional()
  @IsObject()
  authentication?: Record<string, any>;

  @IsOptional()
  @IsObject()
  caching?: Record<string, any>;

  @IsOptional()
  @IsObject()
  observability?: Record<string, any>;

  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => Object)
  customDirectives?: Record<string, any>[];

  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => Object)
  plugins?: Record<string, any>[];
}

export class UpdateGatewayDto {
  @IsOptional()
  @IsString()
  @Length(1, 100)
  name?: string;

  @IsOptional()
  @IsString()
  description?: string;

  @IsOptional()
  @IsString()
  @Length(1, 100)
  host?: string;

  @IsOptional()
  @IsNumber()
  @Min(1)
  @Max(65535)
  port?: number;

  @IsOptional()
  @IsString()
  @Length(1, 100)
  graphqlPath?: string;

  @IsOptional()
  @IsUUID()
  compositionId?: string;

  @IsOptional()
  @IsObject()
  configuration?: Record<string, any>;

  @IsOptional()
  @IsObject()
  cors?: Record<string, any>;

  @IsOptional()
  @IsObject()
  rateLimiting?: Record<string, any>;

  @IsOptional()
  @IsObject()
  authentication?: Record<string, any>;

  @IsOptional()
  @IsObject()
  caching?: Record<string, any>;

  @IsOptional()
  @IsObject()
  observability?: Record<string, any>;

  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => Object)
  customDirectives?: Record<string, any>[];

  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => Object)
  plugins?: Record<string, any>[];
}

export class GatewayFilterDto {
  @IsOptional()
  @IsEnum(GatewayStatus)
  status?: GatewayStatus;

  @IsOptional()
  @IsUUID()
  compositionId?: string;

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
  sortBy?: string = 'createdAt';

  @IsOptional()
  @IsString()
  sortOrder?: 'ASC' | 'DESC' = 'DESC';
}

export class CreatePolicyDto {
  @IsString()
  @Length(1, 100)
  name: string;

  @IsOptional()
  @IsString()
  description?: string;

  @IsEnum(ApiMeshPolicyType)
  policyType: ApiMeshPolicyType;

  @IsObject()
  config: Record<string, any>;

  @IsOptional()
  @IsNumber()
  @Min(0)
  priority?: number;

  @IsOptional()
  @IsBoolean()
  isEnabled?: boolean;

  @IsOptional()
  @IsObject()
  matchConditions?: Record<string, any>;
}

export class UpdatePolicyDto {
  @IsOptional()
  @IsString()
  @Length(1, 100)
  name?: string;

  @IsOptional()
  @IsString()
  description?: string;

  @IsOptional()
  @IsObject()
  config?: Record<string, any>;

  @IsOptional()
  @IsNumber()
  @Min(0)
  priority?: number;

  @IsOptional()
  @IsBoolean()
  isEnabled?: boolean;

  @IsOptional()
  @IsObject()
  matchConditions?: Record<string, any>;
}

export class PolicyFilterDto {
  @IsOptional()
  @IsEnum(ApiMeshPolicyType)
  policyType?: ApiMeshPolicyType;

  @IsOptional()
  @IsBoolean()
  isEnabled?: boolean;

  @IsOptional()
  @IsNumber()
  @Min(1)
  page?: number = 1;

  @IsOptional()
  @IsNumber()
  @Min(1)
  @Max(100)
  limit?: number = 20;
}

export class CreateRouteDto {
  @IsString()
  @Length(1, 255)
  path: string;

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  methods?: string[];

  @IsOptional()
  @IsUUID()
  subgraphId?: string;

  @IsOptional()
  @IsObject()
  upstreamConfig?: Record<string, any>;

  @IsOptional()
  @IsObject()
  transformation?: Record<string, any>;

  @IsOptional()
  @IsBoolean()
  isActive?: boolean;

  @IsOptional()
  @IsNumber()
  @Min(0)
  priority?: number;
}

export class UpdateRouteDto {
  @IsOptional()
  @IsString()
  @Length(1, 255)
  path?: string;

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  methods?: string[];

  @IsOptional()
  @IsUUID()
  subgraphId?: string;

  @IsOptional()
  @IsObject()
  upstreamConfig?: Record<string, any>;

  @IsOptional()
  @IsObject()
  transformation?: Record<string, any>;

  @IsOptional()
  @IsBoolean()
  isActive?: boolean;

  @IsOptional()
  @IsNumber()
  @Min(0)
  priority?: number;
}

export class SchemaChangeFilterDto {
  @IsOptional()
  @IsUUID()
  subgraphId?: string;

  @IsOptional()
  @IsUUID()
  compositionId?: string;

  @IsOptional()
  @IsEnum(SchemaChangeType)
  changeType?: SchemaChangeType;

  @IsOptional()
  @IsBoolean()
  isBreaking?: boolean;

  @IsOptional()
  @Type(() => Date)
  startDate?: Date;

  @IsOptional()
  @Type(() => Date)
  endDate?: Date;

  @IsOptional()
  @IsNumber()
  @Min(1)
  page?: number = 1;

  @IsOptional()
  @IsNumber()
  @Min(1)
  @Max(100)
  limit?: number = 50;
}

export class AnalyticsFilterDto {
  @IsOptional()
  @Type(() => Date)
  startDate?: Date;

  @IsOptional()
  @Type(() => Date)
  endDate?: Date;

  @IsOptional()
  @IsUUID()
  gatewayId?: string;
}

export class CreateDocumentationDto {
  @IsString()
  @Length(1, 255)
  title: string;

  @IsOptional()
  @IsString()
  description?: string;

  @IsOptional()
  @IsUUID()
  subgraphId?: string;

  @IsOptional()
  @IsUUID()
  compositionId?: string;

  @IsObject()
  content: Record<string, any>;

  @IsOptional()
  @IsString()
  @Length(1, 50)
  version?: string;

  @IsOptional()
  @IsBoolean()
  isPublic?: boolean;
}

export class SubgraphResultDto {
  id: string;
  name: string;
  description?: string;
  routingUrl: string;
  status: SubgraphStatus;
  schemaVersion: number;
  lastHealthCheck?: Date;
  lastSchemaUpdate?: Date;
  tags?: string[];
  createdAt: Date;
}

export class CompositionResultDto {
  id: string;
  name: string;
  status: CompositionStatus;
  version: number;
  subgraphsCount: number;
  composedAt?: Date;
  publishedAt?: Date;
  createdAt: Date;
}

export class GatewayResultDto {
  id: string;
  name: string;
  host: string;
  port: number;
  status: GatewayStatus;
  compositionId?: string;
  createdAt: Date;
}

export class SchemaChangeResultDto {
  id: string;
  subgraphId: string;
  subgraphName: string;
  changeType: SchemaChangeType;
  typeName: string;
  fieldName?: string;
  isBreaking: boolean;
  detectedAt: Date;
}