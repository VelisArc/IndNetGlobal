import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  ManyToOne,
  JoinColumn,
  OneToMany,
  Index,
} from 'typeorm';
import { Organization } from '../../iam/entities/organization.entity';
import { ModelMonitoringAlert } from './monitoring.entity';
import { ModelExplainabilityReport, ModelFairnessReport } from './explainability.entity';
import { ModelAuditLog } from './audit-privacy.entity';

export enum ModelStatus {
  DRAFT = 'draft',
  TRAINING = 'training',
  VALIDATING = 'validating',
  STAGING = 'staging',
  PRODUCTION = 'production',
  DEPRECATED = 'deprecated',
  ARCHIVED = 'archived',
}

export enum ModelType {
  CLASSIFICATION = 'classification',
  REGRESSION = 'regression',
  CLUSTERING = 'clustering',
  ANOMALY_DETECTION = 'anomaly_detection',
  NLP = 'nlp',
  COMPUTER_VISION = 'computer_vision',
  TIME_SERIES = 'time_series',
  RECOMMENDATION = 'recommendation',
  GENERATIVE = 'generative',
  REINFORCEMENT_LEARNING = 'reinforcement_learning',
  MULTI_MODAL = 'multi_modal',
  CUSTOM = 'custom',
}

export enum ModelFramework {
  TENSORFLOW = 'tensorflow',
  PYTORCH = 'pytorch',
  SCIKIT_LEARN = 'scikit_learn',
  XGBOOST = 'xgboost',
  LIGHTGBM = 'lightgbm',
  CATBOOST = 'catboost',
  HUGGING_FACE = 'hugging_face',
  ONNX = 'onnx',
  MLFLOW = 'mlflow',
  CUSTOM = 'custom',
}

@Entity('ai_governance_model_registry')
@Index(['organizationId', 'status'])
@Index(['organizationId', 'modelType'])
@Index(['name', 'version'], { unique: true })
export class ModelRegistry {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organizationId: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ length: 255 })
  name: string;

  @Column({ length: 50 })
  version: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({
    type: 'enum',
    enum: ModelType,
  })
  modelType: ModelType;

  @Column({
    type: 'enum',
    enum: ModelFramework,
  })
  framework: ModelFramework;

  @Column({ length: 100, nullable: true })
  frameworkVersion: string;

  @Column({ type: 'jsonb', nullable: true })
  hyperparameters: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  trainingConfig: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  modelArchitecture: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  featureSchema: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  targetSchema: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  metadata: Record<string, any>;

  @Column({
    type: 'enum',
    enum: ModelStatus,
    default: ModelStatus.DRAFT,
  })
  status: ModelStatus;

  @Column({ type: 'uuid', nullable: true })
  parentModelId: string;

  @ManyToOne(() => ModelRegistry, { nullable: true })
  @JoinColumn({ name: 'parent_model_id' })
  parentModel: ModelRegistry;

  @Column({ type: 'jsonb', nullable: true })
  trainingMetrics: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  validationMetrics: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  testMetrics: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  productionMetrics: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  dataLineage: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  computeRequirements: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  deploymentConfig: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  monitoringConfig: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  explainabilityConfig: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  fairnessConfig: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  privacyConfig: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  securityConfig: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  complianceTags: string[];

  @Column({ type: 'jsonb', nullable: true })
  approvalWorkflow: Record<string, any>;

  @Column({ type: 'timestamp with time zone', nullable: true })
  deployedAt: Date;

  @Column({ type: 'timestamp with time zone', nullable: true })
  deprecatedAt: Date;

  @Column({ type: 'uuid', nullable: true })
  createdById: string;

  @Column({ type: 'uuid', nullable: true })
  approvedById: string;

  @Column({ type: 'timestamp with time zone', nullable: true })
  approvedAt: Date;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;

  @OneToMany(() => ModelVersion, (v) => v.model)
  versions: ModelVersion[];

  @OneToMany(() => ModelDeployment, (d) => d.model)
  deployments: ModelDeployment[];

  @OneToMany(() => ModelMonitoringAlert, (a) => a.model)
  alerts: ModelMonitoringAlert[];

  @OneToMany(() => ModelExplainabilityReport, (r) => r.model)
  explainabilityReports: ModelExplainabilityReport[];

  @OneToMany(() => ModelFairnessReport, (r) => r.model)
  fairnessReports: ModelFairnessReport[];

  @OneToMany(() => ModelAuditLog, (log) => log.model)
  auditLogs: ModelAuditLog[];
}

