import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  ManyToOne,
  JoinColumn,
  Index,
} from 'typeorm';
import { CloudProvider } from './cloud-provider.entity';

export enum DeploymentStrategyType {
  ACTIVE_ACTIVE = 'active_active',
  ACTIVE_PASSIVE = 'active_passive',
  LOAD_BALANCED = 'load_balanced',
  GEOGRAPHIC = 'geographic',
  CANARY = 'canary',
  BLUE_GREEN = 'blue_green',
  A_B_TESTING = 'a_b_testing',
  EVENT_DRIVEN = 'event_driven',
}

export enum DeploymentStatus {
  PLANNING = 'planning',
  QUEUED = 'queued',
  DEPLOYING = 'deploying',
  ACTIVE = 'active',
  ROLLING_BACK = 'rolling_back',
  FAILED = 'failed',
  COMPLETED = 'completed',
}

@Entity('deployment_strategies')
@Index(['organization_id', 'status'])
export class DeploymentStrategy {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organization_id: string;

  @Column({ type: 'enum', enum: DeploymentStrategyType })
  strategy_type: DeploymentStrategyType;

  @Column({ type: 'enum', enum: DeploymentStatus })
  status: DeploymentStatus;

  @Column()
  name: string;

  @Column({ type: 'text' })
  description: string;

  @Column({ type: 'jsonb' })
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

  @Column({ type: 'jsonb' })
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

  @Column({ type: 'jsonb' })
  routing_rules: Array<{
    condition: {
      path_pattern?: string;
      header?: Record<string, string>;
      query_params?: Record<string, string>;
    };
    action: {
      provider_id?: string;
      region?: string;
      weight?: number;
    };
  }>;

  @Column({ type: 'jsonb' })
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

  @Column({ type: 'jsonb' })
  failover_config: {
    enabled: boolean;
    detection_window_seconds: number;
    check_interval_seconds: number;
    failure_threshold: number;
    grace_period_seconds: number;
    backup_provider_ids: string[];
  };

  @Column({ type: 'jsonb' })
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
      conditions?: Array<{
        metric: string;
        threshold: number;
        operator: '>' | '<' | '=';
      }>;
    };
  };

  @Column({ type: 'jsonb', nullable: true })
  compliance: {
    regions?: string[];
    data_residency_required?: boolean;
    encryption_at_rest?: boolean;
    encryption_in_transit?: boolean;
    audit_logging?: boolean;
    certifications?: string[];
  };

  @Column({ type: 'jsonb' })
  monitoring: {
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
    dashboards: string[];
  };

  @Column({ type: 'jsonb', nullable: true })
  rollback_config: {
    enabled: boolean;
    rollback_on_failure: boolean;
    rollback_on_health_check_fail: boolean;
    history_retention_days: number;
    manual_rollback_allowed: boolean;
  };

  @Column({ default: 0 })
  retry_count: number;

  @Column({ nullable: true })
  started_at: Date;

  @Column({ nullable: true })
  completed_at: Date;

  @Column({ nullable: true })
  execution_time_ms: number;

  @Column({ type: 'text', nullable: true })
  current_step: string;

  @Column({ type: 'text', nullable: true })
  error_message: string;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;

  @ManyToOne(() => CloudProvider)
  @JoinColumn({ name: 'provider_id' })
  provider?: CloudProvider;

  @Column({ type: 'uuid', nullable: true })
  provider_id?: string;
}