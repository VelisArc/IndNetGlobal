import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsString,
  IsOptional,
  IsEnum,
  IsObject,
  IsArray,
  ValidateNested,
  IsNumber,
  IsBoolean,
  Min,
  Max,
  IsUUID,
} from 'class-validator';
import { Type } from 'class-transformer';

import {
  ConnectorCategory,
  ConnectorStatus,
  ConnectorVisibility,
  AuthenticationType,
  TriggerType,
  ActionType,
} from '../entities/integration-marketplace.entity';

export class BrandingDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  logoUrl?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  iconUrl?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  bannerUrl?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  primaryColor?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  secondaryColor?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  screenshots?: string[];

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  videoUrl?: string | null;
}

export class OptionDto {
  @ApiProperty()
  value: any;

  @ApiProperty()
  @IsString()
  label: string;
}

export class AuthFieldDto {
  @ApiProperty()
  @IsString()
  key: string;

  @ApiProperty()
  @IsString()
  label: string;

  @ApiProperty({ enum: ['string', 'password', 'select', 'multiselect', 'file', 'json'] })
  @IsString()
  type: 'string' | 'password' | 'select' | 'multiselect' | 'file' | 'json';

  @ApiProperty()
  @IsBoolean()
  required: boolean;

  @ApiProperty()
  @IsString()
  description: string;

  @ApiPropertyOptional()
  @IsOptional()
  defaultValue?: any;

  @ApiPropertyOptional()
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => OptionDto)
  options?: OptionDto[];

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  validation?: Record<string, any>;

  @ApiProperty()
  @IsBoolean()
  sensitive: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  placeholder?: string | null;
}

export class OAuth2ConfigDto {
  @ApiProperty()
  @IsString()
  authorizationUrl: string;

  @ApiProperty()
  @IsString()
  tokenUrl: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  refreshUrl?: string | null;

  @ApiProperty()
  @IsArray()
  @IsString({ each: true })
  scopes: string[];

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  pkce?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  stateParameter?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  customParameters?: Record<string, string>;
}

export class TestConnectionConfigDto {
  @ApiProperty()
  @IsString()
  endpoint: string;

  @ApiProperty()
  @IsString()
  method: string;

  @ApiProperty()
  @IsNumber()
  expectedStatus: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  successIndicator?: string | null;
}

export class AuthenticationConfigDto {
  @ApiProperty({ enum: AuthenticationType })
  @IsEnum(AuthenticationType)
  type: AuthenticationType;

  @ApiProperty()
  @IsObject()
  config: Record<string, any>;

  @ApiProperty()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => AuthFieldDto)
  fields: AuthFieldDto[];

  @ApiPropertyOptional()
  @IsOptional()
  @ValidateNested()
  @Type(() => OAuth2ConfigDto)
  oauth2?: OAuth2ConfigDto | null;

  @ApiPropertyOptional()
  @IsOptional()
  @ValidateNested()
  @Type(() => TestConnectionConfigDto)
  testConnection?: TestConnectionConfigDto | null;
}

export class RetryPolicyDto {
  @ApiProperty()
  @IsNumber()
  @Min(0)
  @Max(10)
  maxRetries: number;

  @ApiProperty()
  @IsNumber()
  @Min(100)
  backoffMs: number;

  @ApiProperty()
  @IsNumber()
  @Min(1)
  @Max(10)
  backoffMultiplier: number;

  @ApiProperty()
  @IsArray()
  @IsNumber({}, { each: true })
  retryableStatusCodes: number[];

  @ApiProperty()
  @IsArray()
  @IsString({ each: true })
  retryableErrors: string[];
}

export class RateLimitHeadersDto {
  @ApiProperty()
  @IsString()
  limitHeader: string;

  @ApiProperty()
  @IsString()
  remainingHeader: string;

  @ApiProperty()
  @IsString()
  resetHeader: string;
}

export class RateLimitConfigDto {
  @ApiProperty()
  @IsNumber()
  @Min(1)
  requestsPerSecond: number;

  @ApiProperty()
  @IsNumber()
  @Min(1)
  requestsPerMinute: number;

  @ApiProperty()
  @IsNumber()
  @Min(1)
  requestsPerHour: number;

  @ApiProperty()
  @IsNumber()
  @Min(1)
  requestsPerDay: number;

  @ApiProperty()
  @IsNumber()
  @Min(1)
  burstAllowance: number;

  @ApiProperty()
  @ValidateNested()
  @Type(() => RateLimitHeadersDto)
  headers: RateLimitHeadersDto;
}

export class PaginationConfigDto {
  @ApiProperty({ enum: ['offset', 'cursor', 'page', 'link_header', 'none'] })
  @IsString()
  type: 'offset' | 'cursor' | 'page' | 'link_header' | 'none';

  @ApiProperty()
  @IsString()
  limitParam: string;

  @ApiProperty()
  @IsString()
  offsetParam: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  cursorParam?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  pageParam?: string;

  @ApiProperty()
  @IsNumber()
  @Min(1)
  @Max(1000)
  maxLimit: number;

  @ApiProperty()
  @IsNumber()
  @Min(1)
  @Max(1000)
  defaultLimit: number;
}

export class BaseConfigDto {
  @ApiProperty()
  @IsString()
  baseUrl: string;

  @ApiProperty()
  @IsString()
  apiVersion: string;

  @ApiProperty()
  @IsNumber()
  @Min(1000)
  timeoutMs: number;

  @ApiProperty()
  @ValidateNested()
  @Type(() => RetryPolicyDto)
  retryPolicy: RetryPolicyDto;

  @ApiProperty()
  @ValidateNested()
  @Type(() => RateLimitConfigDto)
  rateLimiting: RateLimitConfigDto;

  @ApiProperty()
  @ValidateNested()
  @Type(() => PaginationConfigDto)
  pagination: PaginationConfigDto;

  @ApiProperty()
  @IsObject()
  headers: Record<string, string>;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  compression?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  followRedirects?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(20)
  maxRedirects?: number;
}

export class WebhookConfigDto {
  @ApiProperty()
  @IsString()
  path: string;

  @ApiProperty()
  @IsString()
  secretHeader: string;

  @ApiProperty({ enum: ['hmac_sha256', 'hmac_sha1', 'signature', 'custom'] })
  @IsString()
  verificationMethod: 'hmac_sha256' | 'hmac_sha1' | 'signature' | 'custom';

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  verificationFn?: string | null;

  @ApiProperty()
  @IsArray()
  @IsString({ each: true })
  events: string[];

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  filters?: Record<string, any>;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  retryPolicy?: Record<string, any>;
}

