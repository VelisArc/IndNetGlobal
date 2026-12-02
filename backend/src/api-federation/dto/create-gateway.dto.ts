import {
  IsString,
  IsObject,
  IsArray,
  IsNumber,
  IsBoolean,
  IsOptional,
  IsEnum,
  ValidateNested,
  Min,
} from 'class-validator';
import { Type } from 'class-transformer';
import { ApiGatewayStatus } from '../entities/api-gateway.entity';

class HealthCheckConfig {
  @IsBoolean()
  enabled: boolean;

  @IsOptional()
  @IsNumber()
  interval_seconds?: number;

  @IsOptional()
  @IsNumber()
  timeout_seconds?: number;

  @IsOptional()
  @IsNumber()
  healthy_threshold?: number;

  @IsOptional()
  @IsNumber()
  unhealthy_threshold?: number;

  @IsOptional()
  @IsString()
  path?: string;
}

class CircuitBreakerConfig {
  @IsBoolean()
  enabled: boolean;

  @IsNumber()
  failure_threshold: number;

  @IsNumber()
  reset_timeout_seconds: number;
}

class RateLimitConfig {
  @IsOptional()
  @IsNumber()
  requests_per_minute?: number;

  @IsOptional()
  @IsNumber()
  requests_per_hour?: number;

  @IsOptional()
  @IsNumber()
  requests_per_day?: number;
}

class RouteDto {
  @IsString()
  path: string;

  @IsString()
  method: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE' | 'OPTIONS';

  @IsString()
  target: string;

  @IsOptional()
  @IsString()
  strip_prefix?: string;

  @IsOptional()
  @IsObject()
  headers?: Record<string, string>;

  @IsOptional()
  @IsNumber()
  timeout_seconds?: number;

  @IsOptional()
  @IsNumber()
  retries?: number;

  @IsOptional()
  @ValidateNested()
  @Type(() => CircuitBreakerConfig)
  circuit_breaker?: CircuitBreakerConfig;

  @IsOptional()
  @ValidateNested()
  @Type(() => RateLimitConfig)
  rate_limit?: RateLimitConfig;
}

export class CreateApiGatewayDto {
  @IsString()
  name: string;

  @IsString()
  domain_name: string;

  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => RouteDto)
  routes: RouteDto[];

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  upstreams?: Array<{
    name: string;
    targets: Array<{
      host: string;
      port: number;
      weight: number;
    }>;
    load_balancing?: 'round_robin' | 'least_conn' | 'ip_hash';
    health_check?: HealthCheckConfig;
  }>;

  @IsOptional()
  @IsObject()
  caching?: {
    enabled: boolean;
    default_ttl_seconds: number;
    max_ttl_seconds: number;
  };

  @IsOptional()
  @IsObject()
  security?: {
    tls: {
      enabled: boolean;
      min_version: 'TLSv1.2' | 'TLSv1.3';
    };
    waf: {
      enabled: boolean;
    };
    ddos_protection: {
      enabled: boolean;
      rate_limiting: {
        queries_per_second: number;
        burst_size: number;
      };
    };
  };

  @IsOptional()
  @IsObject()
  monitoring?: {
    metrics_enabled: boolean;
    logging_level: 'debug' | 'info' | 'warn' | 'error';
    tracing_enabled: boolean;
    tracing_sampling_rate: number;
  };
}

export class UpdateApiGatewayDto {
  @IsOptional()
  @IsString()
  name?: string;

  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => RouteDto)
  routes?: RouteDto[];

  @IsOptional()
  @IsObject()
  status?: ApiGatewayStatus;
}