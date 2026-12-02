import {
  IsString,
  IsUUID,
  IsEnum,
  IsNumber,
  IsOptional,
  IsBoolean,
  IsObject,
  IsDate,
  ValidateNested,
  IsArray,
} from 'class-validator';
import { Type } from 'class-transformer';

import {
  RetrainingTriggerType,
  RetrainingStrategy,
  RetrainingStatus,
} from '../entities/model-retraining.entity';

function IsTimestamp(): PropertyDecorator {
  return IsDate();
}

export class CreateRetrainingJobDto {
  @IsUUID()
  model_id: string;

  @IsEnum(RetrainingTriggerType)
  trigger_type: RetrainingTriggerType;

  @IsEnum(RetrainingStrategy)
  strategy: RetrainingStrategy;

  @IsOptional()
  @ValidateNested()
  @Type(() => Object)
  trigger_config?: {
    accuracy_threshold: number;
    drift_threshold: number;
    time_window_hours: number;
    consecutive_failures: number;
  };

  @IsOptional()
  @ValidateNested()
  @Type(() => Object)
  data_config?: {
    start_date: Date;
    end_date: Date;
    sample_size: number;
    sampling_strategy: 'recent' | 'stratified' | 'random';
    feature_selection: string[];
  };

  @IsOptional()
  @IsObject()
  hyperparameters?: Record<string, any>;

  @IsOptional()
  @IsNumber()
  priority?: number;

  @IsOptional()
  @IsTimestamp()
  scheduled_at?: Date;

  @IsOptional()
  @ValidateNested()
  @Type(() => Object)
  allocated_resources?: {
    cpu: number;
    memory_gb: number;
    gpu?: number;
    gpu_type?: string;
  };
}

export class UpdateRetrainingJobDto {
  @IsOptional()
  @IsEnum(RetrainingStatus)
  status?: RetrainingStatus;

  @IsOptional()
  @IsString()
  error_message?: string;

  @IsOptional()
  @IsObject()
  result?: {
    new_model_version_id: string;
    metrics_comparison: Record<string, any>;
    improvements: Record<string, number>;
    recommendations: string[];
  };
}

export class CreateAutoRetrainPolicyDto {
  @IsUUID()
  model_id: string;

  @IsBoolean()
  enabled: boolean;

  @ValidateNested()
  @Type(() => Object)
  conditions: {
    accuracy_drop_threshold: number;
    min_accuracy: number;
    data_drift_threshold: number;
    prediction_drift_threshold: number;
    latency_degradation_threshold: number;
    error_rate_threshold: number;
    consecutive_violations: number;
  };

  @ValidateNested()
  @Type(() => Object)
  training_config: {
    strategy: RetrainingStrategy;
    hyperparameters: Record<string, any>;
    data_window_days: number;
    sample_size: number;
    validation_split: number;
  };

  @IsOptional()
  @ValidateNested()
  @Type(() => Object)
  cost_constraints?: {
    max_budget_usd: number;
    max_duration_hours: number;
    preferred_time_window: {
      start: string;
      end: string;
    };
    resource_limits: {
      max_cpu: number;
      max_memory_gb: number;
      max_gpu: number;
    };
  };

  @IsOptional()
  @ValidateNested()
  @Type(() => Object)
  notification_config?: {
    on_trigger: boolean;
    on_completion: boolean;
    on_failure: boolean;
    channels: string[];
    recipients: string[];
  };

  @IsOptional()
  @IsNumber()
  cooldown_hours?: number;
}

export class RetrainingFiltersDto {
  @IsOptional()
  @IsEnum(RetrainingStatus)
  status?: RetrainingStatus;

  @IsOptional()
  @IsEnum(RetrainingTriggerType)
  trigger_type?: RetrainingTriggerType;

  @IsOptional()
  @IsEnum(RetrainingStrategy)
  strategy?: RetrainingStrategy;

  @IsOptional()
  @IsTimestamp()
  from?: Date;

  @IsOptional()
  @IsTimestamp()
  to?: Date;
}

export class RetrainingJobSummaryDto {
  @IsUUID()
  id: string;

  @IsUUID()
  model_id: string;

  @IsEnum(RetrainingStatus)
  status: RetrainingStatus;

  @IsEnum(RetrainingStrategy)
  strategy: RetrainingStrategy;

  @IsEnum(RetrainingTriggerType)
  trigger_type: RetrainingTriggerType;

  @IsOptional()
  @IsTimestamp()
  scheduled_at?: Date;

  @IsOptional()
  @IsTimestamp()
  started_at?: Date;

  @IsOptional()
  @IsTimestamp()
  completed_at?: Date;

  @IsOptional()
  @IsString()
  error_message?: string;

  @IsOptional()
  @IsNumber()
  progress_percent?: number;
}