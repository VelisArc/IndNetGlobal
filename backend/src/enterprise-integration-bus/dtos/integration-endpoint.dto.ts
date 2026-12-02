import {
  IsString,
  IsOptional,
  IsEnum,
  IsNotEmpty,
  IsUrl,
  IsObject,
  IsBoolean,
  IsNumber,
  ValidateNested,
  IsArray,
  MaxLength,
} from 'class-validator';
import { Type } from 'class-transformer';
import { PartialType } from '@nestjs/swagger';
import {
  EndpointProtocol,
  EndpointAuthMethod,
  EndpointDirection,
} from '../entities/integration-endpoint.entity';

export class ApiKeyAuthConfig {
  @IsString()
  apiKey: string;

  @IsString()
  api_key_header: string;
}

export class OAuth2AuthConfig {
  @IsString()
  token_url: string;

  @IsString()
  client_id: string;

  @IsString()
  client_secret: string;

  @IsArray()
  scopes: string[];
}

export class JwtAuthConfig {
  @IsString()
  secret: string;

  @IsString()
  issuer: string;

  @IsString()
  audience: string;

  @IsNumber()
  expires_in: number;
}

export class MTlsAuthConfig {
  @IsString()
  client_cert: string;

  @IsString()
  client_key: string;

  @IsString()
  ca_cert: string;
}

export class RequestConfigDto {
  @IsNumber()
  @IsOptional()
  timeout_ms?: number = 30000;

  @IsNumber()
  @IsOptional()
  retry_count?: number = 3;

  @IsNumber()
  @IsOptional()
  retry_delay_ms?: number = 1000;

  @IsNumber()
  @IsOptional()
  batch_size?: number = 100;

  @IsNumber()
  @IsOptional()
  max_payload_size_kb?: number = 10240;
}

export class ResponseConfigDto {
  @IsEnum(['json', 'xml', 'csv', 'raw'])
  @IsOptional()
  format?: 'json' | 'xml' | 'csv' | 'raw' = 'json';

  @IsString()
  @IsOptional()
  transform_script?: string;

  @IsObject()
  @IsOptional()
  field_mapping?: Record<string, string>;
}

export class ErrorHandlingDto {
  @IsEnum(['retry', 'skip', 'alert', 'dead_letter'])
  @IsOptional()
  on_error?: 'retry' | 'skip' | 'alert' | 'dead_letter' = 'retry';

  @IsString()
  @IsOptional()
  dead_letter_queue?: string;

  @IsArray()
  @IsString()
  @IsOptional()
  alert_emails?: string[];

  @IsNumber()
  @IsOptional()
  max_retries?: number = 5;

  @IsNumber()
  @IsOptional()
  retry_backoff_ms?: number = 5000;
}

export class CreateIntegrationEndpointDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(200)
  name: string;

  @IsString()
  @IsOptional()
  description?: string;

  @IsEnum(EndpointProtocol)
  @IsOptional()
  protocol?: EndpointProtocol = EndpointProtocol.REST;

  @IsEnum(EndpointDirection)
  @IsOptional()
  direction?: EndpointDirection = EndpointDirection.INCOMING;

  @IsEnum(EndpointAuthMethod)
  @IsOptional()
  auth_method?: EndpointAuthMethod = EndpointAuthMethod.NONE;

  @IsUrl()
  @IsOptional()
  url?: string = '';

  @IsObject()
  @IsOptional()
  auth_config?: Record<string, any>;

  @IsObject()
  @IsOptional()
  headers?: Record<string, string>;

  @IsObject()
  @IsOptional()
  query_params?: Record<string, string>;

  @ValidateNested()
  @Type(() => RequestConfigDto)
  @IsOptional()
  request_config?: RequestConfigDto;

  @ValidateNested()
  @Type(() => ResponseConfigDto)
  @IsOptional()
  response_config?: ResponseConfigDto;

  @ValidateNested()
  @Type(() => ErrorHandlingDto)
  @IsOptional()
  error_handling?: ErrorHandlingDto;

  @IsArray()
  @IsString()
  @IsOptional()
  tags?: string[];

  @IsBoolean()
  @IsOptional()
  supports_encryption?: boolean = false;

  @IsBoolean()
  @IsOptional()
  requires_acknowledgment?: boolean = false;

  @IsObject()
  @IsOptional()
  metadata?: Record<string, any>;

  @IsArray()
  @IsString()
  @IsOptional()
  events?: string[];
}

export class UpdateIntegrationEndpointDto extends PartialType(CreateIntegrationEndpointDto) {
  @IsBoolean()
  @IsOptional()
  is_active?: boolean;

  @IsEnum(['draft', 'testing', 'active', 'suspended', 'error', 'deprecated'])
  @IsOptional()
  status?: 'draft' | 'testing' | 'active' | 'suspended' | 'error' | 'deprecated';
}

export class TestConnectionDto {
  @IsEnum(EndpointProtocol)
  @IsOptional()
  protocol?: EndpointProtocol;

  @IsUrl()
  @IsOptional()
  url?: string;

  @IsObject()
  @IsOptional()
  auth_config?: Record<string, any>;

  @IsObject()
  @IsOptional()
  headers?: Record<string, string>;
}

export class CreateIntegrationConnectionDto {
  @IsString()
  @IsNotEmpty()
  endpoint_id: string;

  @IsString()
  @IsNotEmpty()
  external_system_id: string;

  @IsString()
  @IsNotEmpty()
  external_system_name: string;

  @IsEnum(ConnectionType)
  @IsOptional()
  type?: ConnectionType = ConnectionType.STANDARD;

  @IsObject()
  @IsOptional()
  connection_config?: {
    polling_interval_ms: number;
    batch_size: number;
    parallel_fetches: number;
    dedup_enabled: boolean;
    dedup_fields: string[];
  };

  @IsObject()
  @IsOptional()
  data_mapping?: {
    source_field: string;
    target_field: string;
    transformation?: string;
    condition?: string;
  }[];

  @IsObject()
  @IsOptional()
  filters?: {
    enabled: boolean;
    rules: Record<string, any>;
  };

  @IsObject()
  @IsOptional()
  validation_rules?: Record<string, any>;

  @IsArray()
  @IsString()
  @IsOptional()
  supported_events?: string[];

  @IsObject()
  @IsOptional()
  metadata?: Record<string, any>;

  @IsBoolean()
  @IsOptional()
  supports_encryption?: boolean = false;

  @IsBoolean()
  @IsOptional()
  requires_acknowledgment?: boolean = false;
}

export enum ConnectionType {
  STANDARD = 'STANDARD',
  BATCH = 'BATCH',
  STREAMING = 'STREAMING',
  WEBHOOK = 'WEBHOOK',
}