import {
  IsString,
  IsOptional,
  IsEnum,
  IsUUID,
  IsNumber,
  IsDateString,
  IsArray,
  ValidateNested,
  IsObject,
  Min,
  Max,
  IsBoolean,
  IsEmail,
  IsInt,
} from 'class-validator';
import { Type } from 'class-transformer';
import {
  NotificationChannel,
  TemplateType,
  CampaignStatus,
  ABTestStatus,
} from '../entities/notification-hub.entity';

export enum NotificationPriority {
  LOW = 'low',
  NORMAL = 'normal',
  HIGH = 'high',
  URGENT = 'urgent',
}

export enum TemplateStatus {
  DRAFT = 'draft',
  ACTIVE = 'active',
  ARCHIVED = 'archived',
}

export enum CampaignType {
  ONE_TIME = 'one_time',
  RECURRING = 'recurring',
  TRIGGERED = 'triggered',
}

export enum DeliveryStatus {
  PENDING = 'pending',
  QUEUED = 'queued',
  SENT = 'sent',
  DELIVERED = 'delivered',
  FAILED = 'failed',
  BOUNCED = 'bounced',
  OPENED = 'opened',
  CLICKED = 'clicked',
}

export enum ABTestWinnerCriteria {
  OPEN_RATE = 'open_rate',
  CLICK_RATE = 'click_rate',
  CONVERSION_RATE = 'conversion_rate',
  REVENUE = 'revenue',
}

// Template DTOs
export class CreateNotificationTemplateDto {
  @IsString()
  template_key: string;

  @IsString()
  name: string;

  @IsOptional()
  @IsString()
  description?: string;

  @IsEnum(TemplateType)
  type: TemplateType;

  @IsEnum(NotificationChannel)
  channel: NotificationChannel;

  @IsOptional()
  @IsString()
  subject?: string;

  @IsString()
  content: string;

  @IsOptional()
  @IsString()
  html_content?: string;

  @IsOptional()
  @IsString()
  text_content?: string;

  @IsOptional()
  @IsObject()
  variables?: Record<string, any>;

  @IsOptional()
  @IsObject()
  layout?: Record<string, any>;

  @IsOptional()
  @IsObject()
  metadata?: Record<string, any>;
}

export class UpdateNotificationTemplateDto {
  @IsOptional()
  @IsString()
  name?: string;

  @IsOptional()
  @IsString()
  description?: string;

  @IsOptional()
  @IsEnum(TemplateType)
  type?: TemplateType;

  @IsOptional()
  @IsEnum(NotificationChannel)
  channel?: NotificationChannel;

  @IsOptional()
  @IsString()
  subject?: string;

  @IsOptional()
  @IsString()
  content?: string;

  @IsOptional()
  @IsString()
  html_content?: string;

  @IsOptional()
  @IsString()
  text_content?: string;

  @IsOptional()
  @IsObject()
  variables?: Record<string, any>;

  @IsOptional()
  @IsObject()
  layout?: Record<string, any>;

  @IsOptional()
  @IsObject()
  metadata?: Record<string, any>;

  @IsOptional()
  @IsEnum(TemplateStatus)
  status?: TemplateStatus;
}

export class NotificationTemplateQueryDto {
  @IsOptional()
  @IsEnum(TemplateType)
  type?: TemplateType;

  @IsOptional()
  @IsEnum(NotificationChannel)
  channel?: NotificationChannel;

  @IsOptional()
  @IsEnum(TemplateStatus)
  status?: TemplateStatus;

  @IsOptional()
  @IsString()
  template_key?: string;

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(100)
  limit?: number = 50;

  @IsOptional()
  @IsInt()
  @Min(0)
  offset?: number = 0;
}

export class RenderTemplateDto {
  @IsUUID()
  template_id: string;

  @IsObject()
  variables: Record<string, any>;

  @IsOptional()
  @IsString()
  locale?: string;
}

// Campaign DTOs
export class CreateNotificationCampaignDto {
  @IsString()
  campaign_key: string;

  @IsString()
  name: string;

  @IsOptional()
  @IsString()
  description?: string;

  @IsEnum(CampaignType)
  type: CampaignType;

  @IsOptional()
  @IsUUID()
  template_id?: string;

  @IsOptional()
  @IsObject()
  audience?: Record<string, any>;

  @IsOptional()
  @IsObject()
  segmentation?: Record<string, any>;

  @IsOptional()
  @IsObject()
  schedule?: Record<string, any>;

  @IsOptional()
  @IsObject()
  ab_test_config?: Record<string, any>;

  @IsOptional()
  @IsObject()
  variants?: Record<string, any>;

  @IsOptional()
  @IsObject()
  tracking?: Record<string, any>;

  @IsOptional()
  @IsObject()
  metadata?: Record<string, any>;
}

export class UpdateNotificationCampaignDto {
  @IsOptional()
  @IsString()
  name?: string;

