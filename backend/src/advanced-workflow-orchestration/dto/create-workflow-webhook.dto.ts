import {
  IsString,
  IsOptional,
  IsEnum,
  IsObject,
  ValidateNested,
  IsNumber,
  IsBoolean,
  IsUUID,
  Min,
  Max,
  IsUrl,
  IsArray,
  IsISO8601,
} from 'class-validator';
import { Type, Transform } from 'class-transformer';
import { WebhookEventType, WebhookAuthType, WebhookDeliveryStatus } from '../entities/workflow-webhook.entity';

export class WebhookAuthConfigDto {
  @IsOptional()
  @IsString()
  token?: string;

  @IsOptional()
  @IsString()
  apiKey?: string;

  @IsOptional()
  @IsString()
  apiKeyHeader?: string = 'X-API-Key';

  @IsOptional()
  @IsString()
  hmacSecret?: string;

  @IsOptional()
  @IsString()
  username?: string;

  @IsOptional()
  @IsString()
  password?: string;

  @IsOptional()
  @IsString()
  oauth2ClientId?: string;

  @IsOptional()
  @IsString()
  oauth2ClientSecret?: string;

  @IsOptional()
  @IsString()
  oauth2TokenUrl?: string;

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  oauth2Scopes?: string[];

  @IsOptional()
  @IsString()
  certPath?: string;

  @IsOptional()
  @IsString()
  keyPath?: string;
}

export class WebhookEventFilterDto {
  @IsOptional()
  @IsArray()
  @IsUUID('4', { each: true })
  workflowDefinitionIds?: string[];

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  nodeTypes?: string[];

  @IsOptional()
  @IsArray()
  @IsUUID('4', { each: true })
  nodeIds?: string[];

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  tags?: string[];

  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => CustomConditionDto)
  customConditions?: CustomConditionDto[];
}

export class CustomConditionDto {
  @IsString()
  field: string;

  @IsString()
  operator: 'eq' | 'neq' | 'contains' | 'gt' | 'lt' | 'gte' | 'lte' | 'in' | 'nin';

  @IsOptional()
  value?: any;
}

export class WebhookPayloadTemplateDto {
  @IsString()
  template: string;

  @IsObject()
  variables: Record<string, { type: string; path: string; default?: any }>;

  @IsOptional()
  @IsBoolean()
  includeFullExecution?: boolean = false;

  @IsOptional()
  @IsBoolean()
  includeNodeOutputs?: boolean = true;

  @IsOptional()
  @IsBoolean()
  includeVariables?: boolean = true;
}

export class WebhookRetryPolicyDto {
  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(10)
  @Type(() => Number)
  maxRetries?: number = 3;

  @IsOptional()
  @IsNumber()
  @Min(100)
  @Type(() => Number)
  initialDelayMs?: number = 1000;

  @IsOptional()
  @IsNumber()
  @Min(1000)
  @Type(() => Number)
  maxDelayMs?: number = 60000;

  @IsOptional()
  @IsNumber()
  @Min(1)
  @Max(10)
  @Type(() => Number)
  backoffMultiplier?: number = 2;

  @IsOptional()
  @IsArray()
  @IsNumber({}, { each: true })
  retryableStatusCodes?: number[];

  @IsOptional()
  @IsArray()
  @IsNumber({}, { each: true })
  nonRetryableStatusCodes?: number[];
}

export class CreateWorkflowWebhookDto {
  @IsOptional()
  @IsUUID()
  workflowDefinitionId?: string;

  @IsString()
  name: string;

  @IsOptional()
  @IsString()
  description?: string;

  @IsUrl()
  url: string;

  @IsOptional()
  @IsEnum(WebhookAuthType)
  authType?: WebhookAuthType = WebhookAuthType.NONE;

  @IsOptional()
  @IsObject()
  @ValidateNested()
  @Type(() => WebhookAuthConfigDto)
  authConfig?: WebhookAuthConfigDto;

  @IsArray()
  @IsEnum(WebhookEventType, { each: true })
  eventTypes: WebhookEventType[];

  @IsOptional()
  @IsObject()
  @ValidateNested()
  @Type(() => WebhookEventFilterDto)
  eventFilter?: WebhookEventFilterDto;

