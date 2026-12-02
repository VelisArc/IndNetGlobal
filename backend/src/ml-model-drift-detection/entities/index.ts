import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
  ManyToOne,
  JoinColumn,
  OneToMany,
} from 'typeorm';
import { Organization } from '../../iam/entities/organization.entity';
import { User } from '../../iam/entities/user.entity';

export enum ModelType {
  CLASSIFICATION = 'classification',
  REGRESSION = 'regression',
  CLUSTERING = 'clustering',
  FORECASTING = 'forecasting',
  NLP = 'nlp',
  COMPUTER_VISION = 'computer_vision',
  RECOMMENDATION = 'recommendation',
  ANOMALY_DETECTION = 'anomaly_detection',
  GENERATIVE_AI = 'generative_ai',
}

export enum ModelStatus {
  DRAFT = 'draft',
  TRAINING = 'training',
  TRAINED = 'trained',
  DEPLOYED = 'deployed',
  DEPRECATED = 'deprecated',
  ARCHIVED = 'archived',
  FAILED = 'failed',
}

export enum DriftType {
  DATA_DRIFT = 'data_drift',
  CONCEPT_DRIFT = 'concept_drift',
  PREDICTION_DRIFT = 'prediction_drift',
  FEATURE_DRIFT = 'feature_drift',
  LABEL_DRIFT = 'label_drift',
}

export enum DriftSeverity {
  CRITICAL = 'critical',
  HIGH = 'high',
  MEDIUM = 'medium',
  LOW = 'low',
  INFO = 'info',
}

export enum AlertStatus {
  OPEN = 'open',
  ACKNOWLEDGED = 'acknowledged',
  RESOLVED = 'resolved',
  SUPPRESSED = 'suppressed',
}

@Entity('ml_models')
@Index(['organizationId', 'status'])
@Index(['organizationId', 'modelType'])
@Index(['organizationId', 'createdAt'])
@Index(['modelId'])
export class MlModel {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  @Index()
  organizationId: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organizationId' })
  organization: Organization;

  @Column({ type: 'uuid', nullable: true })
  @Index()
  createdById: string;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'createdById' })
  createdBy: User;

  @Column()
  @Index()
  modelId: string;

  @Column()
  name: string;

  @Column({ type: 'text' })
  description: string;

  @Column({ type: 'enum', enum: ModelType })
  @Index()
  modelType: ModelType;

  @Column({ type: 'enum', enum: ModelStatus, default: ModelStatus.DRAFT })
  @Index()
  status: ModelStatus;

  @Column({ type: 'text', nullable: true })
  version: string;

  @Column({ type: 'text', nullable: true })
  algorithm: string;

  @Column({ type: 'text', nullable: true })
  framework: string;

  @Column({ type: 'text', nullable: true })
  frameworkVersion: string;

  @Column({ type: 'jsonb', nullable: true })
  hyperparameters: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  trainingMetadata: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  featureSchema: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  labelSchema: Record<string, any>;

  @Column({ type: 'text', nullable: true })
  modelArtifactUrl: string;

  @Column({ type: 'text', nullable: true })
  modelChecksum: string;

  @Column({ type: 'jsonb', nullable: true })
  performanceMetrics: Record<string, any>;

  @Column({ type: 'decimal', precision: 5, scale: 2, default: 0 })
  accuracyScore: number;

  @Column({ type: 'decimal', precision: 5, scale: 2, default: 0 })
  driftScore: number;

  @Column({ type: 'boolean', default: false })
  isDriftDetected: boolean;

  @Column({ type: 'jsonb', nullable: true })
  driftConfiguration: Record<string, any>;

  @Column({ nullable: true })
  lastDriftCheckAt: Date;

  @Column({ nullable: true })
  deployedAt: Date;

  @Column({ nullable: true })
  deprecatedAt: Date;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;

  @Column({ nullable: true })
  updatedById: string;

  @OneToMany(() => ModelDriftReport, (r) => r.model)
  driftReports: ModelDriftReport[];

  @OneToMany(() => DriftAlert, (a) => a.model)
  driftAlerts: DriftAlert[];

  @OneToMany(() => ModelPerformanceBaseline, (b) => b.model)
  baselines: ModelPerformanceBaseline[];
}

@Entity('model_drift_reports')
@Index(['organizationId', 'driftType'])
@Index(['organizationId', 'severity'])
@Index(['modelId'])
@Index(['reportId'])
@Index(['createdAt'])
export class ModelDriftReport {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  @Index()
  organizationId: string;

  @Column({ type: 'uuid' })
  @Index()
  modelId: string;

  @ManyToOne(() => MlModel)
  @JoinColumn({ name: 'modelId' })
  model: MlModel;