  @IsOptional()
  @IsString()
  description?: string;

  @IsOptional()
  @IsEnum(CampaignType)
  type?: CampaignType;

  @IsOptional()
  @IsUUID()
  template_id?: string;

  @IsOptional()
  @IsObject()
  audience?: Record<string, any>;

  @IsOptional()
  @IsObject()
  segmentation?: Record<string, any>;

  @IsOptional()
  @IsObject()
  schedule?: Record<string, any>;

  @IsOptional()
  @IsObject()
  ab_test_config?: Record<string, any>;

  @IsOptional()
  @IsObject()
  variants?: Record<string, any>;

  @IsOptional()
  @IsObject()
  tracking?: Record<string, any>;

  @IsOptional()
  @IsObject()
  metadata?: Record<string, any>;

  @IsOptional()
  @IsEnum(CampaignStatus)
  status?: CampaignStatus;
}

export class NotificationCampaignQueryDto {
  @IsOptional()
  @IsEnum(CampaignType)
  type?: CampaignType;

  @IsOptional()
  @IsEnum(CampaignStatus)
  status?: CampaignStatus;

  @IsOptional()
  @IsUUID()
  template_id?: string;

  @IsOptional()
  @IsString()
  campaign_key?: string;

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(100)
  limit?: number = 50;

  @IsOptional()
  @IsInt()
  @Min(0)
  offset?: number = 0;
}

export class StartCampaignDto {
  @IsOptional()
  @IsDateString()
  scheduled_at?: Date;
}

export class PauseCampaignDto {
  @IsOptional()
  @IsString()
  reason?: string;
}

export class CancelCampaignDto {
  @IsOptional()
  @IsString()
  reason?: string;
}

// A/B Test DTOs
export class CreateABTestDto {
  @IsString()
  test_key: string;

  @IsString()
  name: string;

  @IsOptional()
  @IsString()
  description?: string;

  @IsUUID()
  campaign_id: string;

  @IsOptional()
  @IsEnum(ABTestWinnerCriteria)
  winner_criteria?: ABTestWinnerCriteria = ABTestWinnerCriteria.OPEN_RATE;

  @IsObject()
  variants: Record<string, any>;

  @IsOptional()
  @IsInt()
  @Min(10)
  sample_size?: number = 100;

  @IsOptional()
  @IsNumber()
  @Min(50)
  @Max(99.9)
  confidence_level?: number = 95;

  @IsOptional()
  @IsObject()
  metadata?: Record<string, any>;
}

export class UpdateABTestDto {
  @IsOptional()
  @IsString()
  name?: string;

  @IsOptional()
  @IsString()
  description?: string;

  @IsOptional()
  @IsEnum(ABTestWinnerCriteria)
  winner_criteria?: ABTestWinnerCriteria;

  @IsOptional()
  @IsObject()
  variants?: Record<string, any>;

  @IsOptional()
  @IsInt()
  @Min(10)
  sample_size?: number;

  @IsOptional()
  @IsNumber()
  @Min(50)
  @Max(99.9)
  confidence_level?: number;

  @IsOptional()
  @IsObject()
  metadata?: Record<string, any>;

  @IsOptional()
  @IsEnum(ABTestStatus)
  status?: ABTestStatus;
}

export class ABTestQueryDto {
  @IsOptional()
  @IsUUID()
  campaign_id?: string;

  @IsOptional()
  @IsEnum(ABTestStatus)
  status?: ABTestStatus;

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(100)
  limit?: number = 50;

  @IsOptional()
  @IsInt()
  @Min(0)
  offset?: number = 0;
}

// Delivery DTOs
export class SendNotificationDto {
  @IsOptional()
  @IsUUID()
  template_id?: string;

  @IsOptional()
  @IsUUID()
  campaign_id?: string;

  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => RecipientDto)
  recipients: RecipientDto[];

  @IsEnum(NotificationChannel)
  channel: NotificationChannel;

  @IsOptional()
  @IsString()
  subject?: string;

  @IsOptional()
  @IsString()
  content?: string;

  @IsOptional()
  @IsObject()
  variables?: Record<string, any>;

  @IsOptional()
  @IsEnum(NotificationPriority)
  priority?: NotificationPriority = NotificationPriority.NORMAL;

  @IsOptional()
  @IsDateString()
  scheduled_at?: Date;

  @IsOptional()
  @IsObject()
  metadata?: Record<string, any>;
}

export class RecipientDto {
  @IsOptional()
  @IsUUID()
  user_id?: string;

  @IsOptional()
  @IsEmail()
  email?: string;

  @IsOptional()
  @IsString()
  phone?: string;

  @IsOptional()
  @IsObject()
  variables?: Record<string, any>;
}

export class CampaignDeliveryQueryDto {
  @IsOptional()
  @IsUUID()
  campaign_id?: string;

  @IsOptional()
  @IsUUID()
  recipient_id?: string;