  @IsOptional()
  @IsObject()
  @ValidateNested()
  @Type(() => WebhookPayloadTemplateDto)
  payloadTemplate?: WebhookPayloadTemplateDto;

  @IsOptional()
  @IsObject()
  headers?: Record<string, string>;

  @IsOptional()
  @IsObject()
  queryParams?: Record<string, string>;

  @IsOptional()
  @IsNumber()
  @Min(1000)
  @Max(300000)
  @Type(() => Number)
  timeoutMs?: number = 30000;

  @IsOptional()
  @IsObject()
  @ValidateNested()
  @Type(() => WebhookRetryPolicyDto)
  retryPolicy?: WebhookRetryPolicyDto;

  @IsOptional()
  @IsBoolean()
  isActive?: boolean = true;

  @IsOptional()
  @IsBoolean()
  verifySsl?: boolean = true;
}

export class UpdateWorkflowWebhookDto {
  @IsOptional()
  @IsString()
  name?: string;

  @IsOptional()
  @IsString()
  description?: string;

  @IsOptional()
  @IsUrl()
  url?: string;

  @IsOptional()
  @IsEnum(WebhookAuthType)
  authType?: WebhookAuthType;

  @IsOptional()
  @IsObject()
  @ValidateNested()
  @Type(() => WebhookAuthConfigDto)
  authConfig?: WebhookAuthConfigDto;

  @IsOptional()
  @IsArray()
  @IsEnum(WebhookEventType, { each: true })
  eventTypes?: WebhookEventType[];

  @IsOptional()
  @IsObject()
  @ValidateNested()
  @Type(() => WebhookEventFilterDto)
  eventFilter?: WebhookEventFilterDto;

  @IsOptional()
  @IsObject()
  @ValidateNested()
  @Type(() => WebhookPayloadTemplateDto)
  payloadTemplate?: WebhookPayloadTemplateDto;

  @IsOptional()
  @IsObject()
  headers?: Record<string, string>;

  @IsOptional()
  @IsObject()
  queryParams?: Record<string, string>;

  @IsOptional()
  @IsNumber()
  @Min(1000)
  @Max(300000)
  @Type(() => Number)
  timeoutMs?: number;

  @IsOptional()
  @IsObject()
  @ValidateNested()
  @Type(() => WebhookRetryPolicyDto)
  retryPolicy?: WebhookRetryPolicyDto;

  @IsOptional()
  @IsBoolean()
  isActive?: boolean;

  @IsOptional()
  @IsBoolean()
  verifySsl?: boolean;
}

export class WebhookDeliveryQueryDto {
  @IsOptional()
  @IsUUID()
  webhookId?: string;

  @IsOptional()
  @IsUUID()
  workflowExecutionId?: string;

  @IsOptional()
  @IsUUID()
  nodeExecutionId?: string;

  @IsOptional()
  @IsEnum(WebhookEventType)
  eventType?: WebhookEventType;

  @IsOptional()
  @IsEnum(WebhookDeliveryStatus)
  status?: WebhookDeliveryStatus;

  // IsDateString is an alias of IsISO8601 in class-validator; the explicit
  // name resolves cleanly across every installed version of the package.
  @IsOptional()
  @IsISO8601()
  attemptedAfter?: string;

  @IsOptional()
  @IsISO8601()
  attemptedBefore?: string;

  @IsOptional()
  @IsNumber()
  @Min(1)
  @Max(100)
  @Type(() => Number)
  limit?: number = 20;

  @IsOptional()
  @IsNumber()
  @Min(0)
  @Type(() => Number)
  offset?: number = 0;

  @IsOptional()
  @IsString()
  sortBy?: 'attemptedAt' | 'deliveredAt' | 'durationMs';

  @IsOptional()
  @IsString()
  sortOrder?: 'ASC' | 'DESC';
}

export class TestWebhookDto {
  @IsObject()
  testPayload: Record<string, any>;

  @IsOptional()
  @IsEnum(WebhookEventType)
  eventType?: WebhookEventType = WebhookEventType.CUSTOM;
}