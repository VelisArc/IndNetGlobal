import {
  Entity,
  Column,
  PrimaryGeneratedColumn,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
  ManyToOne,
  JoinColumn,
  OneToMany,
} from 'typeorm';
import { Organization } from '../../iam/entities/organization.entity';
import { User } from '../../iam/entities/user.entity';

export enum PredictiveModelType {
  DEMAND_FORECASTING = 'demand_forecasting',
  SUPPLIER_RISK = 'supplier_risk',
  PRICE_PREDICTION = 'price_prediction',
  LEAD_TIME_PREDICTION = 'lead_time_prediction',
  INVENTORY_OPTIMIZATION = 'inventory_optimization',
  CASH_FLOW_FORECASTING = 'cash_flow_forecasting',
  REVENUE_FORECASTING = 'revenue_forecasting',
  CHURN_PREDICTION = 'churn_prediction',
  FRAUD_DETECTION = 'fraud_detection',
  ANOMALY_DETECTION = 'anomaly_detection',
  QUALITY_PREDICTION = 'quality_prediction',
  MAINTENANCE_PREDICTION = 'maintenance_prediction',
  YIELD_PREDICTION = 'yield_prediction',
  CAPACITY_PLANNING = 'capacity_planning',
  WORKFORCE_PLANNING = 'workforce_planning',
  RISK_SCORING = 'risk_scoring',
  CREDIT_SCORING = 'credit_scoring',
  SPEND_FORECASTING = 'spend_forecasting',
  CONTRACT_RISK = 'contract_risk',
  COMPLIANCE_RISK = 'compliance_risk',
  ESG_SCORING = 'esg_scoring',
  CARBON_FOOTPRINT = 'carbon_footprint',
  SUSTAINABILITY_PREDICTION = 'sustainability_prediction',
  CUSTOM = 'custom',
}

export enum PredictiveModelFramework {
  PYTORCH = 'pytorch',
  TENSORFLOW = 'tensorflow',
  SCIKIT_LEARN = 'scikit_learn',
  XGBOOST = 'xgboost',
  LIGHTGBM = 'lightgbm',
  PROPHET = 'prophet',
  STATSMODELS = 'statsmodels',
  H2O = 'h2o',
  AUTOML = 'automl',
  CUSTOM = 'custom',
  ENSEMBLE = 'ensemble',
}

export enum PredictiveModelStatus {
  DRAFT = 'draft',
  TRAINING = 'training',
  TRAINED = 'trained',
  VALIDATING = 'validating',
  VALIDATED = 'validated',
  DEPLOYING = 'deploying',
  DEPLOYED = 'deployed',
  ARCHIVED = 'archived',
  FAILED = 'failed',
  DEPRECATED = 'deprecated',
}

export enum PredictionHorizon {
  REAL_TIME = 'real_time',
  HOURLY = 'hourly',
  DAILY = 'daily',
  WEEKLY = 'weekly',
  MONTHLY = 'monthly',
  QUARTERLY = 'quarterly',
  YEARLY = 'yearly',
  CUSTOM = 'custom',
}

export enum PredictionGranularity {
  ORGANIZATION = 'organization',
  SUPPLIER = 'supplier',
  CUSTOMER = 'customer',
  PRODUCT = 'product',
  CATEGORY = 'category',
  WAREHOUSE = 'warehouse',
  LOCATION = 'location',
  CONTRACT = 'contract',
  PROJECT = 'project',
  SKU = 'sku',
  BATCH = 'batch',
  LOT = 'lot',
  ASSET = 'asset',
  EMPLOYEE = 'employee',
  TEAM = 'team',
  DEPARTMENT = 'department',
}

