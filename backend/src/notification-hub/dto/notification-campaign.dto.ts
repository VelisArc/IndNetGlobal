import {
  IsString,
  IsOptional,
  IsEnum,
  IsObject,
  ValidateNested,
  IsArray,
  IsBoolean,
  IsNumber,
  IsUUID,
  Min,
  Max,
  IsDate,
} from 'class-validator';
import { Type } from 'class-transformer';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  CampaignType,
  CampaignStatus,
  CampaignPriority,
  AudienceType,
} from '../entities/notification-campaign.entity';

export class CampaignAudienceDto {
  @ApiProperty({ enum: AudienceType })
  @IsEnum(AudienceType)
  type: AudienceType;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  segmentId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  listId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  query?: Record<string, any>;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  behavioralCriteria?: Record<string, any>;

  @ApiPropertyOptional()
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  excludeSegments?: string[];

  @ApiPropertyOptional()
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  excludeLists?: string[];

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  @Min(1)
  maxRecipients?: number;
}

export class CampaignScheduleDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsDate()
  @Type(() => Date)
  startAt?: Date;

  @ApiPropertyOptional()
  @IsOptional()
  @IsDate()
  @Type(() => Date)
  endAt?: Date;

  @ApiProperty()
  @IsString()
  timezone: string;

  @ApiPropertyOptional()
  @IsOptional()
  @ValidateNested()
  @Type(() => Object)
  recurrence?: {
    frequency: 'daily' | 'weekly' | 'monthly' | 'yearly';
    interval: number;
    daysOfWeek?: number[];
    dayOfMonth?: number;
    endAfterOccurrences?: number;
  };

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  sendAtOptimalTime?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  @Min(1)
  @Max(10000)
  throttlePerMinute?: number;
}

export class CampaignABTestDto {
  @ApiProperty()
  @IsBoolean()
  enabled: boolean;

  @ApiProperty()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => Object)
  variants: Array<{
    id: string;
    name: string;
    weight: number;
    templateId: string;
    subject?: string;
  }>;

  @ApiProperty({ enum: ['open_rate', 'click_rate', 'conversion_rate'] })
  @IsString()
  winnerCriteria: string;

  @ApiProperty()
  @IsNumber()
  @Min(1)
  @Max(720)
  testDurationHours: number;

  @ApiProperty()
  @IsNumber()
  @Min(10)
  minSampleSize: number;

  @ApiProperty()
  @IsBoolean()
  autoSelectWinner: boolean;
}

export class CampaignTrackingDto {
  @ApiProperty()
  @IsBoolean()
  openTracking: boolean;

  @ApiProperty()
  @IsBoolean()
  clickTracking: boolean;

  @ApiProperty()
  @IsBoolean()
  unsubscribeTracking: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  customDomain?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  utmParameters?: Record<string, string>;
}

export class CampaignContentOverridesDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  subject?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  preheader?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  content?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  variables?: Record<string, any>;
}

export class CreateNotificationCampaignDto {
  @ApiProperty()
  @IsString()
  name: string;

  @ApiProperty()
  @IsString()
  displayName: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  description?: string;

  @ApiProperty({ enum: CampaignType })
  @IsEnum(CampaignType)
  type: CampaignType;

  @ApiPropertyOptional({ enum: CampaignStatus })
  @IsOptional()
  @IsEnum(CampaignStatus)
  status?: CampaignStatus;

  @ApiPropertyOptional({ enum: CampaignPriority })
  @IsOptional()
  @IsEnum(CampaignPriority)
  priority?: CampaignPriority;

  @ApiProperty()
  @IsUUID()
  templateId: string;

  @ApiProperty()
  @ValidateNested()
  @Type(() => CampaignAudienceDto)
  audience: CampaignAudienceDto;

  @ApiPropertyOptional()
  @IsOptional()
  @ValidateNested()
  @Type(() => CampaignScheduleDto)
  schedule?: CampaignScheduleDto;