export class PollingConfigDto {
  @ApiProperty()
  @IsNumber()
  @Min(1000)
  intervalMs: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  cursorField?: string | null;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  sinceField?: string | null;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  orderField?: string | null;

  @ApiPropertyOptional({ enum: ['asc', 'desc'] })
  @IsOptional()
  @IsString()
  orderDirection?: 'asc' | 'desc';

  @ApiProperty()
  @IsNumber()
  @Min(1)
  maxRecordsPerPoll: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  deduplicationField?: string | null;
}

export class StreamingConfigDto {
  @ApiProperty({ enum: ['websocket', 'sse', 'grpc', 'mqtt', 'amqp'] })
  @IsString()
  protocol: 'websocket' | 'sse' | 'grpc' | 'mqtt' | 'amqp';

  @ApiProperty()
  @IsString()
  endpoint: string;

  @ApiProperty()
  @IsObject()
  subscriptionMessage: Record<string, any>;

  @ApiProperty()
  @IsNumber()
  @Min(1000)
  heartbeatIntervalMs: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  reconnectPolicy?: Record<string, any>;
}

export class CdcConfigDto {
  @ApiProperty({ enum: ['database', 'log', 'api'] })
  @IsString()
  sourceType: 'database' | 'log' | 'api';

  @ApiProperty()
  @IsArray()
  @IsString({ each: true })
  tables: string[];

  @ApiProperty()
  @IsArray()
  @IsString({ each: true })
  operationTypes: string[];

  @ApiProperty()
  @IsString()
  checkpointField: string;
}

export class ExampleDto {
  @ApiProperty()
  @IsString()
  name: string;

  @ApiProperty()
  @IsObject()
  config: Record<string, any>;

  @ApiProperty()
  @IsObject()
  output: Record<string, any>;
}

export class TriggerConfigDto {
  @ApiProperty()
  @IsUUID()
  id: string;

  @ApiProperty()
  @IsString()
  name: string;

  @ApiProperty()
  @IsString()
  description: string;

  @ApiProperty({ enum: TriggerType })
  @IsEnum(TriggerType)
  type: TriggerType;

  @ApiProperty()
  @IsString()
  category: string;

  @ApiProperty()
  @IsObject()
  config: Record<string, any>;

  @ApiProperty()
  @IsObject()
  inputSchema: Record<string, any>;

  @ApiProperty()
  @IsObject()
  outputSchema: Record<string, any>;

  @ApiProperty()
  @IsObject()
  sampleOutput: Record<string, any>;

  @ApiPropertyOptional()
  @IsOptional()
  @ValidateNested()
  @Type(() => WebhookConfigDto)
  webhookConfig?: WebhookConfigDto | null;

  @ApiPropertyOptional()
  @IsOptional()
  @ValidateNested()
  @Type(() => PollingConfigDto)
  pollingConfig?: PollingConfigDto | null;

  @ApiPropertyOptional()
  @IsOptional()
  @ValidateNested()
  @Type(() => StreamingConfigDto)
  streamingConfig?: StreamingConfigDto | null;

  @ApiPropertyOptional()
  @IsOptional()
  @ValidateNested()
  @Type(() => CdcConfigDto)
  cdcConfig?: CdcConfigDto | null;

  @ApiProperty()
  @IsArray()
  @IsString({ each: true })
  requiredPermissions: string[];

  @ApiProperty()
  @IsString()
  documentation: string;

  @ApiProperty()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => ExampleDto)
  examples: ExampleDto[];
}

export class PathParameterDto {
  @ApiProperty()
  @IsString()
  name: string;

  @ApiProperty()
  @IsBoolean()
  required: boolean;

  @ApiProperty()
  @IsObject()
  schema: Record<string, any>;
}

export class QueryParameterDto {
  @ApiProperty()
  @IsString()
  name: string;

  @ApiProperty()
  @IsBoolean()
  required: boolean;

  @ApiProperty()
  @IsObject()
  schema: Record<string, any>;
}

export class EndpointConfigDto {
  @ApiProperty()
  @IsString()
  path: string;

  @ApiProperty()
  @IsString()
  method: string;

  @ApiProperty()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => PathParameterDto)
  pathParameters: PathParameterDto[];

  @ApiProperty()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => QueryParameterDto)
  queryParameters: QueryParameterDto[];

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  requestBody?: Record<string, any> | null;

  @ApiProperty()
  @IsObject()
  responseMapping: Record<string, any>;

  @ApiProperty()
  @IsObject()
  errorMapping: Record<string, any>;
}

export class BatchConfigDto {
  @ApiProperty()
  @IsBoolean()
  supported: boolean;

  @ApiProperty()
  @IsNumber()
  @Min(1)
  @Max(1000)
  maxBatchSize: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  batchEndpoint?: string | null;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  batchMethod?: string | null;
}

export class IdempotencyConfigDto {
  @ApiProperty()
  @IsBoolean()
  supported: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  keyField?: string | null;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  headerName?: string | null;
}

export class ActionConfigDto {
  @ApiProperty()
  @IsUUID()
  id: string;

  @ApiProperty()
  @IsString()
  name: string;

  @ApiProperty()
  @IsString()
  description: string;

  @ApiProperty({ enum: ActionType })
  @IsEnum(ActionType)
  type: ActionType;

  @ApiProperty()
  @IsString()
  category: string;

  @ApiProperty()
  @IsObject()
  config: Record<string, any>;

  @ApiProperty()
  @IsObject()
  inputSchema: Record<string, any>;

  @ApiProperty()
  @IsObject()
  outputSchema: Record<string, any>;

  @ApiProperty()
  @IsObject()
  sampleInput: Record<string, any>;

  @ApiProperty()
  @IsObject()
  sampleOutput: Record<string, any>;

  @ApiProperty()
  @ValidateNested()
  @Type(() => EndpointConfigDto)
  endpoint: EndpointConfigDto;

  @ApiPropertyOptional()
  @IsOptional()
  @ValidateNested()
  @Type(() => BatchConfigDto)
  batchConfig?: BatchConfigDto;

  @ApiPropertyOptional()
  @IsOptional()
  @ValidateNested()
  @Type(() => IdempotencyConfigDto)
  idempotency?: IdempotencyConfigDto;

  @ApiProperty()
  @IsArray()
  @IsString({ each: true })
  requiredPermissions: string[];

  @ApiProperty()
  @IsString()
  documentation: string;

  @ApiProperty()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => ExampleDto)
  examples: ExampleDto[];
}

export class PicklistValueDto {
  @ApiProperty()
  @IsString()
  value: string;

  @ApiProperty()
  @IsString()
  label: string;
}

export class ObjectFieldDto {
  @ApiProperty()
  @IsString()
  name: string;

  @ApiProperty()
  @IsString()
  label: string;