@Entity('ai_governance_model_version')
@Index(['modelId', 'version'], { unique: true })
@Index(['modelId', 'createdAt'])
export class ModelVersion {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  modelId: string;

  @ManyToOne(() => ModelRegistry, (m) => m.versions)
  @JoinColumn({ name: 'model_id' })
  model: ModelRegistry;

  @Column({ length: 50 })
  version: string;

  @Column({ type: 'text', nullable: true })
  changelog: string;

  @Column({ type: 'jsonb', nullable: true })
  artifacts: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  metrics: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  diffFromPrevious: Record<string, any>;

  @Column({ type: 'boolean', default: false })
  isProduction: boolean;

  @Column({ type: 'boolean', default: false })
  isStaging: boolean;

  @Column({ type: 'uuid', nullable: true })
  promotedById: string;

  @Column({ type: 'timestamp with time zone', nullable: true })
  promotedAt: Date;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;
}

@Entity('ai_governance_model_deployment')
@Index(['modelId', 'environment', 'status'])
@Index(['endpointUrl'])
export class ModelDeployment {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  modelId: string;

  @ManyToOne(() => ModelRegistry, (m) => m.deployments)
  @JoinColumn({ name: 'model_id' })
  model: ModelRegistry;

  @Column({ type: 'uuid' })
  modelVersionId: string;

  @ManyToOne(() => ModelVersion)
  @JoinColumn({ name: 'model_version_id' })
  modelVersion: ModelVersion;

  @Column({ length: 100 })
  environment: string;

  @Column({ length: 255 })
  endpointUrl: string;

  @Column({ type: 'jsonb', nullable: true })
  endpointConfig: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  infrastructureConfig: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  scalingConfig: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  trafficConfig: Record<string, any>;

  @Column({
    type: 'enum',
    enum: ['pending', 'deploying', 'active', 'paused', 'failed', 'rolling_back', 'terminated'],
    default: 'pending',
  })
  status: string;

  @Column({ type: 'jsonb', nullable: true })
  healthChecks: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  rollbackConfig: Record<string, any>;

  @Column({ type: 'timestamp with time zone', nullable: true })
  deployedAt: Date;

  @Column({ type: 'timestamp with time zone', nullable: true })
  terminatedAt: Date;

  @Column({ type: 'uuid', nullable: true })
  deployedById: string;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;

  @OneToMany(() => ModelDeploymentMetric, (m) => m.deployment)
  metrics: ModelDeploymentMetric[];

  @OneToMany(() => ModelDeploymentLog, (l) => l.deployment)
  logs: ModelDeploymentLog[];
}

@Entity('ai_governance_deployment_metric')
@Index(['deploymentId', 'timestamp'])
export class ModelDeploymentMetric {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  deploymentId: string;

  @ManyToOne(() => ModelDeployment, (d) => d.metrics)
  @JoinColumn({ name: 'deployment_id' })
  deployment: ModelDeployment;

  @Column({ type: 'jsonb' })
  metrics: Record<string, any>;

  @Column({ type: 'timestamp with time zone' })
  timestamp: Date;
}

@Entity('ai_governance_deployment_log')
@Index(['deploymentId', 'timestamp'])
export class ModelDeploymentLog {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  deploymentId: string;

  @ManyToOne(() => ModelDeployment, (d) => d.logs)
  @JoinColumn({ name: 'deployment_id' })
  deployment: ModelDeployment;

  @Column({ length: 50 })
  level: string;

  @Column({ type: 'text' })
  message: string;

  @Column({ type: 'jsonb', nullable: true })
  context: Record<string, any>;

  @Column({ type: 'timestamp with time zone' })
  timestamp: Date;
}
