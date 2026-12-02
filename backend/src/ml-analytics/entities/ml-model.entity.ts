import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  ManyToOne,
  JoinColumn,
  Index,
  OneToMany,
} from 'typeorm';
import { Organization } from '../../iam/entities/organization.entity';
import { User } from '../../iam/entities/user.entity';

export enum MLModelType {
  DEMAND_FORECASTING = 'demand_forecasting',
  ANOMALY_DETECTION = 'anomaly_detection',
  PRICE_OPTIMIZATION = 'price_optimization',
  CUSTOMER_CHURN = 'customer_churn',
  RECOMMENDATION = 'recommendation',
  SPEND_CLASSIFICATION = 'spend_classification',
  SUPPLIER_RISK = 'supplier_risk',
  INVENTORY_OPTIMIZATION = 'inventory_optimization',
  CASH_FLOW_PREDICTION = 'cash_flow_prediction',
  FRAUD_DETECTION = 'fraud_detection',
  LEAD_SCORING = 'lead_scoring',
  CONTRACT_RISK = 'contract_risk',
  CUSTOM = 'custom',
}

export enum MLModelStatus {
  DRAFT = 'draft',
  TRAINING = 'training',
  TRAINED = 'trained',
  DEPLOYED = 'deployed',
  DEPRECATED = 'deprecated',
  FAILED = 'failed',
}

export enum MLModelFramework {
  SCIKIT_LEARN = 'scikit_learn',
  XGBOOST = 'xgboost',
  LIGHTGBM = 'lightgbm',
  TENSORFLOW = 'tensorflow',
  PYTORCH = 'pytorch',
  PROPHET = 'prophet',
  STATSMODELS = 'statsmodels',
  CUSTOM = 'custom',
}

@Entity('ml_models')
@Index(['organizationId', 'type'])
@Index(['organizationId', 'status'])
export class MLModel {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', length: 255 })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({
    type: 'simple-enum',
    enum: MLModelType,
  })
  type: MLModelType;

  @Column({
    type: 'simple-enum',
    enum: MLModelStatus,
    default: MLModelStatus.DRAFT,
  })
  status: MLModelStatus;

  @Column({
    type: 'simple-enum',
    enum: MLModelFramework,
  })
  framework: MLModelFramework;

  @Column({ type: 'varchar', length: 100, nullable: true })
  version: string;

  @Column({ type: 'simple-json', nullable: true })
  hyperparameters: Record<string, any>;

  @Column({ type: 'simple-json', nullable: true })
  featureConfig: Record<string, any>;

  @Column({ type: 'simple-json', nullable: true })
  trainingConfig: Record<string, any>;

  @Column({ type: 'simple-json', nullable: true })
  metrics: Record<string, number>;

  @Column({ type: 'simple-json', nullable: true })
  featureImportance: Record<string, number>;

  @Column({ type: 'varchar', length: 500, nullable: true })
  modelArtifactPath: string;

  @Column({ type: 'varchar', length: 500, nullable: true })
  preprocessingArtifactPath: string;

  @Column({ type: Date, nullable: true })
  trainedAt: Date;

  @Column({ type: Date, nullable: true })
  deployedAt: Date;

  @Column({ type: Date, nullable: true })
  lastPredictedAt: Date;

  @Column({ type: 'int', default: 0 })
  predictionCount: number;

  @Column({ type: 'simple-json', nullable: true })
  driftMetrics: Record<string, number>;

  @Column({ type: 'boolean', default: false })
  isAutoRetrain: boolean;

  @Column({ type: 'int', nullable: true })
  retrainIntervalDays: number;

  @Column({ type: Date, nullable: true })
  nextRetrainAt: Date;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ type: 'uuid' })
  organizationId: string;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'created_by' })
  createdBy: User;

  @Column({ type: 'uuid' })
  createdById: string;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;

  @OneToMany(() => MLPrediction, (prediction) => prediction.model)
  predictions: MLPrediction[];

  @OneToMany(() => MLTrainingJob, (job) => job.model)
  trainingJobs: MLTrainingJob[];
}

@Entity('ml_predictions')
@Index(['modelId', 'createdAt'])
@Index(['organizationId', 'entityType', 'entityId'])
@Index(['createdAt'])
export class MLPrediction {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @ManyToOne(() => MLModel)
  @JoinColumn({ name: 'model_id' })
  model: MLModel;

  @Column({ type: 'uuid' })
  modelId: string;

  @Column({ type: 'varchar', length: 100 })
  entityType: string;

  @Column({ type: 'uuid' })
  entityId: string;

  @Column({ type: 'simple-json' })
  inputFeatures: Record<string, any>;

  @Column({ type: 'simple-json' })
  prediction: Record<string, any>;

  @Column({ type: 'simple-json', nullable: true })
  explanation: Record<string, any>;

  @Column({ type: 'decimal', precision: 10, scale: 4, nullable: true })
  confidence: number;

