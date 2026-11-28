import {
  IsString,
  IsOptional,
  IsEnum,
  IsUUID,
  IsObject,
  IsDate,
  ValidateNested,
  IsNumber,
} from 'class-validator';

import { Type } from 'class-transformer';
import { SyncJobStatus, SyncDirection, SyncEntityType } from '../entities/erp-sync-job.entity';

export class CreateSyncJobDto {
  @IsUUID()
  integrationId: string;

  @IsString()
  jobName: string;

  @IsEnum(SyncDirection)
  direction: SyncDirection;

  @IsEnum(SyncEntityType)
  entityType: SyncEntityType;

  @IsOptional()
  @IsObject()
  entityFilter?: Record<string, any>;

  @IsOptional()
  @IsEnum(['scheduled', 'manual', 'webhook', 'real_time'])
  triggeredBy?: 'scheduled' | 'manual' | 'webhook' | 'real_time';

  @IsOptional()
  @IsUUID()
  triggeredByUserId?: string;

  @IsOptional()
  @IsDate()
  @Type(() => Date)
  scheduledAt?: Date;

  @IsOptional()
  isIncremental?: boolean;
}

export class UpdateSyncJobDto {
  @IsOptional()
  @IsString()
  jobName?: string;

  @IsOptional()
  @IsEnum(SyncDirection)
  direction?: SyncDirection;

  @IsOptional()
  @IsEnum(SyncEntityType)
  entityType?: SyncEntityType;

  @IsOptional()
  @IsObject()
  entityFilter?: Record<string, any>;

  @IsOptional()
  @IsEnum(SyncJobStatus)
  status?: SyncJobStatus;
}

export class SyncJobQueryDto {
  @IsOptional()
  @IsUUID()
  integrationId?: string;

  @IsOptional()
  @IsEnum(SyncJobStatus)
  status?: SyncJobStatus;

  @IsOptional()
  @IsEnum(SyncEntityType)
  entityType?: SyncEntityType;

  @IsOptional()
  @IsNumber()
  limit?: number;
}

export class ScheduleSyncDto {
  @IsEnum(SyncEntityType)
  entityType: SyncEntityType;

  @IsEnum(SyncDirection)
  direction: SyncDirection;

  @IsString()
  cronExpression: string;

  @IsOptional()
  isIncremental?: boolean;

  @IsOptional()
  @IsObject()
  entityFilter?: Record<string, any>;
}