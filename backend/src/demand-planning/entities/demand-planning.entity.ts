import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
  ManyToOne,
  OneToMany,
  JoinColumn,
} from 'typeorm';
import { Organization } from '../../iam/entities/organization.entity';
import { User } from '../../iam/entities/user.entity';

export enum ForecastModelType {
  ARIMA = 'arima',
  PROPHET = 'prophet',
  LSTM = 'lstm',
  XGBOOST = 'xgboost',
  ENSEMBLE = 'ensemble',
  MOVING_AVERAGE = 'moving_average',
  EXPONENTIAL_SMOOTHING = 'exponential_smoothing',
  LINEAR_REGRESSION = 'linear_regression',
  RANDOM_FOREST = 'random_forest',
  CUSTOM = 'custom',
}

export enum ForecastStatus {
  DRAFT = 'draft',
  TRAINING = 'training',
  TRAINED = 'trained',
  FAILED = 'failed',
  DEPLOYED = 'deployed',
  ARCHIVED = 'archived',
}

export enum ForecastGranularity {
  HOURLY = 'hourly',
  DAILY = 'daily',
  WEEKLY = 'weekly',
  MONTHLY = 'monthly',
  QUARTERLY = 'quarterly',
  YEARLY = 'yearly',
}

export enum ScenarioType {
  BASELINE = 'baseline',
  OPTIMISTIC = 'optimistic',
  PESSIMISTIC = 'pessimistic',
  CUSTOM = 'custom',
}

export enum PlanStatus {
  DRAFT = 'draft',
  SUBMITTED = 'submitted',
  APPROVED = 'approved',
  REJECTED = 'rejected',
  ACTIVE = 'active',
  COMPLETED = 'completed',
  ARCHIVED = 'archived',
}

@Entity('demand_forecast_models')
@Index(['organizationId', 'key'])
@Index(['status', 'modelType'])
export class DemandForecastModelEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organizationId: string;

  @Column({ length: 100 })
  key: string;

  @Column({ length: 255 })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ type: 'enum', enum: ForecastModelType })
  modelType: ForecastModelType;

  @Column({ type: 'enum', enum: ForecastStatus, default: ForecastStatus.DRAFT })
  status: ForecastStatus;

  @Column({ type: 'jsonb', nullable: true })
  configuration: {
    p?: number;
    d?: number;
    q?: number;
    seasonalP?: number;
    seasonalD?: number;
    seasonalQ?: number;
    seasonalPeriod?: number;
    growth?: 'linear' | 'logistic' | 'flat';
    changepointPriorScale?: number;
    seasonalityPriorScale?: number;
    holidaysPriorScale?: number;
    yearlySeasonality?: boolean;
    weeklySeasonality?: boolean;
    dailySeasonality?: boolean;
    hiddenLayers?: number[];
    dropout?: number;
    learningRate?: number;
    epochs?: number;
    batchSize?: number;
    sequenceLength?: number;
    nEstimators?: number;
    maxDepth?: number;
    learningRateXgb?: number;
    subsample?: number;
    colsampleBytree?: number;
    models?: string[];
    weights?: number[];
    forecastHorizon: number;
    confidenceInterval: number;
    movingAverageWindow?: number;
    featureEngineering?: {
      lagFeatures: boolean;
      rollingFeatures: boolean;
      datetimeFeatures: boolean;
      holidayFeatures: boolean;
      externalFeatures: string[];
    };
    hyperparameterTuning?: {
      enabled: boolean;
      method: 'grid' | 'random' | 'bayesian';
      maxTrials: number;
      metric: 'mae' | 'mse' | 'rmse' | 'mape' | 'smape';
    };
  };

  @Column({ type: 'jsonb', nullable: true })
  trainingData: {
    source: 'internal' | 'external' | 'manual';
    tableName?: string;
    query?: string;
    dateColumn: string;
    targetColumn: string;
    featureColumns?: string[];
    filters?: Record<string, any>;
    trainSplit: number;
    validationSplit: number;
    testSplit: number;
  };

  @Column({ type: 'jsonb', nullable: true })
  metrics: {
    train?: { mae: number; mse: number; rmse: number; mape: number; smape: number };
    validation?: { mae: number; mse: number; rmse: number; mape: number; smape: number };
    test?: { mae: number; mse: number; rmse: number; mape: number; smape: number };
    crossValidation?: Array<{ fold: number; mae: number; rmse: number; mape: number }>;
  };

  @Column({ type: 'jsonb', nullable: true })
  featureImportance: Record<string, number>;

  @Column({ type: 'jsonb', nullable: true })
  modelArtifact: {
    storagePath: string;
    format: 'pickle' | 'joblib' | 'onnx' | 'pmml' | 'h5' | 'savedmodel';
    sizeBytes: number;
    checksum: string;
  };

  @Column({ default: 1 })
  version: number;

  @Column({ type: 'uuid', nullable: true })
  parentModelId: string;

  @Column({ type: 'uuid', nullable: true })
  createdById: string;

  @Column({ type: 'uuid', nullable: true })
  updatedById: string;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;

  @Column({ nullable: true })
  trainedAt: Date;

  @Column({ nullable: true })
  deployedAt: Date;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'created_by' })
  createdBy: User;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'updated_by' })
  updatedBy: User;

  @ManyToOne(() => DemandForecastModelEntity)
  @JoinColumn({ name: 'parent_model_id' })
  parentModel: DemandForecastModelEntity;

  @OneToMany(() => DemandForecastModelEntity, m => m.parentModel)
  childModels: DemandForecastModelEntity[];

  @OneToMany(() => DemandForecastEntity, f => f.model)
  forecasts: DemandForecastEntity[];
}