@Entity('predictive_models')
@Index(['organizationId', 'modelType', 'status'])
@Index(['organizationId', 'createdAt'])
@Index(['name'])
export class PredictiveModel {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  @Index()
  organizationId: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ type: 'varchar', length: 255 })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ type: 'enum', enum: PredictiveModelType })
  modelType: PredictiveModelType;

  @Column({ type: 'enum', enum: PredictiveModelFramework })
  framework: PredictiveModelFramework;

  @Column({ type: 'enum', enum: PredictiveModelStatus, default: PredictiveModelStatus.DRAFT })
  status: PredictiveModelStatus;

  @Column({ type: 'varchar', length: 50, nullable: true })
  version: string;

  @Column({ type: 'jsonb', nullable: true })
  hyperparameters: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  featureConfig: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  targetConfig: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  trainingConfig: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  validationConfig: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  dataSchema: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  performanceMetrics: Record<string, number>;

  @Column({ type: 'jsonb', nullable: true })
  featureImportance: Record<string, number>;

  @Column({ type: 'text', nullable: true })
  modelArtifactPath: string;

  @Column({ type: 'text', nullable: true })
  preprocessingPipelinePath: string;

  @Column({ type: 'text', nullable: true })
  postprocessingPipelinePath: string;

  @Column({ type: 'enum', enum: PredictionHorizon })
  predictionHorizon: PredictionHorizon;

  @Column({ type: 'enum', enum: PredictionGranularity })
  predictionGranularity: PredictionGranularity;

  @Column({ type: 'int', nullable: true })
  lookbackWindow: number;

  @Column({ type: 'int', nullable: true })
  forecastHorizon: number;

  @Column({ type: 'jsonb', nullable: true })
  seasonalityConfig: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  externalFactors: string[];

  @Column({ type: 'jsonb', nullable: true })
  driftDetectionConfig: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  monitoringConfig: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  alertingConfig: Record<string, any>;

  @Column({ type: 'uuid', nullable: true })
  trainedByUserId: string;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'trained_by_user_id' })
  trainedByUser: User;

  @Column({ type: 'uuid', nullable: true })
  validatedByUserId: string;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'validated_by_user_id' })
  validatedByUser: User;

  @Column({ type: 'uuid', nullable: true })
  deployedByUserId: string;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'deployed_by_user_id' })
  deployedByUser: User;

  @Column({ type: 'timestamp with time zone', nullable: true })
  trainedAt: Date;

  @Column({ type: 'timestamp with time zone', nullable: true })
  validatedAt: Date;

  @Column({ type: 'timestamp with time zone', nullable: true })
  deployedAt: Date;

  @Column({ type: 'timestamp with time zone', nullable: true })
  lastRetrainedAt: Date;

  @Column({ type: 'timestamp with time zone', nullable: true })
  nextRetrainAt: Date;

  @Column({ type: 'int', default: 0 })
  trainingRunCount: number;

  @Column({ type: 'int', default: 0 })
  predictionCount: number;

  @Column({ type: 'float', nullable: true })
  avgPredictionLatencyMs: number;

  @Column({ type: 'boolean', default: false })
  isAutoRetrain: boolean;

  @Column({ type: 'boolean', default: false })
  isChampion: boolean;

  @Column({ type: 'uuid', nullable: true })
  challengerModelId: string;

  @Column({ type: 'jsonb', nullable: true })
  abTestConfig: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  metadata: Record<string, any>;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;

  @OneToMany(() => ModelPrediction, prediction => prediction.model)
  predictions: ModelPrediction[];

  @OneToMany(() => ModelTrainingRun, run => run.model)
  trainingRuns: ModelTrainingRun[];
}

@Entity('model_training_runs')
@Index(['organizationId', 'modelId', 'createdAt'])
@Index(['status'])
export class ModelTrainingRun {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  @Index()
  organizationId: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ type: 'uuid' })
  @Index()
  modelId: string;

  @ManyToOne(() => PredictiveModel, model => model.trainingRuns)
  @JoinColumn({ name: 'model_id' })
  model: PredictiveModel;

  @Column({ type: 'varchar', length: 50 })
  runId: string; // e.g., "RUN-2024-001"

  @Column({ type: 'enum', enum: ['pending', 'running', 'completed', 'failed', 'cancelled'], default: 'pending' })
  status: string;

  @Column({ type: 'jsonb', nullable: true })
  hyperparameters: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  trainingDataStats: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  validationDataStats: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  metrics: Record<string, number>;

  @Column({ type: 'jsonb', nullable: true })
  epochMetrics: Array<Record<string, number>>;

  @Column({ type: 'text', nullable: true })
  artifactPath: string;

  @Column({ type: 'text', nullable: true })
  logsPath: string;

  @Column({ type: 'text', nullable: true })
  errorMessage: string;

  @Column({ type: 'int', nullable: true })
  durationSeconds: number;

  @Column({ type: 'jsonb', nullable: true })
  resourceUsage: Record<string, any>;

  @Column({ type: 'uuid', nullable: true })
  triggeredByUserId: string;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'triggered_by_user_id' })
  triggeredByUser: User;

  @Column({ type: 'timestamp with time zone', nullable: true })
  startedAt: Date;

  @Column({ type: 'timestamp with time zone', nullable: true })
  completedAt: Date;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}