  @Column()
  @Index()
  reportId: string;

  @Column({ type: 'enum', enum: DriftType })
  @Index()
  driftType: DriftType;

  @Column({ type: 'enum', enum: DriftSeverity })
  @Index()
  severity: DriftSeverity;

  @Column({ type: 'decimal', precision: 5, scale: 4 })
  driftScore: number;

  @Column({ type: 'decimal', precision: 5, scale: 4 })
  threshold: number;

  @Column({ type: 'boolean' })
  isDriftDetected: boolean;

  @Column({ type: 'text', nullable: true })
  affectedFeatures: string;

  @Column({ type: 'jsonb', nullable: true })
  featureDriftDetails: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  statisticalTests: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  distributionComparison: Record<string, any>;

  @Column({ type: 'text', nullable: true })
  sampleSize: string;

  @Column({ type: 'text', nullable: true })
  referencePeriod: string;

  @Column({ type: 'text', nullable: true })
  currentPeriod: string;

  @Column({ type: 'jsonb', nullable: true })
  recommendations: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  metadata: Record<string, any>;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;

  @Column({ nullable: true })
  updatedById: string;

  @OneToMany(() => DriftAlert, (a) => a.driftReport)
  alerts: DriftAlert[];
}

@Entity('drift_alerts')
@Index(['organizationId', 'status'])
@Index(['organizationId', 'severity'])
@Index(['modelId'])
@Index(['alertId'])
@Index(['createdAt'])
export class DriftAlert {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  @Index()
  organizationId: string;

  @Column({ type: 'uuid' })
  @Index()
  modelId: string;

  @ManyToOne(() => MlModel)
  @JoinColumn({ name: 'modelId' })
  model: MlModel;

  @Column({ type: 'uuid', nullable: true })
  @Index()
  driftReportId: string;

  @ManyToOne(() => ModelDriftReport)
  @JoinColumn({ name: 'driftReportId' })
  driftReport: ModelDriftReport;

  @Column()
  @Index()
  alertId: string;

  @Column()
  title: string;

  @Column({ type: 'text' })
  description: string;

  @Column({ type: 'enum', enum: DriftSeverity })
  @Index()
  severity: DriftSeverity;

  @Column({ type: 'enum', enum: AlertStatus, default: AlertStatus.OPEN })
  @Index()
  status: AlertStatus;

  @Column({ type: 'text', nullable: true })
  assignedToId: string;

  @Column({ type: 'text', nullable: true })
  assignedToName: string;

  @Column({ type: 'text', nullable: true })
  recommendedAction: string;

  @Column({ type: 'jsonb', nullable: true })
  evidence: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  metadata: Record<string, any>;

  @Column({ nullable: true })
  acknowledgedAt: Date;

  @Column({ nullable: true })
  acknowledgedById: string;

  @Column({ nullable: true })
  resolvedAt: Date;

  @Column({ nullable: true })
  resolvedById: string;

  @Column({ type: 'text', nullable: true })
  resolutionNotes: string;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}

@Entity('model_performance_baselines')
@Index(['organizationId', 'modelId'])
@Index(['baselineId'])
@Index(['createdAt'])
export class ModelPerformanceBaseline {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  @Index()
  organizationId: string;

  @Column({ type: 'uuid' })
  @Index()
  modelId: string;

  @ManyToOne(() => MlModel)
  @JoinColumn({ name: 'modelId' })
  model: MlModel;

  @Column()
  @Index()
  baselineId: string;

  @Column()
  name: string;

  @Column({ type: 'text' })
  description: string;

  @Column({ type: 'text', nullable: true })
  periodStart: string;

  @Column({ type: 'text', nullable: true })
  periodEnd: string;

  @Column({ type: 'jsonb' })
  performanceMetrics: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  featureStatistics: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  labelStatistics: Record<string, any>;

  @Column({ type: 'decimal', precision: 5, scale: 4, default: 0 })
  accuracy: number;

  @Column({ type: 'decimal', precision: 5, scale: 4, default: 0 })
  precision: number;

  @Column({ type: 'decimal', precision: 5, scale: 4, default: 0 })
  recall: number;

  @Column({ type: 'decimal', precision: 5, scale: 4, default: 0 })
  f1Score: number;

  @Column({ type: 'decimal', precision: 5, scale: 4, default: 0 })
  rocAuc: number;

  @Column({ type: 'decimal', precision: 5, scale: 4, default: 0 })
  meanSquaredError: number;

  @Column({ type: 'decimal', precision: 5, scale: 4, default: 0 })
  meanAbsoluteError: number;

  @Column({ type: 'decimal', precision: 5, scale: 4, default: 0 })
  r2Score: number;

  @Column({ type: 'boolean', default: false })
  isActive: boolean;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}