@Entity('demand_forecasts')
@Index(['organizationId', 'modelId'])
@Index(['organizationId', 'entityType', 'entityId'])
@Index(['forecastDate', 'granularity'])
export class DemandForecastEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organizationId: string;

  @Column({ type: 'uuid' })
  modelId: string;

  @Column({ length: 50 })
  entityType: string;

  @Column({ type: 'uuid' })
  entityId: string;

  @Column({ type: 'enum', enum: ForecastGranularity })
  granularity: ForecastGranularity;

  @Column({ type: 'date' })
  forecastDate: Date;

  @Column({ type: 'date' })
  startDate: Date;

  @Column({ type: 'date' })
  endDate: Date;

  @Column({ type: 'jsonb' })
  predictions: Array<{
    date: string;
    predictedValue: number;
    lowerBound: number;
    upperBound: number;
    confidence: number;
  }>;

  @Column({ type: 'jsonb', nullable: true })
  actuals: Array<{
    date: string;
    actualValue: number;
  }>;

  @Column({ type: 'jsonb', nullable: true })
  accuracyMetrics: {
    mae?: number;
    mse?: number;
    rmse?: number;
    mape?: number;
    smape?: number;
    bias?: number;
    coverage?: number;
  };

  @Column({ type: 'jsonb', nullable: true })
  metadata: Record<string, any>;

  @Column({ type: 'uuid', nullable: true })
  generatedById: string;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @ManyToOne(() => DemandForecastModelEntity, m => m.forecasts)
  @JoinColumn({ name: 'model_id' })
  model: DemandForecastModelEntity;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'generated_by' })
  generatedBy: User;
}

@Entity('demand_plans')
@Index(['organizationId', 'status'])
@Index(['organizationId', 'planPeriodStart', 'planPeriodEnd'])
export class DemandPlanEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organizationId: string;

  @Column({ length: 100 })
  key: string;

  @Column({ length: 255 })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ type: 'enum', enum: PlanStatus, default: PlanStatus.DRAFT })
  status: PlanStatus;

  @Column({ type: 'date' })
  planPeriodStart: Date;

  @Column({ type: 'date' })
  planPeriodEnd: Date;

  @Column({ type: 'enum', enum: ForecastGranularity })
  granularity: ForecastGranularity;

  @Column({ type: 'uuid', nullable: true })
  baselineForecastId: string;

  @Column({ type: 'jsonb', nullable: true })
  adjustedForecast: Array<{
    entityType: string;
    entityId: string;
    date: string;
    baselineValue: number;
    adjustedValue: number;
    adjustmentReason: string;
    adjustedBy: string;
    adjustedAt: string;
  }>;

  @Column({ type: 'jsonb', nullable: true })
  scenarios: Record<string, {
    name: string;
    type: ScenarioType;
    assumptions: Record<string, any>;
    forecast: Array<{
      entityType: string;
      entityId: string;
      date: string;
      value: number;
    }>;
  }>;

  @Column({ type: 'jsonb', nullable: true })
  kpis: {
    totalDemand?: number;
    totalRevenue?: number;
    serviceLevel?: number;
    fillRate?: number;
    inventoryTurns?: number;
    stockoutRisk?: number;
  };

  @Column({ type: 'jsonb', nullable: true })
  constraints: {
    capacity?: Array<{ resourceId: string; maxCapacity: number; unit: string }>;
    budget?: number;
    supplierLimits?: Array<{ supplierId: string; maxQuantity: number }>;
    policyConstraints?: Record<string, any>;
  };

  @Column({ type: 'jsonb', nullable: true })
  collaboration: {
    owners: string[];
    reviewers: string[];
    approvers: string[];
    comments: Array<{
      userId: string;
      comment: string;
      createdAt: string;
      resolved: boolean;
    }>;
  };

  @Column({ type: 'uuid', nullable: true })
  createdById: string;

  @Column({ type: 'uuid', nullable: true })
  updatedById: string;

  @Column({ type: 'uuid', nullable: true })
  approvedById: string;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;

  @Column({ nullable: true })
  submittedAt: Date;

  @Column({ nullable: true })
  approvedAt: Date;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'created_by' })
  createdBy: User;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'updated_by' })
  updatedBy: User;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'approved_by' })
  approvedBy: User;

  @OneToMany(() => DemandPlanVersionEntity, v => v.plan)
  versions: DemandPlanVersionEntity[];
}

