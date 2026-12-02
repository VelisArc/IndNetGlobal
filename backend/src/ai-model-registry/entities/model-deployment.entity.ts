import {
  Entity,
  Column,
  PrimaryGeneratedColumn,
  CreateDateColumn,
  UpdateDateColumn,
  ManyToOne,
  JoinColumn,
  Index,
  OneToMany,
} from 'typeorm';
import { ModelEntity } from './model.entity';
import { ModelVersionEntity } from './model-version.entity';
import { Organization } from '../../iam/entities/organization.entity';
import { User } from '../../iam/entities/user.entity';
import { ModelMetricsEntity } from './model-metrics.entity';

export enum DeploymentStatus {
  PENDING = 'pending',
  BUILDING = 'building',
  DEPLOYING = 'deploying',
  RUNNING = 'running',
  SCALING = 'scaling',
  UPDATING = 'updating',
  STOPPING = 'stopping',
  STOPPED = 'stopped',
  FAILED = 'failed',
  ROLLED_BACK = 'rolled_back',
}

export enum DeploymentTarget {
  KUBERNETES = 'kubernetes',
  DOCKER = 'docker',
  SERVERLESS = 'serverless',
  EDGE = 'edge',
  ON_PREMISE = 'on_premise',
  CLOUD_RUN = 'cloud_run',
  LAMBDA = 'lambda',
  VERTEX_AI = 'vertex_ai',
  SAGEMAKER = 'sagemaker',
  AZURE_ML = 'azure_ml',
  CUSTOM = 'custom',
}

export enum DeploymentStrategy {
  BLUE_GREEN = 'blue_green',
  CANARY = 'canary',
  ROLLING = 'rolling',
  RECREATE = 'recreate',
  SHADOW = 'shadow',
  A_B_TEST = 'a_b_test',
}

@Entity('ai_model_deployments')
@Index(['model_id', 'status'])
@Index(['version_id', 'status'])
@Index(['organization_id', 'status'])
@Index(['endpoint_url'])
export class ModelDeploymentEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  model_id: string;

  @ManyToOne(() => ModelEntity)
  @JoinColumn({ name: 'model_id' })
  model: ModelEntity;

  @Column({ type: 'uuid' })
  version_id: string;

  @ManyToOne(() => ModelVersionEntity, (version) => version.deployments)
  @JoinColumn({ name: 'version_id' })
  version: ModelVersionEntity;

  @Column({ type: 'varchar', length: 255 })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ type: 'varchar', length: 50, default: DeploymentStatus.PENDING })
  status: DeploymentStatus;

  @Column({ type: 'varchar', length: 50 })
  target: DeploymentTarget;

  @Column({ type: 'varchar', length: 50, default: DeploymentStrategy.ROLLING })
  strategy: DeploymentStrategy;

  @Column({ type: 'jsonb', nullable: true })
  configuration: {
    replicas?: number;
    min_replicas?: number;
    max_replicas?: number;
    target_cpu_utilization?: number;
    target_memory_utilization?: number;
    resources?: {
      cpu_request?: string;
      cpu_limit?: string;
      memory_request?: string;
      memory_limit?: string;
      gpu_limit?: number;
      gpu_type?: string;
    };
    autoscaling?: {
      enabled: boolean;
      metrics?: any[];
      behavior?: any;
    };
    health_checks?: {
      liveness_path?: string;
      readiness_path?: string;
      initial_delay_seconds?: number;
      period_seconds?: number;
      timeout_seconds?: number;
      failure_threshold?: number;
    };
    traffic_split?: Record<string, number>;
    strategy?: string;
    ab_test_variant?: string;
    canary_config?: {
      traffic_percentage: number;
      duration_minutes: number;
      success_criteria: Record<string, any>;
    };
  };

  @Column({ type: 'jsonb', nullable: true })
  environment_variables: Record<string, string>;

  @Column({ type: 'jsonb', nullable: true })
  secrets: string[];

  @Column({ type: 'varchar', length: 500, nullable: true })
  endpoint_url: string;

  @Column({ type: 'varchar', length: 100, nullable: true })
  internal_endpoint: string;

  @Column({ type: 'varchar', length: 100, nullable: true })
  grpc_endpoint: string;

  @Column({ type: 'jsonb', nullable: true })
  networking: {
    ingress_enabled?: boolean;
    ingress_host?: string;
    ingress_tls?: boolean;
    service_type?: string;
    load_balancer_ip?: string;
    vpc_config?: any;
    private_endpoint?: boolean;
  };

  @Column({ type: 'jsonb', nullable: true })
  monitoring: {
    prometheus_enabled?: boolean;
    grafana_dashboard_uid?: string;
    alerting_rules?: any[];
    log_aggregation?: any;
    tracing_enabled?: boolean;
    custom_metrics?: string[];
  };

  @Column({ type: 'jsonb', nullable: true })
  security: {
    authentication?: 'none' | 'api_key' | 'oauth2' | 'mtls' | 'jwt';
    authorization_enabled?: boolean;
    rate_limiting?: {
      requests_per_minute?: number;
      burst?: number;
    };
    ip_whitelist?: string[];
    cors_origins?: string[];
    tls_config?: any;
  };

  @Column({ type: 'uuid', nullable: true })
  organization_id: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ type: 'uuid', nullable: true })
  created_by: string;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'created_by' })
  creator: User;

  @Column({ type: 'uuid', nullable: true })
  updated_by: string;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'updated_by' })
  updater: User;

  @CreateDateColumn({ name: 'created_at' })
  created_at: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updated_at: Date;

  @Column({ type: 'timestamp', nullable: true })
  deployed_at: Date;

  @Column({ type: 'timestamp', nullable: true })
  stopped_at: Date;

  @Column({ type: 'text', nullable: true })
  deployment_logs: string;

  @Column({ type: 'text', nullable: true })
  error_message: string;

  @Column({ type: 'jsonb', nullable: true })
  rollback_info: {
    previous_deployment_id?: string;
    reason?: string;
    rolled_back_at?: Date;
    rolled_back_by?: string;
  };

  @OneToMany(() => ModelMetricsEntity, (metrics) => metrics.deployment)
  metrics: ModelMetricsEntity[];

  @Column({ type: 'jsonb', nullable: true })
  tags: string[];

  @Column({ type: 'jsonb', nullable: true })
  custom_metadata: Record<string, any>;

  @Column({ type: 'boolean', default: false })
  is_default: boolean;

  @Column({ type: 'varchar', length: 100, nullable: true })
  deployment_id_external: string;
}