  @ApiProperty({ enum: ['string', 'number', 'boolean', 'date', 'datetime', 'object', 'array', 'reference', 'picklist', 'multipicklist', 'encrypted', 'formula'] })
  @IsString()
  type: 'string' | 'number' | 'boolean' | 'date' | 'datetime' | 'object' | 'array' | 'reference' | 'picklist' | 'multipicklist' | 'encrypted' | 'formula';

  @ApiProperty()
  @IsBoolean()
  required: boolean;

  @ApiProperty()
  @IsBoolean()
  searchable: boolean;

  @ApiProperty()
  @IsBoolean()
  filterable: boolean;

  @ApiProperty()
  @IsBoolean()
  sortable: boolean;

  @ApiProperty()
  @IsBoolean()
  creatable: boolean;

  @ApiProperty()
  @IsBoolean()
  updatable: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  defaultValue?: any;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  validation?: Record<string, any>;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  referenceTo?: string | null;

  @ApiPropertyOptional()
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => PicklistValueDto)
  picklistValues?: PicklistValueDto[];

  @ApiProperty()
  @IsString()
  description: string;
}

export class ObjectRelationshipDto {
  @ApiProperty()
  @IsString()
  name: string;

  @ApiProperty({ enum: ['lookup', 'master_detail', 'many_to_many'] })
  @IsString()
  type: 'lookup' | 'master_detail' | 'many_to_many';

  @ApiProperty()
  @IsString()
  referencedObject: string;

  @ApiProperty()
  @IsString()
  fieldName: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  cascadeDelete?: boolean;
}

export class DefaultSortDto {
  @ApiProperty()
  @IsString()
  field: string;

  @ApiProperty({ enum: ['asc', 'desc'] })
  @IsString()
  direction: 'asc' | 'desc';
}

export class ListViewConfigDto {
  @ApiProperty()
  @IsArray()
  @IsString({ each: true })
  defaultFields: string[];

  @ApiProperty()
  @IsNumber()
  @Min(1)
  @Max(1000)
  maxResults: number;

  @ApiProperty()
  @ValidateNested()
  @Type(() => DefaultSortDto)
  defaultSort: DefaultSortDto;
}

export class ObjectDefinitionDto {
  @ApiProperty()
  @IsUUID()
  id: string;

  @ApiProperty()
  @IsString()
  name: string;

  @ApiProperty()
  @IsString()
  label: string;

  @ApiProperty()
  @IsString()
  description: string;

  @ApiProperty()
  @IsString()
  icon: string;

  @ApiProperty()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => ObjectFieldDto)
  fields: ObjectFieldDto[];

  @ApiPropertyOptional()
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => ObjectRelationshipDto)
  relationships?: ObjectRelationshipDto[];

  @ApiProperty()
  @IsArray()
  @IsString({ each: true })
  supportedOperations: string[];

  @ApiProperty()
  @ValidateNested()
  @Type(() => ListViewConfigDto)
  listView: ListViewConfigDto;
}

export class TransformationDto {
  @ApiProperty()
  @IsUUID()
  id: string;

  @ApiProperty()
  @IsString()
  name: string;

  @ApiProperty({ enum: ['field_mapping', 'script', 'lookup', 'conditional', 'aggregate', 'custom'] })
  @IsString()
  type: 'field_mapping' | 'script' | 'lookup' | 'conditional' | 'aggregate' | 'custom';

  @ApiProperty()
  @IsObject()
  config: Record<string, any>;

  @ApiProperty()
  @IsObject()
  inputSchema: Record<string, any>;

  @ApiProperty()
  @IsObject()
  outputSchema: Record<string, any>;
}

export class DataMappingConfigDto {
  @ApiProperty()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => TransformationDto)
  transformations: TransformationDto[];

  @ApiProperty()
  @IsObject()
  defaultMappings: Record<string, Record<string, string>>;

  @ApiProperty()
  @IsObject()
  customFields: Record<string, any>;
}

export class ErrorCodeDto {
  @ApiProperty()
  @IsString()
  code: string;

  @ApiProperty()
  @IsString()
  message: string;

  @ApiProperty()
  @IsBoolean()
  retryable: boolean;

  @ApiProperty()
  @IsString()
  userMessage: string;

  @ApiProperty()
  @IsString()
  resolution: string;
}

export class DeadLetterQueueConfigDto {
  @ApiProperty()
  @IsBoolean()
  enabled: boolean;

  @ApiProperty()
  @IsNumber()
  @Min(0)
  @Max(100)
  maxRetries: number;

  @ApiProperty()
  @IsNumber()
  @Min(1)
  @Max(365)
  retentionDays: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  notificationWebhook?: string | null;
}

export class CircuitBreakerConfigDto {
  @ApiProperty()
  @IsBoolean()
  enabled: boolean;

  @ApiProperty()
  @IsNumber()
  @Min(1)
  @Max(100)
  failureThreshold: number;

  @ApiProperty()
  @IsNumber()
  @Min(1000)
  timeoutMs: number;

  @ApiProperty()
  @IsNumber()
  @Min(1)
  @Max(100)
  halfOpenRequests: number;
}

export class FallbackConfigDto {
  @ApiProperty()
  @IsBoolean()
  enabled: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  staticResponse?: Record<string, any> | null;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  alternativeAction?: string | null;
}

export class ErrorHandlingConfigDto {
  @ApiProperty()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => ErrorCodeDto)
  errorCodes: ErrorCodeDto[];

  @ApiProperty()
  @ValidateNested()
  @Type(() => DeadLetterQueueConfigDto)
  deadLetterQueue: DeadLetterQueueConfigDto;

  @ApiProperty()
  @ValidateNested()
  @Type(() => CircuitBreakerConfigDto)
  circuitBreaker: CircuitBreakerConfigDto;

  @ApiPropertyOptional()
  @IsOptional()
  @ValidateNested()
  @Type(() => FallbackConfigDto)
  fallback?: FallbackConfigDto;
}

export class MetricDto {
  @ApiProperty()
  @IsString()
  name: string;

  @ApiProperty({ enum: ['counter', 'gauge', 'histogram', 'summary'] })
  @IsString()
  type: 'counter' | 'gauge' | 'histogram' | 'summary';

  @ApiProperty()
  @IsString()
  description: string;

  @ApiProperty()
  @IsArray()
  @IsString({ each: true })
  labels: string[];
}

export class HealthCheckDto {
  @ApiProperty()
  @IsString()
  name: string;

  @ApiProperty()
  @IsString()
  endpoint: string;

  @ApiProperty()
  @IsString()
  method: string;

  @ApiProperty()
  @IsNumber()
  expectedStatus: number;

