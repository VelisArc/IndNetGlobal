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
} from 'class-validator';
import { Type } from 'class-transformer';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  SegmentType,
  SegmentStatus,
} from '../entities/notification-segment.entity';

export class SegmentAttributeConditionDto {
  @ApiProperty()
  @IsString()
  field: string;

  @ApiProperty({ enum: ['eq', 'neq', 'contains', 'not_contains', 'gt', 'gte', 'lt', 'lte', 'in', 'nin', 'exists', 'not_exists'] })
  @IsString()
  operator: string;

  @ApiProperty()
  value: any;
}

export class SegmentBehaviorConditionDto {
  @ApiProperty()
  @IsString()
  event: string;

  @ApiProperty({ enum: ['eq', 'gt', 'gte', 'lt', 'lte', 'between'] })
  @IsString()
  operator: string;

  @ApiProperty()
  @IsNumber()
  value: number;

  @ApiProperty()
  @ValidateNested()
  @Type(() => Object)
  timeframe: {
    value: number;
    unit: 'hours' | 'days' | 'weeks' | 'months';
  };

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  properties?: Record<string, any>;
}

export class SegmentEngagementCriteriaDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  channels?: string[];

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(100)
  minOpenRate?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(100)
  minClickRate?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  @Min(1)
  lastActiveDays?: number;
}

export class SegmentCriteriaDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => SegmentAttributeConditionDto)
  attributes?: SegmentAttributeConditionDto[];

  @ApiPropertyOptional()
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => SegmentBehaviorConditionDto)
  behaviors?: SegmentBehaviorConditionDto[];

  @ApiPropertyOptional()
  @IsOptional()
  @ValidateNested()
  @Type(() => SegmentEngagementCriteriaDto)
  engagement?: SegmentEngagementCriteriaDto;

  @ApiPropertyOptional({ enum: ['AND', 'OR'] })
  @IsOptional()
  @IsString()
  logic?: string;
}

export class SegmentRefreshScheduleDto {
  @ApiProperty()
  @IsBoolean()
  enabled: boolean;

  @ApiProperty({ enum: ['hourly', 'daily', 'weekly'] })
  @IsString()
  frequency: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  time?: string;

  @ApiProperty()
  @IsString()
  timezone: string;
}

export class CreateNotificationSegmentDto {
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

  @ApiProperty({ enum: SegmentType })
  @IsEnum(SegmentType)
  type: SegmentType;

  @ApiPropertyOptional({ enum: SegmentStatus })
  @IsOptional()
  @IsEnum(SegmentStatus)
  status?: SegmentStatus;

  @ApiPropertyOptional()
  @IsOptional()
  @ValidateNested()
  @Type(() => SegmentCriteriaDto)
  criteria?: SegmentCriteriaDto;

  @ApiPropertyOptional()
  @IsOptional()
  @ValidateNested()
  @Type(() => SegmentRefreshScheduleDto)
  refreshSchedule?: SegmentRefreshScheduleDto;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  metadata?: {
    tags?: string[];
    category?: string;
    ownerId?: string;
    isSystem?: boolean;
    parentSegmentId?: string;
    customFields?: Record<string, any>;
  };
}

export class UpdateNotificationSegmentDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  displayName?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  description?: string;

  @ApiPropertyOptional({ enum: SegmentType })
  @IsOptional()
  @IsEnum(SegmentType)
  type?: SegmentType;

  @ApiPropertyOptional({ enum: SegmentStatus })
  @IsOptional()
  @IsEnum(SegmentStatus)
  status?: SegmentStatus;

  @ApiPropertyOptional()
  @IsOptional()
  @ValidateNested()
  @Type(() => SegmentCriteriaDto)
  criteria?: SegmentCriteriaDto;

  @ApiPropertyOptional()
  @IsOptional()
  @ValidateNested()
  @Type(() => SegmentRefreshScheduleDto)
  refreshSchedule?: SegmentRefreshScheduleDto;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  metadata?: {
    tags?: string[];
    category?: string;
    ownerId?: string;
    isSystem?: boolean;
    parentSegmentId?: string;
    customFields?: Record<string, any>;
  };
}

export class NotificationSegmentQueryDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  search?: string;

  @ApiPropertyOptional({ enum: SegmentType })
  @IsOptional()
  @IsEnum(SegmentType)
  type?: SegmentType;

  @ApiPropertyOptional({ enum: SegmentStatus })
  @IsOptional()
  @IsEnum(SegmentStatus)
  status?: SegmentStatus;

  @ApiPropertyOptional()
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  tags?: string[];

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

export class RefreshSegmentDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  force?: boolean;
}

export class SegmentPreviewDto {
  @ApiProperty()
  @IsNumber()
  estimatedCount: number;

  @ApiProperty()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => Object)
  sampleUsers: Array<{
    id: string;
    email: string;
    name: string;
  }>;
}