import {
  IsString,
  IsOptional,
  IsObject,
  IsArray,
  IsEnum,
  IsUUID,
  IsBoolean,
  IsInt,
  Min,
  Max,
  ValidateNested,
  Type,
} from 'class-validator';
import { Type as TransformType } from 'class-transformer';
import { ApiSpecStatus, ApiEndpointStatus, ApiKeyStatus, ConsoleSessionStatus } from '../entities';

export class CreateApiSpecificationDto {
  @IsString()
  name: string;

  @IsString()
  description: string;

  @IsOptional()
  @IsString()
  version?: string;

  @IsObject()
  openApiSpec: Record<string, any>;

  @IsOptional()
  @IsString()
  specUrl?: string;

  @IsOptional()
  @IsString()
  specFormat?: string;

  @IsOptional()
  @IsObject()
  tags?: Record<string, any>;

  @IsOptional()
  @IsObject()
  metadata?: Record<string, any>;
}

export class UpdateApiSpecificationDto {
  @IsOptional()
  @IsString()
  name?: string;

  @IsOptional()
  @IsString()
  description?: string;

  @IsOptional()
  @IsEnum(ApiSpecStatus)
  status?: ApiSpecStatus;

  @IsOptional()
  @IsString()
  version?: string;

  @IsOptional()
  @IsObject()
  openApiSpec?: Record<string, any>;

  @IsOptional()
  @IsObject()
  metadata?: Record<string, any>;
}

export class ApiSpecificationResponseDto {
  id: string;
  organizationId: string;
  specId: string;
  name: string;
  description: string;
  version?: string;
  status: ApiSpecStatus;
  specUrl?: string;
  specFormat?: string;
  totalEndpoints: number;
  totalOperations: number;
  publishedAt?: Date;
  deprecatedAt?: Date;
  createdAt: Date;
  updatedAt: Date;
}

export class ListApiSpecificationsDto {
  @IsOptional()
  @IsString()
  status?: ApiSpecStatus;

  @IsOptional()
  @IsString()
  search?: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page?: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  limit?: number;
}

export class CreateApiEndpointDto {
  @IsString()
  path: string;

  @IsString()
  method: string;

  @IsString()
  summary: string;

  @IsOptional()
  @IsString()
  description?: string;

  @IsOptional()
  @IsObject()
  parameters?: Record<string, any>;

  @IsOptional()
  @IsObject()
  requestBody?: Record<string, any>;

  @IsOptional()
  @IsObject()
  responses?: Record<string, any>;

  @IsOptional()
  @IsObject()
  security?: Record<string, any>;

  @IsOptional()
  @IsObject()
  tags?: Record<string, any>;

  @IsOptional()
  @IsObject()
  codeSamples?: Record<string, any>;
}

export class ApiEndpointResponseDto {
  id: string;
  organizationId: string;
  specificationId: string;
  endpointId: string;
  path: string;
  method: string;
  summary: string;
  description?: string;
  status: ApiEndpointStatus;
  createdAt: Date;
  updatedAt: Date;
}

export class CreateApiDeveloperKeyDto {
  @IsString()
  developerName: string;

  @IsString()
  developerEmail: string;

  @IsOptional()
  @IsString()
  developerOrganization?: string;

  @IsOptional()
  @IsString()
  description?: string;

  @IsOptional()
  @IsArray()
  scopes?: string[];

  @IsOptional()
  @IsObject()
  rateLimit?: Record<string, any>;

  @IsOptional()
  @IsArray()
  allowedEndpoints?: string[];

  @IsOptional()
  @IsString()
  expiresAt?: string;
}

export class ApiDeveloperKeyResponseDto {
  id: string;
  organizationId: string;
  keyId: string;
  apiKeyPrefix: string;
  developerName: string;
  developerEmail: string;
  developerOrganization?: string;
  description?: string;
  status: ApiKeyStatus;
  scopes: string[];
  totalRequests: number;
  lastUsedAt?: Date;
  createdAt: Date;
  expiresAt?: string;
}

export class CreateApiConsoleSessionDto {
  @IsString()
  sessionName: string;

  @IsOptional()
  @IsString()
  description?: string;

  @IsOptional()
  @IsUUID()
  developerKeyId?: string;

  @IsOptional()
  @IsObject()
  environment?: Record<string, any>;

  @IsOptional()
  @IsObject()
  variables?: Record<string, any>;
}

export class ApiConsoleSessionResponseDto {
  id: string;
  organizationId: string;
  sessionId: string;
  sessionName: string;
  description?: string;
  developerKeyId?: string;
  status: ConsoleSessionStatus;
  totalRequests: number;
  lastActivityAt?: Date;
  createdAt: Date;
  updatedAt: Date;
}

export class ExecuteConsoleRequestDto {
  @IsString()
  sessionId: string;

  @IsString()
  method: string;

  @IsString()
  path: string;

  @IsOptional()
  @IsObject()
  headers?: Record<string, any>;

  @IsOptional()
  @IsObject()
  queryParams?: Record<string, any>;

  @IsOptional()
  @IsObject()
  requestBody?: Record<string, any>;

  @IsOptional()
  @IsObject()
  variables?: Record<string, any>;
}

export class ConsoleExecutionResultDto {
  requestId: string;
  sessionId: string;
  method: string;
  path: string;
  statusCode: number;
  responseBody: Record<string, any>;
  responseHeaders: Record<string, any>;
  durationMs: number;
  timestamp: Date;
  success: boolean;
  error?: string;
}

export class ApiPortalStatsDto {
  totalSpecifications: number;
  publishedSpecifications: number;
  draftSpecifications: number;
  deprecatedSpecifications: number;
  totalEndpoints: number;
  activeEndpoints: number;
  deprecatedEndpoints: number;
  totalDeveloperKeys: number;
  activeDeveloperKeys: number;
  revokedDeveloperKeys: number;
  totalConsoleSessions: number;
  activeConsoleSessions: number;
  totalRequests: number;
  specificationsByStatus: Record<ApiSpecStatus, number>;
  endpointsByMethod: Record<string, number>;
  recentSpecifications: ApiSpecificationResponseDto[];
  recentKeys: ApiDeveloperKeyResponseDto[];
}
