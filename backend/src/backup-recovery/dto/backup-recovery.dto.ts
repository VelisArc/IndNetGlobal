import {
  IsString,
  IsUUID,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsObject,
  IsBoolean,
  IsIn,
  IsDateString,
} from 'class-validator';
import { Transform } from 'class-transformer';

export interface BackupJobView {
  id: string;
  name: string;
  description?: string;
  target_type: string;
  target: string;
  schedule_cron?: string;
  retention_days: number;
  is_enabled: boolean;
  next_run_at?: Date;
  last_status?: string;
  last_run_at?: Date;
  config: Record<string, unknown>;
  metadata: Record<string, unknown>;
  created_at: Date;
  updated_at: Date;
}

export interface BackupRunView {
  id: string;
  job_id: string;
  status: string;
  bytes_processed?: number;
  object_count?: number;
  duration_seconds?: number;
  started_at: Date;
  completed_at?: Date;
  error_message?: string;
  metadata: Record<string, unknown>;
  checksums: Record<string, string>;
  created_at: Date;
}

export interface RestorePointView {
  id: string;
  name: string;
  description?: string;
  restore_type: string;
  status: string;
  expires_at?: Date;
  metadata: Record<string, unknown>;
  created_at: Date;
}

export interface DisasterRecoveryPlanView {
  id: string;
  name: string;
  description?: string;
  system: string;
  rto_minutes: number;
  rpo_minutes: number;
  status: string;
  criticality: string;
  last_drill_at?: Date;
  next_drill_due_at?: Date;
  procedures: Record<string, unknown>;
  contacts: Record<string, unknown>;
  metadata: Record<string, unknown>;
  created_at: Date;
}

export class CreateBackupJobDto {
  @IsString()
  @IsNotEmpty()
  name: string;

  @IsString()
  @IsOptional()
  description?: string;

  @IsString()
  @IsIn(['database', 'filesystem', 's3', 'blob', 'full'])
  target_type: string;

  @IsString()
  @IsNotEmpty()
  target: string;

  @IsString()
  @IsOptional()
  schedule_cron?: string;

  @Transform(({ value }) => (value !== undefined ? Number(value) : 30))
  @IsNumber()
  @IsOptional()
  retention_days?: number;

  @IsBoolean()
  @IsOptional()
  is_enabled?: boolean;

  @IsObject()
  @IsOptional()
  config?: Record<string, unknown>;
}

export class UpdateBackupJobDto {
  @IsString()
  @IsOptional()
  name?: string;

  @IsString()
  @IsOptional()
  description?: string;

  @IsString()
  @IsOptional()
  schedule_cron?: string;

  @Transform(({ value }) => (value !== undefined ? Number(value) : undefined))
  @IsNumber()
  @IsOptional()
  retention_days?: number;

  @IsBoolean()
  @IsOptional()
  is_enabled?: boolean;

  @IsObject()
  @IsOptional()
  config?: Record<string, unknown>;
}

export class RunBackupDto {
  @IsUUID('4')
  organization_id: string;

  @IsUUID('4')
  @IsOptional()
  job_id?: string;

  @IsString()
  @IsOptional()
  target_type?: string;
}

export class RestoreDto {
  @IsUUID('4')
  organization_id: string;

  @IsUUID('4')
  restore_point_id: string;

  @IsString()
  @IsOptional()
  target?: string;

  @IsBoolean()
  @IsOptional()
  dry_run?: boolean;
}

export class CreateRestorePointDto {
  @IsUUID('4')
  organization_id: string;

  @IsUUID('4')
  backup_run_id: string;

  @IsString()
  @IsNotEmpty()
  name: string;

  @IsString()
  @IsOptional()
  description?: string;

  @IsString()
  @IsIn(['full', 'incremental', 'differential'])
  @IsOptional()
  restore_type?: string;
}

export class CreateDisasterRecoveryPlanDto {
  @IsString()
  @IsNotEmpty()
  name: string;

  @IsString()
  @IsOptional()
  description?: string;

  @IsString()
  @IsNotEmpty()
  system: string;

  @Transform(({ value }) => (value !== undefined ? Number(value) : 240))
  @IsNumber()
  rto_minutes: number;

  @Transform(({ value }) => (value !== undefined ? Number(value) : 60))
  @IsNumber()
  rpo_minutes: number;

  @IsString()
  @IsIn(['low', 'medium', 'high', 'critical'])
  @IsOptional()
  criticality?: string;

  @IsObject()
  @IsOptional()
  procedures?: Record<string, unknown>;

  @IsObject()
  @IsOptional()
  contacts?: Record<string, unknown>;
}

export class DrillExecutionDto {
  @IsUUID('4')
  organization_id: string;

  @IsUUID('4')
  plan_id: string;

  @IsString()
  @IsIn(['passed', 'failed', 'partial'])
  result: string;

  @IsNumber()
  @IsOptional()
  rto_actual_minutes?: number;

  @IsNumber()
  @IsOptional()
  rpo_actual_minutes?: number;

  @IsString()
  @IsOptional()
  notes?: string;
}

export interface BackupAnalytics {
  total_jobs: number;
  enabled_jobs: number;
  total_runs: number;
  successful_runs: number;
  failed_runs: number;
  last_successful_run?: Date;
  total_restore_points: number;
  total_dr_plans: number;
  dr_plans_overdue: number;
  runs_by_status: Record<string, number>;
  estimated_recovery_time_minutes: number;
}