  @ApiProperty()
  @IsNumber()
  @Min(1000)
  timeoutMs: number;

  @ApiProperty()
  @IsNumber()
  @Min(1000)
  intervalMs: number;
}

export class AlertDto {
  @ApiProperty()
  @IsString()
  name: string;

  @ApiProperty()
  @IsString()
  condition: string;

  @ApiProperty({ enum: ['info', 'warning', 'critical'] })
  @IsString()
  severity: 'info' | 'warning' | 'critical';

  @ApiProperty()
  @IsArray()
  @IsString({ each: true })
  notificationChannels: string[];
}

export class LoggingConfigDto {
  @ApiProperty({ enum: ['debug', 'info', 'warn', 'error'] })
  @IsString()
  level: 'debug' | 'info' | 'warn' | 'error';

  @ApiProperty()
  @IsBoolean()
  includeRequestBody: boolean;

  @ApiProperty()
  @IsBoolean()
  includeResponseBody: boolean;

  @ApiProperty()
  @IsArray()
  @IsString({ each: true })
  maskSensitiveFields: string[];
}

export class MonitoringConfigDto {
  @ApiProperty()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => MetricDto)
  metrics: MetricDto[];

  @ApiProperty()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => HealthCheckDto)
  healthChecks: HealthCheckDto[];

  @ApiProperty()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => AlertDto)
  alerts: AlertDto[];

  @ApiProperty()
  @ValidateNested()
  @Type(() => LoggingConfigDto)
  logging: LoggingConfigDto;
}

export class VersionDto {
  @ApiProperty()
  @IsString()
  version: string;

  @ApiProperty()
  @IsString()
  changelog: string;

  @ApiProperty()
  @IsString()
  releasedAt: string;

  @ApiProperty()
  @IsBoolean()
  breakingChanges: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  migrationGuide?: string | null;

  @ApiProperty()
  @IsString()
  minPlatformVersion: string;

  @ApiProperty()
  @IsBoolean()
  deprecated: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  sunsetDate?: string | null;
}

export class VersionConfigDto {
  @ApiProperty()
  @IsString()
  currentVersion: string;

  @ApiProperty()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => VersionDto)
  versions: VersionDto[];

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  autoUpdate?: boolean;

  @ApiPropertyOptional({ enum: ['stable', 'beta', 'alpha'] })
  @IsOptional()
  @IsString()
  updateChannel?: 'stable' | 'beta' | 'alpha';

  @ApiProperty()
  @IsArray()
  @IsString({ each: true })
  ltsVersions: string[];
}

export class DependencyDto {
  @ApiProperty()
  @IsUUID()
  connectorId: string;

  @ApiProperty()
  @IsString()
  version: string;

  @ApiProperty()
  @IsBoolean()
  required: boolean;

  @ApiProperty()
  @IsString()
  reason: string;
}

export class SlaConfigDto {
  @ApiProperty()
  @IsNumber()
  @Min(0)
  responseTimeHours: number;

  @ApiProperty()
  @IsNumber()
  @Min(0)
  @Max(100)
  uptimePercent: number;

  @ApiProperty({ type: [String] })
  @IsArray()
  @IsString({ each: true })
  supportChannels: string[];

  @ApiProperty({ type: [String] })
  @IsArray()
  @IsString({ each: true })
  escalationPath: string[];
}

export class PricingTierDto {
  @ApiProperty()
  @IsString()
  name: string;

  @ApiProperty()
  @IsNumber()
  @Min(0)
  price: number;

  @ApiProperty({ enum: ['month', 'year', 'one_time'] })
  @IsString()
  period: 'month' | 'year' | 'one_time';

  @ApiProperty()
  @IsArray()
  @IsString({ each: true })
  features: string[];

  @ApiProperty()
  @IsObject()
  limits: Record<string, number>;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  popular?: boolean;
}

export class PublisherDto {
  @ApiProperty()
  @IsString()
  name: string;

  @ApiProperty()
  @IsString()
  email: string;

  @ApiProperty()
  @IsString()
  website: string;

  @ApiProperty()
  @IsBoolean()
  verified: boolean;

  @ApiProperty()
  @IsBoolean()
  certified: boolean;

  @ApiProperty()
  @IsString()
  supportEmail: string;

  @ApiProperty()
  @IsString()
  supportPhone: string;

  @ApiProperty()
  @IsString()
  supportUrl: string;
}

export class ExternalServiceRequirementDto {
  @ApiProperty()
  @IsString()
  name: string;

  @ApiProperty()
  @IsString()
  url: string;

  @ApiProperty()
  @IsString()
  description: string;
}

export class RequirementsConfigDto {
  @ApiProperty()
  @IsString()
  minPlatformVersion: string;

  @ApiProperty()
  @IsArray()
  @IsString({ each: true })
  requiredModules: string[];

  @ApiProperty()
  @IsArray()
  @IsString({ each: true })
  requiredPermissions: string[];

  @ApiProperty()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => ExternalServiceRequirementDto)
  externalServices: ExternalServiceRequirementDto[];
}

export class MarketplaceConfigDto {
  @ApiProperty()
  @IsNumber()
  @Min(0)
  price: number;

  @ApiProperty()
  @IsString()
  currency: string;

  @ApiProperty({ enum: ['free', 'one_time', 'subscription', 'usage_based', 'tiered', 'freemium'] })
  @IsString()
  pricingModel: 'free' | 'one_time' | 'subscription' | 'usage_based' | 'tiered' | 'freemium';

  @ApiProperty()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => PricingTierDto)
  tiers: PricingTierDto[];

  @ApiProperty()
  @IsNumber()
  @Min(0)
  @Max(365)
  trialDays: number;

  @ApiProperty()
  @IsString()
  license: string;

  @ApiProperty({ enum: ['community', 'standard', 'premium', 'enterprise'] })
  @IsString()
  supportLevel: 'community' | 'standard' | 'premium' | 'enterprise';

  @ApiProperty()
  @ValidateNested()
  @Type(() => SlaConfigDto)
  sla: SlaConfigDto;

  @ApiProperty()
  @IsArray()
  @IsString({ each: true })
  categories: string[];

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  featured?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  verified?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  certified?: boolean;

  @ApiProperty()
  @ValidateNested()
  @Type(() => PublisherDto)
  publisher: PublisherDto;

  @ApiProperty()
  @ValidateNested()
  @Type(() => RequirementsConfigDto)
  requirements: RequirementsConfigDto;
}

export class FaqDto {
  @ApiProperty()
  @IsString()
  question: string;

  @ApiProperty()
  @IsString()
  answer: string;
}

export class VideoTutorialDto {
  @ApiProperty()
  @IsString()
  title: string;

  @ApiProperty()
  @IsString()
  url: string;

