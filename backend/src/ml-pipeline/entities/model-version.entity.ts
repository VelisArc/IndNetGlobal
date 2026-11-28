import {
  Entity,
  PrimaryColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
  ManyToOne,
  OneToMany,
  JoinColumn,
} from 'typeorm';
import { Model } from './model.entity';
import { Deployment } from './deployment.entity';

export enum VersionStatus {
  DRAFT = 'draft',
  CANDIDATE = 'candidate',
  STAGING = 'staging',
  PRODUCTION = 'production',
  ARCHIVED = 'archived',
  DEPRECATED = 'deprecated',
}

export enum PromotionStrategy {
  MANUAL = 'manual',
  AUTOMATIC_METRIC = 'automatic_metric',
  A_B_TEST = 'a_b_test',
  CANARY = 'canary',
  SHADOW = 'shadow',
}

@Entity('ml_model_versions')
@Index(['modelId', 'version'], { unique: true })
@Index(['status'])
@Index(['stage'])
export class ModelVersion {
  @PrimaryColumn('uuid')
  id: string;

  @Column('uuid')
  modelId: string;

  @ManyToOne(() => Model, m => m.versions)
  @JoinColumn({ name: 'modelId' })
  model: Model;

  @OneToMany(() => Deployment, deployment => deployment.modelVersion)
  deployments: Deployment[];

  @Column('varchar', { length: 50 })
  version: string;

  @Column({ type: 'varchar', length: 50, nullable: true })
  alias: string;

  @Column({ type: 'enum', enum: VersionStatus, default: VersionStatus.DRAFT })
  status: VersionStatus;

  @Column('varchar', { length: 50, default: 'development' })
  stage: string;

  @Column('jsonb', { nullable: true })
  metrics: Record<string, number>;

  @Column('jsonb', { nullable: true })
  parameters: Record<string, any>;

  @Column('jsonb', { nullable: true })
  artifacts: Artifact[];

  @Column('bigint', { default: 0 })
  modelSizeBytes: string;

  @Column('varchar', { length: 64 })
  modelHash: string;

  @Column({ type: 'varchar', length: 500, nullable: true })
  modelPath: string;

  @Column('jsonb', { nullable: true })
  evaluationResults: EvaluationResult[];

  @Column('jsonb', { nullable: true })
  testDatasets: TestDataset[];

  @Column('jsonb', { nullable: true })
  driftMetrics: DriftMetrics;

  @Column('jsonb', { nullable: true })
  performanceBaseline: PerformanceBaseline;

  @Column('jsonb', { nullable: true })
  deploymentConfig: DeploymentConfig;

  @Column('jsonb', { nullable: true })
  monitoringConfig: MonitoringConfig;

  @Column('jsonb', { nullable: true })
  rollbackConfig: RollbackConfig;

  @Column('timestamp', { nullable: true })
  promotedAt: Date;

  @Column('uuid', { nullable: true })
  promotedBy: string;

  @Column('jsonb', { nullable: true })
  promotionHistory: PromotionRecord[];

  @Column('jsonb', { nullable: true })
  metadata: Record<string, any>;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}

export interface Artifact {
  name: string;
  type: 'model' | 'weights' | 'config' | 'vocabulary' | 'tokenizer' | 'preprocessor' | 'other';
  path: string;
  size: number;
  hash: string;
  format: string;
  metadata?: Record<string, any>;
}

export interface EvaluationResult {
  dataset: string;
  metrics: Record<string, number>;
  confusionMatrix?: number[][];
  rocCurve?: { fpr: number[]; tpr: number[] };
  prCurve?: { precision: number[]; recall: number[] };
  calibrationCurve?: { meanPredicted: number[]; fractionPositive: number[] };
  evaluatedAt: Date;
  evaluatedBy: string;
  runId?: string;
}

export interface TestDataset {
  name: string;
  version: string;
  size: number;
  metrics: Record<string, number>;
  dataHash: string;
}

export interface DriftMetrics {
  dataDrift: number;
  conceptDrift: number;
  featureDrift: Record<string, number>;
  targetDrift: number;
  lastChecked: Date;
  threshold: number;
  alerting: boolean;
}

export interface PerformanceBaseline {
  metrics: Record<string, number>;
  confidenceIntervals: Record<string, [number, number]>;
  sampleSize: number;
  establishedAt: Date;
}


export interface RollbackTrigger {
  metric: string;
  condition: 'greater_than' | 'less_than';
  threshold: number;
  duration: number;
}

export interface PromotionRecord {
  fromStage: string;
  toStage: string;
  promotedBy: string;
  promotedAt: Date;
  reason: string;
  approvalId?: string;
}

export interface DeploymentConfig {
  replicas: number;
  resources: ResourceRequirements;
  autoscaling: AutoscalingConfig;
  endpoints: EndpointConfig[];
  healthChecks: HealthCheckConfig;
  rollingUpdate: RollingUpdateConfig;
}

export interface ResourceRequirements {
  cpu: string;
  memory: string;
  gpu?: string;
  gpuType?: string;
}

export interface AutoscalingConfig {
  enabled: boolean;
  minReplicas: number;
  maxReplicas: number;
  targetCPUUtilization: number;
  targetMemoryUtilization: number;
}

export interface EndpointConfig {
  name: string;
  path: string;
  protocol: string;
}

export interface HealthCheckConfig {
  livenessPath: string;
  readinessPath: string;
}

export interface RollingUpdateConfig {
  maxSurge: number;
  maxUnavailable: number;
}

export interface MonitoringConfig {
  enabled: boolean;
  metricsPort: number;
  logLevel: string;
}

export interface RollbackConfig {
  enabled: boolean;
}
