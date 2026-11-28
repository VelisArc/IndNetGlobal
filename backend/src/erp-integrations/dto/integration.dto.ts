import {
  IsString,
  IsOptional,
  IsEnum,
  IsUrl,
  IsObject,
  ValidateNested,
  IsUUID,
  IsNumber,
  IsArray,
} from 'class-validator';

import { Type } from 'class-transformer';
import { ErpType, ErpIntegrationStatus } from '../entities/erp-integration.entity';

export class CreateIntegrationDto {
  @IsString()
  name: string;

  @IsOptional()
  @IsString()
  description?: string;

  @IsEnum(ErpType)
  erpType: ErpType;

  @IsOptional()
  @IsString()
  erpVersion?: string;

  @IsUrl()
  baseUrl: string;

  @IsOptional()
  @IsString()
  apiVersion?: string;

  @IsObject()
  @ValidateNested()
  @Type(() => AuthConfigDto)
  authConfig: AuthConfigDto;

  @IsOptional()
  @IsObject()
  @ValidateNested()
  @Type(() => ConnectionConfigDto)
  connectionConfig?: ConnectionConfigDto;

  @IsObject()
  @ValidateNested()
  @Type(() => SyncConfigDto)
  syncConfig: SyncConfigDto;
}

export class AuthConfigDto {
  @IsEnum(['oauth2', 'basic', 'api_key', 'certificate', 'custom'])
  type: 'oauth2' | 'basic' | 'api_key' | 'certificate' | 'custom';

  @IsOptional()
  @IsString()
  clientId?: string;

  @IsOptional()
  @IsString()
  clientSecret?: string;

  @IsOptional()
  @IsUrl()
  tokenUrl?: string;

  @IsOptional()
  @IsString()
  scope?: string;

  @IsOptional()
  @IsString()
  username?: string;

  @IsOptional()
  @IsString()
  password?: string;

  @IsOptional()
  @IsString()
  apiKey?: string;

  @IsOptional()
  @IsString()
  certificatePath?: string;

  @IsOptional()
  @IsString()
  certificatePassword?: string;

  @IsOptional()
  @IsObject()
  customHeaders?: Record<string, string>;
}

export class ConnectionConfigDto {
  @IsOptional()
  @IsNumber()
  timeout?: number;

  @IsOptional()
  @IsNumber()
  retryAttempts?: number;

  @IsOptional()
  @IsNumber()
  retryDelay?: number;

  @IsOptional()
  @IsNumber()
  batchSize?: number;

  @IsOptional()
  @IsObject()
  @ValidateNested()
  @Type(() => RateLimitDto)
  rateLimit?: RateLimitDto;

  @IsOptional()
  @IsObject()
  @ValidateNested()
  @Type(() => ProxyDto)
  proxy?: ProxyDto;
}

export class RateLimitDto {
  @IsNumber()
  requests: number;

  @IsNumber()
  windowMs: number;
}

export class ProxyDto {
  @IsString()
  host: string;

  @IsNumber()
  port: number;

  @IsOptional()
  @IsString()
  username?: string;

  @IsOptional()
  @IsString()
  password?: string;
}

export class SyncConfigDto {
  @IsArray()
  @IsString({ each: true })
  enabledEntities: string[];

  @IsEnum(['bidirectional', 'erp_to_platform', 'platform_to_erp'])
  syncDirection: 'bidirectional' | 'erp_to_platform' | 'platform_to_erp';

  @IsEnum(['real_time', 'scheduled', 'manual'])
  schedule: 'real_time' | 'scheduled' | 'manual';

  @IsOptional()
  @IsString()
  cronExpression?: string;

  @IsEnum(['erp_wins', 'platform_wins', 'newest_wins', 'manual'])
  conflictResolution: 'erp_wins' | 'platform_wins' | 'newest_wins' | 'manual';

  @IsObject()
  fieldMappings: Record<string, any>;

  @IsObject()
  transformations: Record<string, any>;
}

export class UpdateIntegrationDto {
  @IsOptional()
  @IsString()
  name?: string;

  @IsOptional()
  @IsString()
  description?: string;

  @IsOptional()
  @IsEnum(ErpIntegrationStatus)
  status?: ErpIntegrationStatus;

  @IsOptional()
  @IsUrl()
  baseUrl?: string;

  @IsOptional()
  @IsString()
  apiVersion?: string;

  @IsOptional()
  @IsObject()
  @ValidateNested()
  @Type(() => AuthConfigDto)
  authConfig?: AuthConfigDto;

  @IsOptional()
  @IsObject()
  @ValidateNested()
  @Type(() => ConnectionConfigDto)
  connectionConfig?: ConnectionConfigDto;

  @IsOptional()
  @IsObject()
  @ValidateNested()
  @Type(() => SyncConfigDto)
  syncConfig?: SyncConfigDto;
}

export class IntegrationQueryDto {
  @IsOptional()
  @IsEnum(ErpType)
  erpType?: ErpType;

  @IsOptional()
  @IsEnum(ErpIntegrationStatus)
  status?: ErpIntegrationStatus;
}

export class TestConnectionDto {
  @IsUUID()
  integrationId: string;
}