@Entity('model_predictions')
@Index(['organizationId', 'modelId', 'createdAt'])
@Index(['organizationId', 'entityType', 'entityId', 'createdAt'])
@Index(['predictionTimestamp'])
export class ModelPrediction {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  @Index()
  organizationId: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ type: 'uuid' })
  @Index()
  modelId: string;

  @ManyToOne(() => PredictiveModel, model => model.predictions)
  @JoinColumn({ name: 'model_id' })
  model: PredictiveModel;

  @Column({ type: 'varchar', length: 100, nullable: true })
  @Index()
  entityType: string;

  @Column({ type: 'uuid', nullable: true })
  @Index()
  entityId: string;

  @Column({ type: 'jsonb' })
  inputFeatures: Record<string, any>;

  @Column({ type: 'jsonb' })
  prediction: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  confidenceIntervals: Record<string, { lower: number; upper: number; level: number }>;

  @Column({ type: 'float', nullable: true })
  confidenceScore: number;

  @Column({ type: 'float', nullable: true })
  uncertaintyScore: number;

  @Column({ type: 'timestamp with time zone' })
  predictionTimestamp: Date;

  @Column({ type: 'timestamp with time zone', nullable: true })
  actualTimestamp: Date;

  @Column({ type: 'jsonb', nullable: true })
  actualValues: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  accuracyMetrics: Record<string, number>;

  @Column({ type: 'enum', enum: ['pending', 'accurate', 'inaccurate', 'unverified'], default: 'pending' })
  verificationStatus: string;

  @Column({ type: 'jsonb', nullable: true })
  explanation: Record<string, any>; // SHAP, LIME, etc.

  @Column({ type: 'jsonb', nullable: true })
  featureContributions: Record<string, number>;

  @Column({ type: 'varchar', length: 100, nullable: true })
  requestedBy: string;

  @Column({ type: 'uuid', nullable: true })
  requestedByUserId: string;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'requested_by_user_id' })
  requestedByUser: User;

  @Column({ type: 'int', nullable: true })
  latencyMs: number;

  @Column({ type: 'jsonb', nullable: true })
  metadata: Record<string, any>;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}

@Entity('prediction_scenarios')
@Index(['organizationId', 'modelId'])
@Index(['organizationId', 'name'])
export class PredictionScenario {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  @Index()
  organizationId: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ type: 'uuid' })
  @Index()
  modelId: string;

  @ManyToOne(() => PredictiveModel)
  @JoinColumn({ name: 'model_id' })
  model: PredictiveModel;

  @Column({ type: 'varchar', length: 255 })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ type: 'jsonb' })
  inputOverrides: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  assumptions: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  constraints: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  results: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  sensitivityAnalysis: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  monteCarloResults: Record<string, any>;

  @Column({ type: 'uuid', nullable: true })
  createdByUserId: string;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'created_by_user_id' })
  createdByUser: User;

  @Column({ type: 'timestamp with time zone', nullable: true })
  executedAt: Date;

  @Column({ type: 'int', nullable: true })
  executionTimeMs: number;

  @Column({ type: 'jsonb', nullable: true })
  metadata: Record<string, any>;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}

@Entity('optimization_jobs')
@Index(['organizationId', 'status'])
@Index(['organizationId', 'modelId'])
export class OptimizationJob {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  @Index()
  organizationId: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ type: 'uuid', nullable: true })
  @Index()
  modelId: string;

  @ManyToOne(() => PredictiveModel)
  @JoinColumn({ name: 'model_id' })
  model: PredictiveModel;

  @Column({ type: 'varchar', length: 255 })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ type: 'enum', enum: ['pending', 'running', 'completed', 'failed', 'cancelled'], default: 'pending' })
  status: string;

  @Column({ type: 'varchar', length: 100 })
  algorithm: string; // 'genetic', 'simulated_annealing', 'gradient_descent', 'bayesian', 'reinforcement_learning', 'linear_programming', 'mixed_integer', 'custom'

  @Column({ type: 'jsonb' })
  objectiveFunction: Record<string, any>;

  @Column({ type: 'jsonb' })
  constraints: Record<string, any>;

  @Column({ type: 'jsonb' })
  variables: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  initialSolution: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  bestSolution: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  paretoFrontier: Array<Record<string, any>>;

  @Column({ type: 'jsonb', nullable: true })
  convergenceHistory: Array<Record<string, any>>;

  @Column({ type: 'int', default: 1000 })
  maxIterations: number;

  @Column({ type: 'int', nullable: true })
  currentIteration: number;

  @Column({ type: 'float', nullable: true })
  bestObjectiveValue: number;

  @Column({ type: 'float', nullable: true })
  convergenceThreshold: number;

  @Column({ type: 'jsonb', nullable: true })
  intermediateResults: Array<Record<string, any>>;

  @Column({ type: 'uuid', nullable: true })
  submittedByUserId: string;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'submitted_by_user_id' })
  submittedByUser: User;

  @Column({ type: 'timestamp with time zone', nullable: true })
  startedAt: Date;

  @Column({ type: 'timestamp with time zone', nullable: true })
  completedAt: Date;

  @Column({ type: 'int', nullable: true })
  durationSeconds: number;

  @Column({ type: 'text', nullable: true })
  errorMessage: string;

  @Column({ type: 'jsonb', nullable: true })
  metadata: Record<string, any>;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}