  @ApiProperty()
  @IsString()
  duration: string;
}

export class DocumentationConfigDto {
  @ApiProperty()
  @IsString()
  readme: string;

  @ApiProperty()
  @IsString()
  gettingStarted: string;

  @ApiProperty()
  @IsString()
  authentication: string;

  @ApiProperty()
  @IsString()
  configuration: string;

  @ApiProperty()
  @IsObject()
  triggers: Record<string, string>;

  @ApiProperty()
  @IsObject()
  actions: Record<string, string>;

  @ApiProperty()
  @IsObject()
  objects: Record<string, string>;

  @ApiProperty()
  @IsString()
  troubleshooting: string;

  @ApiProperty()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => FaqDto)
  faq: FaqDto[];

  @ApiProperty()
  @IsString()
  changelog: string;

  @ApiProperty()
  @IsObject()
  migrationGuides: Record<string, string>;

  @ApiProperty()
  @IsObject()
  sdkExamples: Record<string, string>;

  @ApiProperty()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => VideoTutorialDto)
  videoTutorials: VideoTutorialDto[];
}

export class CreateConnectorDto {
  @ApiProperty()
  @IsString()
  @Min(1)
  @Max(255)
  name: string;

  @ApiProperty()
  @IsString()
  @Min(1)
  @Max(100)
  slug: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  description?: string;

  @ApiProperty({ enum: ConnectorCategory })
  @IsEnum(ConnectorCategory)
  category: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  subcategories?: string[];

  @ApiPropertyOptional()
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  tags?: string[];

  @ApiPropertyOptional()
  @IsOptional()
  @ValidateNested()
  @Type(() => BrandingDto)
  branding?: BrandingDto;

  @ApiProperty()
  @ValidateNested()
  @Type(() => AuthenticationConfigDto)
  authentication: AuthenticationConfigDto;

  @ApiProperty({ description: 'API connection settings mapped to baseConfig' })
  @ValidateNested()
  @Type(() => BaseConfigDto)
  baseConfig: BaseConfigDto;

  @ApiProperty()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => TriggerConfigDto)
  triggers: TriggerConfigDto[];

  @ApiProperty()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => ActionConfigDto)
  actions: ActionConfigDto[];

  @ApiProperty()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => ObjectDefinitionDto)
  objects: ObjectDefinitionDto[];

  @ApiPropertyOptional()
  @IsOptional()
  @ValidateNested()
  @Type(() => DataMappingConfigDto)
  dataMapping?: DataMappingConfigDto;

  @ApiPropertyOptional()
  @IsOptional()
  @ValidateNested()
  @Type(() => ErrorHandlingConfigDto)
  errorHandling?: ErrorHandlingConfigDto;

  @ApiPropertyOptional()
  @IsOptional()
  @ValidateNested()
  @Type(() => MonitoringConfigDto)
  monitoring?: MonitoringConfigDto;

  @ApiPropertyOptional()
  @IsOptional()
  @ValidateNested()
  @Type(() => VersionConfigDto)
  versioning?: VersionConfigDto;

  @ApiPropertyOptional()
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => DependencyDto)
  dependencies?: DependencyDto[];

  @ApiPropertyOptional()
  @IsOptional()
  @ValidateNested()
  @Type(() => MarketplaceConfigDto)
  marketplace?: MarketplaceConfigDto;

  @ApiPropertyOptional()
  @IsOptional()
  @ValidateNested()
  @Type(() => DocumentationConfigDto)
  documentation?: DocumentationConfigDto;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  metadata?: Record<string, any>;
}

export class UpdateConnectorDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @Min(1)
  @Max(255)
  name?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  description?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  subcategories?: string[];

  @ApiPropertyOptional()
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  tags?: string[];

  @ApiPropertyOptional()
  @IsOptional()
  @ValidateNested()
  @Type(() => BrandingDto)
  branding?: BrandingDto;

  @ApiPropertyOptional()
  @IsOptional()
  @ValidateNested()
  @Type(() => AuthenticationConfigDto)
  authentication?: AuthenticationConfigDto;

  @ApiPropertyOptional()
  @IsOptional()
  @ValidateNested()
  @Type(() => BaseConfigDto)
  baseConfig?: BaseConfigDto;

  @ApiPropertyOptional()
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => TriggerConfigDto)
  triggers?: TriggerConfigDto[];

  @ApiPropertyOptional()
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => ActionConfigDto)
  actions?: ActionConfigDto[];

  @ApiPropertyOptional()
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => ObjectDefinitionDto)
  objects?: ObjectDefinitionDto[];

  @ApiPropertyOptional()
  @IsOptional()
  @ValidateNested()
  @Type(() => DataMappingConfigDto)
  dataMapping?: DataMappingConfigDto;

  @ApiPropertyOptional()
  @IsOptional()
  @ValidateNested()
  @Type(() => ErrorHandlingConfigDto)
  errorHandling?: ErrorHandlingConfigDto;

  @ApiPropertyOptional()
  @IsOptional()
  @ValidateNested()
  @Type(() => MonitoringConfigDto)
  monitoring?: MonitoringConfigDto;

  @ApiPropertyOptional()
  @IsOptional()
  @ValidateNested()
  @Type(() => VersionConfigDto)
  versioning?: VersionConfigDto;

  @ApiPropertyOptional()
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => DependencyDto)
  dependencies?: DependencyDto[];

  @ApiPropertyOptional()
  @IsOptional()
  @ValidateNested()
  @Type(() => MarketplaceConfigDto)
  marketplace?: MarketplaceConfigDto;

  @ApiPropertyOptional()
  @IsOptional()
  @ValidateNested()
  @Type(() => DocumentationConfigDto)
  documentation?: DocumentationConfigDto;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  metadata?: Record<string, any>;
}

export class ArtifactDto {
  @ApiProperty()
  @IsString()
  packageUrl: string;

  @ApiProperty()
  @IsString()
  checksum: string;

  @ApiProperty()
  @IsNumber()
  @Min(0)
  sizeBytes: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  signature?: string | null;
}

export class CreateConnectorVersionDto {
  @ApiProperty()
  @IsString()
  @Min(1)
  @Max(50)
  version: string;

  @ApiProperty()
  @IsString()
  changelog: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  breakingChanges?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  migrationGuide?: string;

  @ApiProperty()
  @IsString()
  minPlatformVersion: string;

  @ApiProperty()
  @ValidateNested()
  @Type(() => ArtifactDto)
  artifacts: ArtifactDto;
}

export class PositionDto {
  @ApiProperty()
  @IsNumber()
  x: number;

  @ApiProperty()
  @IsNumber()
  y: number;
}