  @Column({ type: 'boolean', default: false })
  isActualKnown: boolean;

  @Column({ type: 'simple-json', nullable: true })
  actualValue: Record<string, any>;

  @Column({ type: 'decimal', precision: 10, scale: 4, nullable: true })
  accuracy: number;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ type: 'uuid' })
  organizationId: string;

  @CreateDateColumn()
  createdAt: Date;
}

@Entity('ml_training_jobs')
@Index(['modelId', 'status'])
@Index(['organizationId', 'status'])
export class MLTrainingJob {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @ManyToOne(() => MLModel)
  @JoinColumn({ name: 'model_id' })
  model: MLModel;

  @Column({ type: 'uuid' })
  modelId: string;

  @Column({ type: 'simple-json', nullable: true })
  trainingDataConfig: Record<string, any>;

  @Column({ type: 'simple-json', nullable: true })
  hyperparameters: Record<string, any>;

  @Column({
    type: 'simple-enum',
    enum: ['pending', 'running', 'completed', 'failed', 'cancelled'],
    default: 'pending',
  })
  status: string;

  @Column({ type: 'simple-json', nullable: true })
  metrics: Record<string, number>;

  @Column({ type: 'text', nullable: true })
  errorMessage: string;

  @Column({ type: Date, nullable: true })
  startedAt: Date;

  @Column({ type: Date, nullable: true })
  completedAt: Date;

  @Column({ type: 'int', nullable: true })
  durationSeconds: number;

  @Column({ type: 'simple-json', nullable: true })
  resourceUsage: Record<string, any>;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ type: 'uuid' })
  organizationId: string;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'triggered_by' })
  triggeredBy: User;

  @Column({ type: 'uuid' })
  triggeredById: string;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}

@Entity('ml_features')
@Index(['organizationId', 'entityType'])
@Index(['featureGroup'])
export class MLFeature {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', length: 100 })
  name: string;

  @Column({ type: 'varchar', length: 100 })
  entityType: string;

  @Column({ type: 'varchar', length: 100, nullable: true })
  featureGroup: string;

  @Column({ type: 'varchar', length: 50 })
  dataType: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ type: 'simple-json', nullable: true })
  transformation: Record<string, any>;

  @Column({ type: 'simple-json', nullable: true })
  validationRules: Record<string, any>;

  @Column({ type: 'simple-json', nullable: true })
  statistics: Record<string, any>;

  @Column({ type: 'boolean', default: true })
  isActive: boolean;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ type: 'uuid' })
  organizationId: string;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}

@Entity('ml_analytics_feature_values')
@Index(['featureId', 'entityId'])
@Index(['organizationId', 'entityType', 'entityId'])
export class MLFeatureValue {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @ManyToOne(() => MLFeature)
  @JoinColumn({ name: 'feature_id' })
  feature: MLFeature;

  @Column({ type: 'uuid' })
  featureId: string;

  @Column({ type: 'varchar', length: 100 })
  entityType: string;

  @Column({ type: 'uuid' })
  entityId: string;

  @Column({ type: 'simple-json' })
  value: Record<string, any>;

  @Column({ type: Date, nullable: true })
  validFrom: Date;

  @Column({ type: Date, nullable: true })
  validTo: Date;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ type: 'uuid' })
  organizationId: string;

  @CreateDateColumn()
  createdAt: Date;
}

@Entity('ml_anomaly_alerts')
@Index(['organizationId', 'status'])
@Index(['modelId', 'createdAt'])
@Index(['entityType', 'entityId'])
export class MLAnomalyAlert {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @ManyToOne(() => MLModel)
  @JoinColumn({ name: 'model_id' })
  model: MLModel;

  @Column({ type: 'uuid' })
  modelId: string;

  @Column({ type: 'varchar', length: 100 })
  entityType: string;

  @Column({ type: 'uuid' })
  entityId: string;

  @Column({ type: 'simple-json' })
  anomalyDetails: Record<string, any>;

  @Column({ type: 'decimal', precision: 10, scale: 4 })
  anomalyScore: number;

  @Column({ type: 'decimal', precision: 10, scale: 4 })
  threshold: number;

  @Column({
    type: 'simple-enum',
    enum: ['low', 'medium', 'high', 'critical'],
  })
  severity: string;

  @Column({
    type: 'simple-enum',
    enum: ['open', 'investigating', 'resolved', 'false_positive', 'suppressed'],
    default: 'open',
  })
  status: string;

  @Column({ type: 'text', nullable: true })
  resolutionNotes: string;

  @ManyToOne(() => User, { nullable: true })
  @JoinColumn({ name: 'assigned_to' })
  assignedTo: User;

  @Column({ type: 'uuid', nullable: true })
  assignedToId: string;

  @Column({ type: Date, nullable: true })
  resolvedAt: Date;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ type: 'uuid' })
  organizationId: string;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}