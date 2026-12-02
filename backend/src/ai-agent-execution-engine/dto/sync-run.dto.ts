import {
  IsString,
  IsOptional,
  IsObject,
  IsEnum,
  IsArray,
  ValidateNested,
} from 'class-validator';
import { Type } from 'class-transformer';

export enum SyncDirection {
  INBOUND = 'inbound',
  OUTBOUND = 'outbound',
  BIDIRECTIONAL = 'bidirectional',
}

export enum SyncStatus {
  IDLE = 'idle',
  PENDING = 'pending',
  RUNNING = 'running',
  COMPLETED = 'completed',
  FAILED = 'failed',
  PARTIAL = 'partial',
  CANCELLED = 'cancelled',
}

export class SyncRunCreateDto {
  @IsString()
  execution_id: string;

  @IsOptional()
  @IsObject()
  input?: Record<string, any>;

  @IsOptional()
  @IsObject()
  configuration?: Record<string, any>;

  @IsOptional()
  @IsString()
  correlation_id?: string;

  @IsOptional()
  @IsString()
  parent_execution_id?: string;
}

export class SyncRunUpdateDto {
  @IsOptional()
  @IsObject()
  result?: Record<string, any>;

  @IsOptional()
  @IsString()
  error?: string;

  @IsOptional()
  @IsObject()
  metrics?: Record<string, any>;
}

export class SyncRunFilterDto {
  @IsOptional()
  @IsEnum(SyncStatus)
  status?: SyncStatus;

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  statuses?: SyncStatus[];

  @IsOptional()
  @IsString()
  execution_id?: string;

  @IsOptional()
  @IsString()
  start_date?: string;

  @IsOptional()
  @IsString()
  end_date?: string;

  @IsOptional()
  @IsString()
  search?: string;

  @IsOptional()
  @IsString()
  region?: string;

  @IsOptional()
  @IsString()
  organization_id?: string;
}