  @ApiPropertyOptional()
  @IsOptional()
  @ValidateNested()
  @Type(() => CampaignABTestDto)
  abTest?: CampaignABTestDto;

  @ApiPropertyOptional()
  @IsOptional()
  @ValidateNested()
  @Type(() => CampaignTrackingDto)
  tracking?: CampaignTrackingDto;

  @ApiPropertyOptional()
  @IsOptional()
  @ValidateNested()
  @Type(() => CampaignContentOverridesDto)
  contentOverrides?: CampaignContentOverridesDto;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  metadata?: {
    tags?: string[];
    category?: string;
    goal?: string;
    ownerId?: string;
    customFields?: Record<string, any>;
  };
}

export class UpdateNotificationCampaignDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  displayName?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  description?: string;

  @ApiPropertyOptional({ enum: CampaignType })
  @IsOptional()
  @IsEnum(CampaignType)
  type?: CampaignType;

  @ApiPropertyOptional({ enum: CampaignStatus })
  @IsOptional()
  @IsEnum(CampaignStatus)
  status?: CampaignStatus;

  @ApiPropertyOptional({ enum: CampaignPriority })
  @IsOptional()
  @IsEnum(CampaignPriority)
  priority?: CampaignPriority;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  templateId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @ValidateNested()
  @Type(() => CampaignAudienceDto)
  audience?: CampaignAudienceDto;

  @ApiPropertyOptional()
  @IsOptional()
  @ValidateNested()
  @Type(() => CampaignScheduleDto)
  schedule?: CampaignScheduleDto;

  @ApiPropertyOptional()
  @IsOptional()
  @ValidateNested()
  @Type(() => CampaignABTestDto)
  abTest?: CampaignABTestDto;

  @ApiPropertyOptional()
  @IsOptional()
  @ValidateNested()
  @Type(() => CampaignTrackingDto)
  tracking?: CampaignTrackingDto;

  @ApiPropertyOptional()
  @IsOptional()
  @ValidateNested()
  @Type(() => CampaignContentOverridesDto)
  contentOverrides?: CampaignContentOverridesDto;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  metadata?: {
    tags?: string[];
    category?: string;
    goal?: string;
    ownerId?: string;
    customFields?: Record<string, any>;
  };
}

export class NotificationCampaignQueryDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  search?: string;

  @ApiPropertyOptional({ enum: CampaignType })
  @IsOptional()
  @IsEnum(CampaignType)
  type?: CampaignType;

  @ApiPropertyOptional({ enum: CampaignStatus })
  @IsOptional()
  @IsEnum(CampaignStatus)
  status?: CampaignStatus;

  @ApiPropertyOptional({ enum: CampaignPriority })
  @IsOptional()
  @IsEnum(CampaignPriority)
  priority?: CampaignPriority;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  templateId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  tags?: string[];

  @ApiPropertyOptional()
  @IsOptional()
  @IsDate()
  @Type(() => Date)
  scheduledFrom?: Date;

  @ApiPropertyOptional()
  @IsOptional()
  @IsDate()
  @Type(() => Date)
  scheduledTo?: Date;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  @Min(1)
  page?: number = 1;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  @Min(1)
  @Max(100)
  limit?: number = 20;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  sortBy?: string = 'createdAt';

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  sortOrder?: 'asc' | 'desc' = 'desc';
}

export class SendTestNotificationDto {
  @ApiProperty()
  @IsArray()
  @IsString({ each: true })
  recipientEmails: string[];

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  variables?: Record<string, any>;
}

export class CampaignPerformanceDto {
  @ApiProperty()
  @IsNumber()
  deliveryRate: number;

  @ApiProperty()
  @IsNumber()
  openRate: number;

  @ApiProperty()
  @IsNumber()
  clickRate: number;

  @ApiProperty()
  @IsNumber()
  bounceRate: number;

  @ApiProperty()
  @IsNumber()
  unsubscribeRate: number;

  @ApiProperty()
  @IsNumber()
  spamRate: number;

  @ApiProperty()
  @IsNumber()
  conversionRate: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  revenue?: number;
}