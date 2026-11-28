import { IsString, IsOptional, IsEnum, IsUrl, IsObject, IsBoolean, IsUUID } from 'class-validator';
import { WebhookEventType, WebhookStatus } from '../entities/erp-webhook.entity';

export class CreateWebhookDto {
  @IsUUID()
  integrationId: string;

  @IsString()
  webhookName: string;

  @IsEnum(WebhookEventType)
  eventType: WebhookEventType;

  @IsUrl()
  callbackUrl: string;

  @IsOptional()
  @IsString()
  secret?: string;

  @IsOptional()
  @IsObject()
  headers?: Record<string, string>;

  @IsOptional()
  @IsObject()
  retryPolicy?: {
    maxRetries: number;
    retryIntervals: number[];
    backoffMultiplier: number;
  };

  @IsOptional()
  @IsObject()
  filterConditions?: Record<string, any>;

  @IsOptional()
  @IsString()
  payloadTemplate?: string;
}

export class UpdateWebhookDto {
  @IsOptional()
  @IsString()
  webhookName?: string;

  @IsOptional()
  @IsEnum(WebhookEventType)
  eventType?: WebhookEventType;

  @IsOptional()
  @IsUrl()
  callbackUrl?: string;

  @IsOptional()
  @IsString()
  secret?: string;

  @IsOptional()
  @IsObject()
  headers?: Record<string, string>;

  @IsOptional()
  @IsObject()
  retryPolicy?: {
    maxRetries: number;
    retryIntervals: number[];
    backoffMultiplier: number;
  };

  @IsOptional()
  @IsObject()
  filterConditions?: Record<string, any>;

  @IsOptional()
  @IsString()
  payloadTemplate?: string;

  @IsOptional()
  isActive?: boolean;
}

export class TestWebhookDto {
  @IsOptional()
  @IsObject()
  payload?: Record<string, any>;
}

export class WebhookQueryDto {
  @IsOptional()
  @IsEnum(WebhookEventType)
  eventType?: WebhookEventType;

  @IsOptional()
  @IsEnum(WebhookStatus)
  status?: WebhookStatus;

  @IsOptional()
  isActive?: boolean;
}