import { IsString, IsUUID, IsNotEmpty, IsNumber, IsOptional, IsObject, IsArray, IsIn } from 'class-validator';
import { Transform } from 'class-transformer';

export class AppendEventDto {
  @IsUUID('4')
  organization_id: string;

  @IsString()
  @IsNotEmpty()
  aggregate_type: string;

  @IsUUID('4')
  aggregate_id: string;

  @IsNumber()
  version: number;

  @IsString()
  @IsNotEmpty()
  event_type: string;

  @IsString()
  @IsNotEmpty()
  event_name: string;

  @IsObject()
  payload: Record<string, unknown>;

  @IsObject()
  @IsOptional()
  metadata?: Record<string, unknown>;

  @IsString()
  @IsOptional()
  idempotency_key?: string;
}

export class ReadEventsDto {
  @IsUUID('4')
  @IsOptional()
  organization_id?: string;

  @IsString()
  @IsOptional()
  aggregate_type?: string;

  @IsUUID('4')
  @IsOptional()
  aggregate_id?: string;

  @IsString()
  @IsOptional()
  event_type?: string;

  @Transform(({ value }) => (value !== undefined ? Number(value) : 50))
  @IsNumber()
  @IsOptional()
  limit?: number;

  @Transform(({ value }) => (value !== undefined ? Number(value) : 0))
  @IsNumber()
  @IsOptional()
  offset?: number;
}

export class CreateSnapshotDto {
  @IsUUID('4')
  organization_id: string;

  @IsString()
  @IsNotEmpty()
  aggregate_type: string;

  @IsUUID('4')
  aggregate_id: string;

  @IsNumber()
  version: number;

  @IsObject()
  state: Record<string, unknown>;

  @IsNumber()
  @IsOptional()
  event_count?: number;
}

export class RebuildProjectionDto {
  @IsUUID('4')
  organization_id: string;

  @IsString()
  @IsNotEmpty()
  projection_name: string;
}

export class CreateSubscriptionDto {
  @IsUUID('4')
  organization_id: string;

  @IsString()
  @IsNotEmpty()
  name: string;

  @IsString()
  @IsOptional()
  description?: string;

  @IsArray()
  @IsString({ each: true })
  @IsOptional()
  event_types?: string[];

  @IsArray()
  @IsString({ each: true })
  @IsOptional()
  aggregate_types?: string[];

  @IsString()
  @IsNotEmpty()
  endpoint: string;
}

export class UpdateSubscriptionStatusDto {
  @IsString()
  @IsIn(['active', 'paused', 'failed', 'circuit_broken'])
  status: string;
}

export class ReplayEventsDto {
  @IsUUID('4')
  organization_id: string;

  @IsString()
  @IsNotEmpty()
  aggregate_type: string;

  @IsUUID('4')
  aggregate_id: string;

  @IsNumber()
  @IsOptional()
  from_version?: number;
}

export interface EventStreamPage {
  events: EventStoreEventView[];
  total: number;
  has_more: boolean;
}

export interface EventStoreEventView {
  id: string;
  aggregate_type: string;
  aggregate_id: string;
  version: number;
  event_type: string;
  event_name: string;
  payload: Record<string, unknown>;
  metadata: Record<string, unknown>;
  idempotency_key?: string;
  created_at: Date;
}

export interface SnapshotView {
  id: string;
  aggregate_type: string;
  aggregate_id: string;
  version: number;
  state: Record<string, unknown>;
  event_count: number;
  created_at: Date;
}

export interface ProjectionView {
  id: string;
  name: string;
  aggregate_types: string[];
  last_event_id?: string;
  last_event_version: number;
  status: string;
  stats: Record<string, unknown>;
  error_message?: string;
  created_at: Date;
  updated_at: Date;
}

export interface SubscriptionView {
  id: string;
  name: string;
  description?: string;
  event_types: string[];
  aggregate_types: string[];
  endpoint: string;
  status: string;
  last_event_id?: string;
  last_event_version: number;
  stats: Record<string, unknown>;
  config: Record<string, unknown>;
  error_message?: string;
  created_at: Date;
  updated_at: Date;
}
