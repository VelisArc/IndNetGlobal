import {
  IsString,
  IsEnum,
  IsObject,
  IsBoolean,
  IsOptional,
  IsArray,
  Min,
  Max,
} from 'class-validator';
import { DeploymentStrategyType, DeploymentStatus } from '../entities/deployment-strategy.entity';

export class CreateDeploymentStrategyDto {
  @IsString()
  name: string;

  @IsOptional()
  @IsString()
  description?: string;

  @IsEnum(DeploymentStrategyType)
  strategy_type: DeploymentStrategyType;

  @IsArray()
  workloads: Array<{
    service_name: string;
    container_image: string;
    cpu_request?: string;
    memory_request?: string;
    gpu_required?: boolean;
    storage_requirements?: Array<{
      size: string;
      type: 'ssd' | 'hdd' | 'efs' | 's3';
    }>;
    network_requirements?: {
      ports: number[];
      protocols: string[];
    };
    environment_variables?: Record<string, string>;
    secrets?: string[];
    scaling?: {
      min_replicas: number;
      max_replicas: number;
      target_cpu_utilization?: number;
    };
  }>;

  @IsArray()
  target_providers: Array<{
    provider_id: string;
    priority: number;
    weight?: number;
    region: string;
    availability_zone?: string;
    instance_type?: string;
    spot_instance?: boolean;
    cost_target?: {
      max_hourly_cost: number;
      budget_daily: number;
    };
  }>;

  @IsObject()
  auto_scaling: {
    enabled: boolean;
    metrics: Array<{
      type: 'cpu' | 'memory' | 'custom';
      threshold: number;
      target?: number;
      query?: string;
    }>;
    min_replicas_global: number;
    max_replicas_global: number;
    scale_down_cooldown: number;
    scale_up_cooldown: number;
  };

  @IsObject()
  failover_config: {
    enabled: boolean;
    detection_window_seconds: number;
    check_interval_seconds: number;
    failure_threshold: number;
    grace_period_seconds: number;
    backup_provider_ids: string[];
  };

  @IsObject()
  cost_optimization: {
    enabled: boolean;
    spot_instance_preference: 'prefer' | 'require' | 'none';
    reserved_instances?: Array<{
      provider_id: string;
      instance_count: number;
      term: 'reserved_1yr' | 'reserved_3yr';
    }>;
    savings_plans?: Array<{
      provider_id: string;
      usage_percent: number;
      scope: 'account' | 'zone' | 'region';
    }>;
    auto_terminate?: {
      enabled: boolean;
      schedule?: string;
    };
  };

  @IsOptional()
  @IsObject()
  compliance?: {
    regions?: string[];
    data_residency_required?: boolean;
    encryption_at_rest?: boolean;
    encryption_in_transit?: boolean;
    audit_logging?: boolean;
    certifications?: string[];
  };

  @IsArray()
  monitoring: Array<{
    health_checks: Array<{
      endpoint: string;
      method: string;
      expected_status: number;
      timeout_seconds: number;
      interval_seconds: number;
    }>;
    alerts: Array<{
      condition: string;
      severity: 'info' | 'warning' | 'critical';
      notification_channels: string[];
    }>;
  }>;

  @IsOptional()
  @IsObject()
  rollback_config?: {
    enabled: boolean;
    rollback_on_failure: boolean;
    rollback_on_health_check_fail: boolean;
    history_retention_days: number;
    manual_rollback_allowed: boolean;
  };
}

export class UpdateDeploymentStrategyDto {
  @IsOptional()
  @IsString()
  name?: string;

  @IsOptional()
  @IsString()
  description?: string;

  @IsOptional()
  @IsObject()
  auto_scaling?: any;

  @IsOptional()
  @IsObject()
  failover_config?: any;

  @IsOptional()
  @IsObject()
  cost_optimization?: any;
}