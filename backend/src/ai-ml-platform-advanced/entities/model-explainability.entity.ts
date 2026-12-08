import {
  Entity,
  Column,
  PrimaryGeneratedColumn,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
} from 'typeorm';

export enum ExplainabilityMethod {
  SHAP = 'SHAP',
  LIME = 'LIME',
  INTEGRATED_GRADIENTS = 'INTEGRATED_GRADIENTS',
  PERMUTATION = 'PERMUTATION',
  TREE_SHAP = 'TREE_SHAP',
  DEEP_SHAP = 'DEEP_SHAP',
  KERNEL_SHAP = 'KERNEL_SHAP',
  ANCHOR = 'ANCHOR',
  COUNTERFACTUAL = 'COUNTERFACTUAL',
  PROTOTYPE = 'PROTOTYPE',
  FEATURE_EFFECT = 'FEATURE_EFFECT',
  PARTIAL_DEPENDENCE = 'PARTIAL_DEPENDENCE',
  INDIVIDUAL_CONDITIONAL_EXPECTATION = 'INDIVIDUAL_CONDITIONAL_EXPECTATION',
  ACCUMULATED_LOCAL_EFFECTS = 'ACCUMULATED_LOCAL_EFFECTS',
  MORRIS_SENSITIVITY = 'MORRIS_SENSITIVITY',
  SOBOL_SENSITIVITY = 'SOBOL_SENSITIVITY',
}

export enum ExplainabilityScope {
  GLOBAL = 'global',
  LOCAL = 'local',
  COHORT = 'cohort',
}

export enum ExplainabilityStatus {
  PENDING = 'pending',
  RUNNING = 'running',
  COMPLETED = 'completed',
  FAILED = 'failed',
  CANCELLED = 'cancelled',
}

@Entity('model_explainability_jobs')
@Index(['modelId', 'status'])
@Index(['method', 'status'])
@Index(['scope', 'status'])
@Index(['createdBy', 'createdAt'])
export class ModelExplainabilityJob {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  modelId: string;

  @Column({ type: 'uuid', nullable: true })
  modelVersionId: string;

  @Column({ length: 255 })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({
    type: 'enum',
    enum: ExplainabilityMethod,
  })
  method: ExplainabilityMethod;

  @Column({
    type: 'enum',
    enum: ExplainabilityScope,
    default: ExplainabilityScope.GLOBAL,
  })
  scope: ExplainabilityScope;

  @Column({
    type: 'enum',
    enum: ExplainabilityStatus,
    default: ExplainabilityStatus.PENDING,
  })
  status: ExplainabilityStatus;

  @Column({ type: 'jsonb', nullable: true })
  config: {
    // SHAP config
    shap?: {
      algorithm: 'tree' | 'kernel' | 'deep' | 'linear' | 'permutation' | 'auto';
      nSamples?: number;
      maxInteractions?: number;
      linkFunction?: 'identity' | 'logit';
      approximate?: boolean;
    };

    // LIME config
    lime?: {
      nSamples: number;
      kernelWidth?: number;
      kernel?: string;
      distanceMetric?: string;
      featureSelection?: 'auto' | 'forward_selection' | 'highest_weights' | 'lasso_path' | 'none';
      discretizeContinuous?: boolean;
    };

    // Integrated Gradients config
    integratedGradients?: {
      nSteps: number;
      method: 'gausslegendre' | 'riemann_right' | 'riemann_left' | 'riemann_midpoint' | 'trapezoidal';
      internalBatchSize?: number;
    };

    // Permutation config
    permutation?: {
      nRepeats: number;
      nJobs?: number;
      randomState?: number;
      scoring?: string;
    };

    // Partial Dependence config
    partialDependence?: {
      features: string[];
      percentiles?: [number, number];
      gridResolution?: number;
      method?: 'auto' | 'brute' | 'recursion';
    };

    // ICE config
    ice?: {
      features: string[];
      nSamples?: number;
      percentiles?: [number, number];
      centered?: boolean;
    };

    // Counterfactual config
    counterfactual?: {
      nCounterfactuals: number;
      desiredClass?: number | string;
      featuresToVary?: string[];
      proximityWeight?: number;
      diversityWeight?: number;
      maxIterations?: number;
    };

    // General config
    backgroundDataset?: {
      source: 'TRAINING' | 'VALIDATION' | 'TEST' | 'CUSTOM';
      sampleSize?: number;
      samplingStrategy?: 'random' | 'stratified' | 'kmeans';
    };
    targetClass?: number | string;
    featuresToExplain?: string[];
    interactionFeatures?: string[][];
  };