  @IsOptional()
  @IsEnum(DeliveryStatus)
  status?: DeliveryStatus;

  @IsOptional()
  @IsEnum(NotificationChannel)
  channel?: NotificationChannel;

  @IsOptional()
  @IsDateString()
  sent_at_from?: Date;

  @IsOptional()
  @IsDateString()
  sent_at_to?: Date;

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(100)
  limit?: number = 50;

  @IsOptional()
  @IsInt()
  @Min(0)
  offset?: number = 0;
}

// Preference DTOs
export class UpdateNotificationPreferenceDto {
  @IsOptional()
  @IsObject()
  channel_preferences?: Record<string, any>;

  @IsOptional()
  @IsObject()
  type_preferences?: Record<string, any>;

  @IsOptional()
  @IsObject()
  frequency_preferences?: Record<string, any>;

  @IsOptional()
  @IsObject()
  quiet_hours?: Record<string, any>;

  @IsOptional()
  @IsObject()
  metadata?: Record<string, any>;
}

// Provider Config DTOs
export class CreateProviderConfigDto {
  @IsEnum(NotificationChannel)
  channel: NotificationChannel;

  @IsString()
  provider: string;

  @IsOptional()
  @IsObject()
  config?: Record<string, any>;

  @IsOptional()
  @IsObject()
  credentials?: Record<string, any>;

  @IsOptional()
  @IsBoolean()
  is_active?: boolean = true;

  @IsOptional()
  @IsBoolean()
  is_default?: boolean = false;

  @IsOptional()
  @IsObject()
  rate_limits?: Record<string, any>;

  @IsOptional()
  @IsObject()
  metadata?: Record<string, any>;
}

export class UpdateProviderConfigDto {
  @IsOptional()
  @IsObject()
  config?: Record<string, any>;

  @IsOptional()
  @IsObject()
  credentials?: Record<string, any>;

  @IsOptional()
  @IsBoolean()
  is_active?: boolean;

  @IsOptional()
  @IsBoolean()
  is_default?: boolean;

  @IsOptional()
  @IsObject()
  rate_limits?: Record<string, any>;

  @IsOptional()
  @IsObject()
  metadata?: Record<string, any>;
}

export class ProviderConfigQueryDto {
  @IsOptional()
  @IsEnum(NotificationChannel)
  channel?: NotificationChannel;

  @IsOptional()
  @IsString()
  provider?: string;

  @IsOptional()
  @IsBoolean()
  is_active?: boolean;

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(100)
  limit?: number = 50;

  @IsOptional()
  @IsInt()
  @Min(0)
  offset?: number = 0;
}

// Suppression List DTOs
export class AddToSuppressionListDto {
  @IsOptional()
  @IsEmail()
  email?: string;

  @IsOptional()
  @IsString()
  phone?: string;

  @IsEnum(['BOUNCE', 'COMPLAINT', 'UNSUBSCRIBE', 'MANUAL'])
  reason: string;

  @IsOptional()
  @IsString()
  details?: string;
}

export class SuppressionListQueryDto {
  @IsOptional()
  @IsEmail()
  email?: string;

  @IsOptional()
  @IsString()
  phone?: string;

  @IsOptional()
  @IsString()
  reason?: string;

  @IsOptional()
  @IsBoolean()
  is_active?: boolean;

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(100)
  limit?: number = 50;

  @IsOptional()
  @IsInt()
  @Min(0)
  offset?: number = 0;
}

// Statistics DTOs
export class NotificationStatsDto {
  @IsOptional()
  @IsDateString()
  date_from?: Date;

  @IsOptional()
  @IsDateString()
  date_to?: Date;
}

export class CampaignStatsDto {
  @IsOptional()
  @IsDateString()
  date_from?: Date;

  @IsOptional()
  @IsDateString()
  date_to?: Date;
}

export class TemplateStatsDto {
  @IsOptional()
  @IsDateString()
  date_from?: Date;

  @IsOptional()
  @IsDateString()
  date_to?: Date;
}

export class ChannelStatsDto {
  @IsOptional()
  @IsDateString()
  date_from?: Date;

  @IsOptional()
  @IsDateString()
  date_to?: Date;
}

// Webhook DTOs
export class WebhookEventDto {
  @IsString()
  event: string;

  @IsObject()
  data: Record<string, any>;

  @IsOptional()
  @IsString()
  timestamp?: string;

  @IsOptional()
  @IsString()
  signature?: string;
}

// Export/Import DTOs
export class ExportCampaignDto {
  @IsOptional()
  @IsEnum(['CSV', 'EXCEL', 'JSON'])
  format?: 'CSV' | 'EXCEL' | 'JSON' = 'CSV';

  @IsOptional()
  @ValidateNested()
  @Type(() => NotificationCampaignQueryDto)
  filters?: NotificationCampaignQueryDto;
}

export class ImportRecipientsDto {
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => RecipientDto)
  recipients: RecipientDto[];
}