export class NodeErrorHandlingDto {
  @ApiProperty()
  @IsBoolean()
  continueOnError: boolean;

  @ApiProperty()
  @ValidateNested()
  @Type(() => RetryPolicyDto)
  retryPolicy: RetryPolicyDto;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  fallbackAction?: string | null;

  @ApiProperty()
  @IsBoolean()
  deadLetterQueue: boolean;
}

export class FlowNodeDto {
  @ApiProperty()
  @IsUUID()
  id: string;

  @ApiProperty({ enum: ['trigger', 'action', 'transform', 'filter', 'router', 'aggregator', 'custom'] })
  @IsString()
  type: 'trigger' | 'action' | 'transform' | 'filter' | 'router' | 'aggregator' | 'custom';

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  connectorId?: string | null;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  triggerId?: string | null;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  actionId?: string | null;

  @ApiProperty()
  @IsString()
  name: string;

  @ApiProperty()
  @IsObject()
  config: Record<string, any>;

  @ApiProperty()
  @ValidateNested()
  @Type(() => PositionDto)
  position: PositionDto;

  @ApiProperty()
  @IsObject()
  inputMapping: Record<string, any>;

  @ApiProperty()
  @IsObject()
  outputMapping: Record<string, any>;

  @ApiProperty()
  @ValidateNested()
  @Type(() => NodeErrorHandlingDto)
  errorHandling: NodeErrorHandlingDto;
}

export class FlowEdgeDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  id?: string;

  @ApiProperty()
  @IsUUID()
  source: string;

  @ApiProperty()
  @IsUUID()
  target: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  sourcePort?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  targetPort?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  condition?: Record<string, any> | null;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  label?: string;
}

export class VariableConfigDto {
  @ApiProperty()
  @IsString()
  type: string;

  @ApiPropertyOptional()
  @IsOptional()
  defaultValue?: any;

  @ApiProperty()
  @IsString()
  description: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  encrypted?: boolean;
}

export class ErrorNotificationConfigDto {
  @ApiProperty()
  @IsBoolean()
  enabled: boolean;

  @ApiProperty()
  @IsArray()
  @IsString({ each: true })
  channels: string[];

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  template?: string | null;
}

export class FlowSettingsDto {
  @ApiProperty()
  @IsNumber()
  @Min(1)
  @Max(100)
  concurrency: number;

  @ApiProperty()
  @IsNumber()
  @Min(1000)
  timeoutMs: number;

  @ApiProperty()
  @ValidateNested()
  @Type(() => RetryPolicyDto)
  retryPolicy: RetryPolicyDto;

  @ApiProperty()
  @ValidateNested()
  @Type(() => ErrorNotificationConfigDto)
  errorNotification: ErrorNotificationConfigDto;

  @ApiProperty()
  @ValidateNested()
  @Type(() => LoggingConfigDto)
  logging: LoggingConfigDto;
}

export class FlowDefinitionDto {
  @ApiProperty()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => FlowNodeDto)
  nodes: FlowNodeDto[];

  @ApiProperty()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => FlowEdgeDto)
  edges: FlowEdgeDto[];

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  variables?: Record<string, VariableConfigDto>;

  @ApiPropertyOptional()
  @IsOptional()
  @ValidateNested()
  @Type(() => FlowSettingsDto)
  settings?: FlowSettingsDto;
}

export class ViewportDto {
  @ApiProperty()
  @IsNumber()
  x: number;

  @ApiProperty()
  @IsNumber()
  y: number;

  @ApiProperty()
  @IsNumber()
  @Min(0.1)
  @Max(5)
  zoom: number;
}

export class GridConfigDto {
  @ApiProperty()
  @IsBoolean()
  enabled: boolean;

  @ApiProperty()
  @IsNumber()
  @Min(5)
  @Max(100)
  size: number;
}

export class CanvasConfigDto {
  @ApiProperty()
  @ValidateNested()
  @Type(() => ViewportDto)
  viewport: ViewportDto;

  @ApiProperty()
  @ValidateNested()
  @Type(() => GridConfigDto)
  grid: GridConfigDto;

  @ApiProperty()
  @IsString()
  theme: string;
}

export class GroupConfigDto {
  @ApiProperty()
  @IsUUID()
  id: string;

  @ApiProperty()
  @IsString()
  name: string;

  @ApiProperty()
  @IsString()
  color: string;

  @ApiProperty()
  @IsArray()
  @IsUUID('4', { each: true })
  nodes: string[];

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  collapsed?: boolean;
}

export class AnnotationConfigDto {
  @ApiProperty()
  @IsUUID()
  id: string;

  @ApiProperty()
  @IsString()
  text: string;

  @ApiProperty()
  @ValidateNested()
  @Type(() => PositionDto)
  position: PositionDto;

  @ApiProperty()
  @IsString()
  color: string;
}

export class FlowUiDto {
  @ApiPropertyOptional()
  @IsOptional()
  @ValidateNested()
  @Type(() => CanvasConfigDto)
  canvas?: CanvasConfigDto;

  @ApiPropertyOptional()
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => GroupConfigDto)
  groups?: GroupConfigDto[];

  @ApiPropertyOptional()
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => AnnotationConfigDto)
  annotations?: AnnotationConfigDto[];
}

export class VersioningConfigDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  currentVersion?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsArray()
  versions?: any[];

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  autoDeploy?: boolean;

  @ApiPropertyOptional({ enum: ['blue_green', 'rolling', 'canary', 'recreate'] })
  @IsOptional()
  @IsEnum(['blue_green', 'rolling', 'canary', 'recreate'])
  deploymentStrategy?: 'blue_green' | 'rolling' | 'canary' | 'recreate';
}

export class SchedulingConfigDto {
  @ApiProperty()
  @IsBoolean()
  enabled: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  cron?: string | null;

  @ApiProperty()
  @IsString()
  timezone: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  startDate?: string | null;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  endDate?: string | null;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  maxRuns?: number | null;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  catchUp?: boolean;
}

export class CreateFlowDto {
  @ApiProperty()
  @IsString()
  @Min(1)
  @Max(255)
  name: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  description?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  tags?: string[];

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  templateId?: string;

  @ApiProperty()
  @ValidateNested()
  @Type(() => FlowDefinitionDto)
  definition: FlowDefinitionDto;

  @ApiPropertyOptional()
  @IsOptional()
  @ValidateNested()
  @Type(() => FlowUiDto)
  ui?: FlowUiDto;

  @ApiPropertyOptional()
  @IsOptional()
  @ValidateNested()
  @Type(() => VersioningConfigDto)
  versioning?: VersioningConfigDto;

  @ApiPropertyOptional()
  @IsOptional()
  @ValidateNested()
  @Type(() => SchedulingConfigDto)
  scheduling?: SchedulingConfigDto;

