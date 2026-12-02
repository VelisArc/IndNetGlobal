import {
  IsString,
  IsUUID,
  IsArray,
  IsEnum,
  IsBoolean,
  IsNumber,
  IsOptional,
  IsObject,
  IsDate,
  ValidateNested,
} from 'class-validator';
import { Type } from 'class-transformer';

import { DataType, MonitoringStatus, MetricAggregationMode } from '../entities/model-monitoring.entity';

function IsTimestamp(): PropertyDecorator {
  return IsDate();
}

export class CreateMonitoringConfigDto {
  @IsArray()
  @IsEnum(DataType, { each: true })
  data_types: DataType[];

  @IsOptional()
  @IsEnum(MonitoringStatus, { each: true })
  status?: MonitoringStatus;

  @IsOptional()
  @IsEnum(MetricAggregationMode)
  aggregation_mode?: MetricAggregationMode;

  @IsOptional()
  @IsNumber()
  sampling_rate?: number;

  @IsOptional()
  @IsObject()
  alerting_config?: {
    enabled: boolean;
    channels: string[];
    thresholds: {
      accuracy_drop: number;
      latency_increase: number;
      error_rate_spike: number;
      drift_threshold: number;
    };
    cooldown_minutes: number;
  };

  @IsOptional()
  @IsArray()
  custom_metrics?: string[];
}

export class UpdateMonitoringConfigDto {
  @IsOptional()
  @IsEnum(MonitoringStatus)
  status?: MonitoringStatus;

  @IsOptional()
  @IsEnum(MetricAggregationMode)
  aggregation_mode?: MetricAggregationMode;

  @IsOptional()
  @IsNumber()
  sampling_rate?: number;

  @IsOptional()
  @ValidateNested()
  @Type(() => Object)
  alerting_config?: {
    enabled: boolean;
    channels: string[];
    thresholds: {
      accuracy_drop: number;
      latency_increase: number;
      error_rate_spike: number;
      drift_threshold: number;
    };
    cooldown_minutes: number;
  };

  @IsOptional()
  @IsArray()
  custom_metrics?: string[];
}

export class RecordPerformanceSnapshotDto {
  @IsUUID()
  model_id: string;

  @IsObject()
  metrics: {
    accuracy: number;
    precision: number;
    recall: number;
    f1_score: number;
    auc_roc?: number;
    mse?: number;
    rmse?: number;
    mae?: number;
    latency_ms: number;
    throughput_rps: number;
    error_rate: number;
    prediction_distribution?: Record<string, number>;
  };

  @IsOptional()
  @IsObject()
  data_drift_metrics?: {
    feature_drift_detected: boolean[];
    statistical_tests: Record<string, { statistic: number; p_value: number; drift_detected: boolean }>;
    population_stability_index: number;
  };

  @IsOptional()
  @IsObject()
  input_features?: Record<string, any>;

  @IsOptional()
  @IsArray()
  error_samples?: string[];

  @IsOptional()
  @IsNumber()
  sample_count?: number;

  @IsOptional()
  @IsTimestamp()
  timestamp?: Date;
}

export class MonitoringFiltersDto {
  @IsOptional()
  @IsEnum(MonitoringStatus)
  status?: MonitoringStatus;

  @IsOptional()
  @IsArray()
  data_types?: DataType[];

  @IsOptional()
  @IsBoolean()
  has_active_alerts?: boolean;

  @IsOptional()
  @IsTimestamp()
  from?: Date;

  @IsOptional()
  @IsTimestamp()
  to?: Date;
}

export class ModelPerformanceQueryDto {
  @IsOptional()
  @IsUUID()
  model_id?: string;

  @IsOptional()
  @IsEnum(DataType)
  data_type?: DataType;

  @IsOptional()
  @IsTimestamp()
  from?: Date;

  @IsOptional()
  @IsTimestamp()
  to?: Date;

  @IsOptional()
  @IsNumber()
  limit?: number = 100;
}