@Entity('demand_plan_versions')
@Index(['planId', 'version'])
export class DemandPlanVersionEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  planId: string;

  @Column({ default: 1 })
  version: number;

  @Column({ type: 'jsonb' })
  adjustedForecast: any;

  @Column({ type: 'jsonb', nullable: true })
  scenarios: any;

  @Column({ type: 'text', nullable: true })
  changelog: string;

  @Column({ type: 'uuid', nullable: true })
  createdById: string;

  @CreateDateColumn()
  createdAt: Date;

  @ManyToOne(() => DemandPlanEntity, p => p.versions)
  @JoinColumn({ name: 'plan_id' })
  plan: DemandPlanEntity;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'created_by' })
  createdBy: User;
}

@Entity('demand_sensing_signals')
@Index(['organizationId', 'signalType', 'date'])
@Index(['entityType', 'entityId', 'date'])
export class DemandSensingSignalEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organizationId: string;

  @Column({ length: 50 })
  signalType: string;

  @Column({ length: 50 })
  entityType: string;

  @Column({ type: 'uuid' })
  entityId: string;

  @Column({ type: 'date' })
  date: Date;

  @Column({ type: 'decimal', precision: 20, scale: 6 })
  value: number;

  @Column({ type: 'jsonb', nullable: true })
  metadata: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  source: {
    system: string;
    sourceId: string;
    reliability: number;
    latencyHours: number;
  };

  @CreateDateColumn()
  createdAt: Date;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;
}

@Entity('demand_forecast_accuracy')
@Index(['organizationId', 'modelId', 'date'])
export class DemandForecastAccuracyEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organizationId: string;

  @Column({ type: 'uuid' })
  modelId: string;

  @Column({ type: 'date' })
  date: Date;

  @Column({ length: 50 })
  entityType: string;

  @Column({ type: 'uuid' })
  entityId: string;

  @Column({ type: 'enum', enum: ForecastGranularity })
  granularity: ForecastGranularity;

  @Column({ type: 'int' })
  horizonDays: number;

  @Column({ type: 'decimal', precision: 20, scale: 6 })
  predictedValue: number;

  @Column({ type: 'decimal', precision: 20, scale: 6 })
  actualValue: number;

  @Column({ type: 'decimal', precision: 10, scale: 4 })
  absoluteError: number;

  @Column({ type: 'decimal', precision: 10, scale: 4 })
  percentageError: number;

  @Column({ type: 'decimal', precision: 10, scale: 4, nullable: true })
  lowerBound: number;

  @Column({ type: 'decimal', precision: 10, scale: 4, nullable: true })
  upperBound: number;

  @Column({ default: false })
  withinConfidenceInterval: boolean;

  @CreateDateColumn()
  createdAt: Date;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @ManyToOne(() => DemandForecastModelEntity)
  @JoinColumn({ name: 'model_id' })
  model: DemandForecastModelEntity;
}

@Entity('demand_planning_scenarios')
@Index(['organizationId', 'planId'])
export class DemandPlanningScenarioEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organizationId: string;

  @Column({ type: 'uuid', nullable: true })
  planId: string;

  @Column({ length: 100 })
  key: string;

  @Column({ length: 255 })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ type: 'enum', enum: ScenarioType })
  type: ScenarioType;

  @Column({ type: 'jsonb' })
  assumptions: Record<string, any>;

  @Column({ type: 'jsonb' })
  adjustments: Array<{
    entityType: string;
    entityId: string;
    dateRange: { start: string; end: string };
    adjustmentType: 'multiplier' | 'absolute' | 'percentage';
    value: number;
    reason: string;
  }>;

  @Column({ type: 'jsonb', nullable: true })
  results: {
    totalDemandImpact: number;
    revenueImpact: number;
    serviceLevelImpact: number;
    inventoryImpact: number;
    byEntity: Record<string, any>;
  };

  @Column({ type: 'uuid', nullable: true })
  createdById: string;

  @Column({ type: 'uuid', nullable: true })
  updatedById: string;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @ManyToOne(() => DemandPlanEntity)
  @JoinColumn({ name: 'plan_id' })
  plan: DemandPlanEntity;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'created_by' })
  createdBy: User;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'updated_by' })
  updatedBy: User;
}

@Entity('demand_external_factors')
@Index(['organizationId', 'factorType', 'startDate'])
export class DemandExternalFactorEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organizationId: string;

  @Column({ length: 50 })
  factorType: string;

  @Column({ length: 100 })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ type: 'date' })
  startDate: Date;

  @Column({ type: 'date', nullable: true })
  endDate: Date;

  @Column({ type: 'jsonb' })
  impact: {
    affectedEntities: Array<{ entityType: string; entityId: string }>;
    impactMultiplier: number;
    confidence: number;
  };

  @Column({ type: 'jsonb', nullable: true })
  metadata: Record<string, any>;

  @Column({ type: 'uuid', nullable: true })
  createdById: string;

  @CreateDateColumn()
  createdAt: Date;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'created_by' })
  createdBy: User;
}