  @ApiPropertyOptional()
  @IsOptional()
  @ValidateNested()
  @Type(() => MonitoringConfigDto)
  monitoring?: MonitoringConfigDto;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  metadata?: Record<string, any>;
}

export class UpdateFlowDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @Min(1)
  @Max(255)
  name?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  description?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  tags?: string[];

  @ApiPropertyOptional()
  @IsOptional()
  @ValidateNested()
  @Type(() => FlowDefinitionDto)
  definition?: FlowDefinitionDto;

  @ApiPropertyOptional()
  @IsOptional()
  @ValidateNested()
  @Type(() => FlowUiDto)
  ui?: FlowUiDto;

  @ApiPropertyOptional()
  @IsOptional()
  @ValidateNested()
  @Type(() => VersioningConfigDto)
  versioning?: VersioningConfigDto;

  @ApiPropertyOptional()
  @IsOptional()
  @ValidateNested()
  @Type(() => SchedulingConfigDto)
  scheduling?: SchedulingConfigDto;

  @ApiPropertyOptional()
  @IsOptional()
  @ValidateNested()
  @Type(() => MonitoringConfigDto)
  monitoring?: MonitoringConfigDto;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  metadata?: Record<string, any>;
}

export class ExecuteFlowDto {
  @ApiProperty()
  @IsObject()
  input: Record<string, any>;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  variables?: Record<string, any>;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  headers?: Record<string, string>;

  @ApiPropertyOptional({ enum: ['manual', 'scheduled', 'event', 'webhook', 'api'] })
  @IsOptional()
  @IsString()
  triggerType?: 'manual' | 'scheduled' | 'event' | 'webhook' | 'api';
}

export class TemplateConnectorDto {
  @ApiProperty()
  @IsUUID()
  connectorId: string;

  @ApiProperty()
  @IsString()
  name: string;

  @ApiProperty()
  @IsString()
  version: string;

  @ApiProperty()
  @IsBoolean()
  required: boolean;
}

export class UseCaseDto {
  @ApiProperty()
  @IsString()
  name: string;

  @ApiProperty()
  @IsString()
  description: string;

  @ApiProperty()
  @IsString()
  industry: string;

  @ApiProperty()
  @IsString()
  complexity: string;

  @ApiProperty()
  @IsNumber()
  @Min(1)
  estimatedSetupTimeMinutes: number;

  @ApiProperty()
  @IsArray()
  @IsString({ each: true })
  prerequisites: string[];
}

export class ParameterDto {
  @ApiProperty()
  @IsString()
  key: string;

  @ApiProperty()
  @IsString()
  label: string;

  @ApiProperty()
  @IsString()
  type: string;

  @ApiProperty()
  @IsString()
  description: string;

  @ApiProperty()
  @IsBoolean()
  required: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  defaultValue?: any;

  @ApiPropertyOptional()
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => OptionDto)
  options?: OptionDto[];

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  validation?: Record<string, any>;
}

export class CreateMarketplaceTemplateDto {
  @ApiProperty()
  @IsString()
  @Min(1)
  @Max(255)
  name: string;

  @ApiProperty()
  @IsString()
  @Min(1)
  @Max(100)
  slug: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  description?: string;

  @ApiProperty()
  @IsString()
  @Min(1)
  @Max(100)
  category: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  tags?: string[];

  @ApiProperty()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => TemplateConnectorDto)
  connectors: TemplateConnectorDto[];

  @ApiProperty()
  @IsObject()
  flowTemplate: Record<string, any>;

  @ApiProperty()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => ParameterDto)
  parameters: ParameterDto[];

  @ApiProperty()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => UseCaseDto)
  useCases: UseCaseDto[];

  @ApiPropertyOptional()
  @IsOptional()
  @ValidateNested()
  @Type(() => MarketplaceConfigDto)
  marketplace?: MarketplaceConfigDto;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  metadata?: Record<string, any>;
}

export class ConnectorQueryDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  search?: string;

  @ApiPropertyOptional({ enum: ConnectorCategory })
  @IsOptional()
  @IsEnum(ConnectorCategory)
  category?: ConnectorCategory;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  subcategory?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  provider?: string;

  @ApiPropertyOptional({ enum: ConnectorStatus })
  @IsOptional()
  @IsEnum(ConnectorStatus)
  status?: ConnectorStatus;

  @ApiPropertyOptional({ enum: ConnectorVisibility })
  @IsOptional()
  @IsEnum(ConnectorVisibility)
  visibility?: ConnectorVisibility;

  @ApiPropertyOptional()
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  tags?: string[];

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  verified?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  featured?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  @Min(1)
  @Type(() => Number)
  page?: number = 1;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  @Min(1)
  @Max(100)
  @Type(() => Number)
  limit?: number = 20;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  sortBy?: string = 'createdAt';

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  sortOrder?: 'ASC' | 'DESC' = 'DESC';
}

export class FlowQueryDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  search?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  status?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  templateId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  @Min(1)
  @Type(() => Number)
  page?: number = 1;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  @Min(1)
  @Max(100)
  @Type(() => Number)
  limit?: number = 20;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  sortBy?: string = 'updatedAt';

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  sortOrder?: 'ASC' | 'DESC' = 'DESC';
}

export class ExecutionQueryDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  flowId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  status?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  startDate?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  endDate?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  @Min(1)
  @Type(() => Number)
  page?: number = 1;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  @Min(1)
  @Max(100)
  @Type(() => Number)
  limit?: number = 20;
}

export class TemplateQueryDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  search?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  category?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  status?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  featured?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  @Min(1)
  @Type(() => Number)
  page?: number = 1;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  @Min(1)
  @Max(100)
  @Type(() => Number)
  limit?: number = 20;
}

export class ReviewDto {
  @ApiProperty()
  @IsNumber()
  @Min(1)
  @Max(5)
  rating: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  title?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  content?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  ratings?: Record<string, number>;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  useCase?: Record<string, any>;
}

export class ConnectorResponseDto {
  @ApiProperty()
  id: string;

  @ApiProperty()
  name: string;

  @ApiProperty()
  slug: string;

  @ApiPropertyOptional()
  description?: string;

  @ApiProperty({ enum: ConnectorCategory })
  category: string;

  @ApiProperty()
  subcategories: string[];

  @ApiProperty()
  tags: string[];

  @ApiProperty({ enum: ConnectorStatus })
  status: ConnectorStatus;

  @ApiProperty({ enum: ConnectorVisibility })
  visibility: ConnectorVisibility;

  @ApiProperty()
  branding: BrandingDto;

  @ApiProperty()
  authentication: AuthenticationConfigDto;

