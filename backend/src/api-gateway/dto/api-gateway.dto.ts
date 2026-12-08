import {
  IsString,
  IsOptional,
  IsEnum,
  IsNumber,
  IsBoolean,
  IsUrl,
  Min,
  Max,
  ValidateNested,
  IsObject,
  IsArray,
} from 'class-validator';
import { Type } from 'class-transformer';

export enum HttpMethod {
  GET = 'GET',
  POST = 'POST',
  PUT = 'PUT',
  DELETE = 'DELETE',
  PATCH = 'PATCH',
  OPTIONS = 'OPTIONS',
  HEAD = 'HEAD',
}

export enum RouteStatus {
  ACTIVE = 'active',
  PAUSED = 'paused',
  DISABLED = 'disabled',
  DEPRECATED = 'deprecated',
}

export class RateLimitConfigDto {
  @IsNumber()
  @Min(1)
  requests_per_minute: number;

  @IsNumber()
  @Min(1)
  burst: number;

  @IsOptional()
  @IsNumber()
  requests_per_hour?: number;

  @IsOptional()
  @IsNumber()
  requests_per_day?: number;
}

export class AuthConfigDto {
  @IsOptional()
  @IsBoolean()
  api_key_required?: boolean;

  @IsOptional()
  @IsBoolean()
  jwt_required?: boolean;

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  required_scopes?: string[];

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  allowed_roles?: string[];
}

export class CircuitBreakerDto {
  @IsNumber()
  @Min(1)
  threshold: number;

  @IsNumber()
  @Min(1000)
  timeout: number;

  @IsNumber()
  @Min(10)
  reset_time: number;
}

export class CreateApiRouteDto {
  @IsString()
  route_path: string;

  @IsEnum(HttpMethod)
  method: HttpMethod;

  @IsString()
  target_service: string;

  @IsString()
  target_path: string;

  @IsOptional()
  @IsUrl()
  target_url?: string;

  @IsOptional()
  @IsObject()
  headers?: Record<string, any>;

  @IsOptional()
  @IsObject()
  query_params?: Record<string, any>;

  @IsOptional()
  @IsObject()
  request_transform?: Record<string, any>;

  @IsOptional()
  @IsObject()
  response_transform?: Record<string, any>;

  @IsOptional()
  @ValidateNested()
  @Type(() => RateLimitConfigDto)
  rate_limit?: RateLimitConfigDto;

  @IsOptional()
  @ValidateNested()
  @Type(() => AuthConfigDto)
  auth_config?: AuthConfigDto;

  @IsOptional()
  @ValidateNested()
  @Type(() => CircuitBreakerDto)
  circuit_breaker?: CircuitBreakerDto;

  @IsOptional()
  @IsObject()
  metadata?: Record<string, any>;

  @IsOptional()
  @IsBoolean()
  allow_caching?: boolean;

  @IsOptional()
  @IsNumber()
  cache_ttl_seconds?: number;

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  versioning?: string[];
}

export class UpdateApiRouteDto {
  @IsOptional()
  @IsString()
  route_path?: string;

  @IsOptional()
  @IsEnum(RouteStatus)
  status?: RouteStatus;

  @IsOptional()
  @IsObject()
  headers?: Record<string, any>;

  @IsOptional()
  @IsObject()
  query_params?: Record<string, any>;

  @IsOptional()
  @IsObject()
  request_transform?: Record<string, any>;

  @IsOptional()
  @IsObject()
  response_transform?: Record<string, any>;

  @IsOptional()
  @ValidateNested()
  @Type(() => RateLimitConfigDto)
  rate_limit?: RateLimitConfigDto;

  @IsOptional()
  @IsBoolean()
  allow_caching?: boolean;

  @IsOptional()
  @IsNumber()
  cache_ttl_seconds?: number;

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  versioning?: string[];

  @IsOptional()
  @IsBoolean()
  is_active?: boolean;
}

export class CreateApiKeyDto {
  @IsString()
  key_name: string;

  @IsOptional()
  @IsObject()
  scopes?: Record<string, any>;

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  allowed_routes?: string[];

  @IsOptional()
  @ValidateNested()
  @Type(() => RateLimitConfigDto)
  rate_limit?: RateLimitConfigDto;

  @IsOptional()
  @IsUrl()
  callback_url?: string;

  @IsOptional()
  @IsNumber()
  expires_in_hours?: number;

  @IsOptional()
  @IsObject()
  metadata?: Record<string, any>;
}

export class RequestLogFilterDto {
  @IsOptional()
  @IsString()
  route_id?: string;

  @IsOptional()
  @IsString()
  route_path?: string;

  @IsOptional()
  @IsEnum(HttpMethod)
  method?: HttpMethod;

  @IsOptional()
  @IsNumber()
  @Min(400)
  min_status?: number;

  @IsOptional()
  @IsNumber()
  @Max(599)
  max_status?: number;

  @IsOptional()
  @IsNumber()
  @Min(1)
  @Max(1000)
  limit?: number;
}

export class ApiVersionDto {
  @IsString()
  version: string;

  @IsString()
  path_prefix: string;

  @IsOptional()
  @IsBoolean()
  deprecated?: boolean;

  @IsOptional()
  @IsString()
  deprecated_message?: string;

  @IsOptional()
  @IsUrl()
  migration_guide?: string;

  @IsOptional()
  @IsString()
  sunset_date?: string;
}