  @Column({ type: 'jsonb', nullable: true })
  inputData: {
    source: 'DATASET' | 'QUERY' | 'FILE' | 'STREAM';
    connectionId?: string;
    query?: string;
    sampleSize?: number;
    filters?: Record<string, any>;
  };

  @Column({ type: 'jsonb', nullable: true })
  results: {
    global?: {
      featureImportance: Record<string, number>;
      featureImportanceStd?: Record<string, number>;
      interactionEffects?: Record<string, number>;
      summaryPlot?: string; // base64 encoded image
      dependencePlots?: Record<string, string>;
      forcePlot?: string;
      decisionPlot?: string;
    };
    local?: Array<{
      instanceId: string;
      prediction: any;
      expectedValue: number;
      shapValues: Record<string, number>;
      featureValues: Record<string, any>;
      forcePlot?: string;
      waterfallPlot?: string;
      decisionPlot?: string;
    }>;
    cohort?: Array<{
      cohortId: string;
      cohortDefinition: Record<string, any>;
      featureImportance: Record<string, number>;
      averageShapValues: Record<string, number>;
      size: number;
    }>;
    metadata: {
      computationTimeSeconds: number;
      memoryUsedMb: number;
      methodSpecificMetrics?: Record<string, any>;
    };
  };

  @Column({ type: 'jsonb', nullable: true })
  visualizations: {
    summaryPlot?: string;
    dependencePlots?: Record<string, string>;
    forcePlots?: string[];
    waterfallPlots?: string[];
    decisionPlots?: string[];
    barPlot?: string;
    beeswarmPlot?: string;
    heatmapPlot?: string;
    interactionPlot?: string;
  };

  @Column({ type: 'jsonb', nullable: true })
  exportFormats: {
    json?: boolean;
    csv?: boolean;
    parquet?: boolean;
    html?: boolean;
    notebook?: boolean;
  };

  @Column({ type: 'text', nullable: true })
  errorMessage: string;

  @Column({ type: 'jsonb', nullable: true })
  errorDetails: Record<string, any>;

  @Column({ type: 'timestamp', nullable: true })
  startedAt: Date;

  @Column({ type: 'timestamp', nullable: true })
  completedAt: Date;

  @Column({ type: 'uuid' })
  createdBy: string;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}

@Entity('model_explainability_cache')
@Index(['modelId', 'method', 'scope'])
@Index(['dataHash', 'configHash'])
export class ModelExplainabilityCache {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  modelId: string;

  @Column({ type: 'uuid', nullable: true })
  modelVersionId: string;

  @Column({
    type: 'enum',
    enum: ExplainabilityMethod,
  })
  method: ExplainabilityMethod;

  @Column({
    type: 'enum',
    enum: ExplainabilityScope,
  })
  scope: ExplainabilityScope;

  @Column({ length: 64 })
  dataHash: string;

  @Column({ length: 64 })
  configHash: string;

  @Column({ type: 'jsonb' })
  results: any;

  @Column({ type: 'jsonb', nullable: true })
  visualizations: any;

  @Column({ type: 'int', default: 0 })
  hitCount: number;

  @Column({ type: 'timestamp', nullable: true })
  lastAccessedAt: Date;

  @Column({ type: 'timestamp', nullable: true })
  expiresAt: Date;

  @CreateDateColumn()
  createdAt: Date;
}