  @ApiProperty()
  baseConfig: BaseConfigDto;

  @ApiProperty()
  triggers: TriggerConfigDto[];

  @ApiProperty()
  actions: ActionConfigDto[];

  @ApiProperty()
  objects: ObjectDefinitionDto[];

  @ApiProperty()
  dataMapping: DataMappingConfigDto;

  @ApiProperty()
  errorHandling: ErrorHandlingConfigDto;

  @ApiProperty()
  monitoring: MonitoringConfigDto;

  @ApiProperty()
  versioning: VersionConfigDto;

  @ApiProperty()
  dependencies: DependencyDto[];

  @ApiProperty()
  marketplace: MarketplaceConfigDto;

  @ApiProperty()
  documentation: DocumentationConfigDto;

  @ApiProperty()
  installCount: number;

  @ApiProperty()
  activeInstallCount: number;

  @ApiProperty()
  rating: number;

  @ApiProperty()
  reviewCount: number;

  @ApiProperty()
  downloadCount: number;

  @ApiProperty()
  viewCount: number;

  @ApiProperty()
  metadata: Record<string, any>;

  @ApiPropertyOptional()
  publishedAt?: Date;

  @ApiPropertyOptional()
  lastUpdatedAt?: Date;

  @ApiProperty()
  createdAt: Date;

  @ApiProperty()
  updatedAt: Date;
}

export class VersionResponseDto {
  @ApiProperty()
  id: string;

  @ApiProperty()
  connectorId: string;

  @ApiProperty()
  version: string;

  @ApiPropertyOptional()
  changelog?: string;

  @ApiProperty()
  breakingChanges: boolean;

  @ApiPropertyOptional()
  migrationGuide?: string;

  @ApiProperty()
  minPlatformVersion: string;

  @ApiProperty()
  deprecated: boolean;

  @ApiPropertyOptional()
  sunsetDate?: Date;

  @ApiProperty()
  artifacts: ArtifactDto;

  @ApiProperty()
  metadata: Record<string, any>;

  @ApiPropertyOptional()
  releasedAt?: Date;

  @ApiProperty()
  createdAt: Date;
}

export class FlowResponseDto {
  @ApiProperty()
  id: string;

  @ApiProperty()
  name: string;

  @ApiPropertyOptional()
  description?: string;

  @ApiProperty()
  tags: string[];

  @ApiProperty()
  status: string;

  @ApiProperty()
  definition: FlowDefinitionDto;

  @ApiProperty()
  ui: FlowUiDto;

  @ApiProperty()
  versioning: VersionConfigDto;

  @ApiProperty()
  scheduling: SchedulingConfigDto;

  @ApiProperty()
  monitoring: MonitoringConfigDto;

  @ApiProperty()
  executionCount: number;

  @ApiProperty()
  successCount: number;

  @ApiProperty()
  errorCount: number;

  @ApiProperty()
  avgExecutionTimeMs: number;

  @ApiPropertyOptional()
  lastExecutedAt?: Date;

  @ApiPropertyOptional()
  lastSuccessAt?: Date;

  @ApiPropertyOptional()
  lastErrorAt?: Date;

  @ApiProperty()
  metadata: Record<string, any>;

  @ApiProperty()
  createdAt: Date;

  @ApiProperty()
  updatedAt: Date;
}

export class ExecutionResponseDto {
  @ApiProperty()
  id: string;

  @ApiProperty()
  flowId: string;

  @ApiProperty()
  organizationId: string;

  @ApiProperty()
  trigger: Record<string, any>;

  @ApiProperty()
  status: string;

  @ApiProperty()
  input: Record<string, any>;

  @ApiProperty()
  output: Record<string, any>;

  @ApiProperty()
  nodeExecutions: Record<string, any>[];

  @ApiProperty()
  variables: Record<string, any>;

  @ApiProperty()
  totalNodes: number;

  @ApiProperty()
  completedNodes: number;

  @ApiProperty()
  failedNodes: number;

  @ApiProperty()
  executionTimeMs: number;

  @ApiProperty()
  costUsd: number;

  @ApiProperty()
  errorDetails: Record<string, any>;

  @ApiPropertyOptional()
  startedAt?: Date;

  @ApiPropertyOptional()
  completedAt?: Date;

  @ApiProperty()
  queuedAt: Date;

  @ApiProperty()
  createdAt: Date;

  @ApiProperty()
  updatedAt: Date;
}

export class InstallationResponseDto {
  @ApiProperty()
  id: string;

  @ApiProperty()
  connectorId: string;

  @ApiProperty()
  organizationId: string;

  @ApiProperty()
  installedById: string;

  @ApiPropertyOptional()
  connectionId?: string;

  @ApiProperty()
  version: string;

  @ApiProperty()
  configuration: Record<string, any>;

  @ApiProperty()
  credentials: Record<string, any>;

  @ApiProperty()
  customMappings: Record<string, any>;

  @ApiProperty()
  enabledFeatures: Record<string, any>;

  @ApiProperty()
  limits: Record<string, any>;

  @ApiProperty()
  status: Record<string, any>;

  @ApiProperty()
  subscription: Record<string, any>;

  @ApiProperty()
  usage: Record<string, any>;

  @ApiProperty()
  metadata: Record<string, any>;

  @ApiPropertyOptional()
  uninstalledAt?: Date;

  @ApiProperty()
  createdAt: Date;

  @ApiProperty()
  updatedAt: Date;
}

export class TemplateResponseDto {
  @ApiProperty()
  id: string;

  @ApiProperty()
  name: string;

  @ApiProperty()
  slug: string;

  @ApiPropertyOptional()
  description?: string;

  @ApiProperty()
  category: string;

  @ApiProperty()
  tags: string[];

  @ApiProperty()
  connectors: TemplateConnectorDto[];

  @ApiProperty()
  flowTemplate: Record<string, any>;

  @ApiProperty()
  parameters: ParameterDto[];

  @ApiProperty()
  useCases: UseCaseDto[];

  @ApiProperty()
  marketplace: MarketplaceConfigDto;

  @ApiProperty()
  installCount: number;

  @ApiProperty()
  rating: number;

  @ApiProperty()
  reviewCount: number;

  @ApiProperty()
  status: string;

  @ApiProperty()
  metadata: Record<string, any>;

  @ApiPropertyOptional()
  publishedAt?: Date;

  @ApiProperty()
  createdAt: Date;

  @ApiProperty()
  updatedAt: Date;
}

export class PaginatedResponseDto<T> {
  @ApiProperty()
  data: T[];

  @ApiProperty()
  total: number;

  @ApiProperty()
  page: number;

  @ApiProperty()
  limit: number;

  @ApiProperty()
  totalPages: number;
}
