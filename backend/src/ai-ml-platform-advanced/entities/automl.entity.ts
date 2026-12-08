import { Entity, Column, PrimaryGeneratedColumn, CreateDateColumn, UpdateDateColumn, Index, OneToMany, ManyToOne, JoinColumn } from 'typeorm';
import { AutoMLTrial } from './automl-trial.entity';
// Sub-entities live in their own files and are re-exported here for the entity barrel.
export { AutoMLTrial } from './automl-trial.entity';

export enum AutoMLTaskType {
  CLASSIFICATION = 'classification',
  REGRESSION = 'regression',
  TIME_SERIES_FORECASTING = 'time_series_forecasting',
  NLP_CLASSIFICATION = 'nlp_classification',
  NLP_NER = 'nlp_ner',
  NLP_QA = 'nlp_qa',
  NLP_SUMMARIZATION = 'nlp_summarization',
  NLP_TRANSLATION = 'nlp_translation',
  IMAGE_CLASSIFICATION = 'image_classification',
  OBJECT_DETECTION = 'object_detection',
  IMAGE_SEGMENTATION = 'image_segmentation',
  RECOMMENDATION = 'recommendation',
  ANOMALY_DETECTION = 'anomaly_detection',
  CLUSTERING = 'clustering',
  RANKING = 'ranking',
}

export enum AutoMLStatus {
  PENDING = 'pending',
  INITIALIZING = 'initializing',
  RUNNING = 'running',
  PAUSED = 'paused',
  COMPLETED = 'completed',
  FAILED = 'failed',
  CANCELLED = 'cancelled',
}

export enum AutoMLOptimizationMetric {
  ACCURACY = 'accuracy',
  F1_SCORE = 'f1_score',
  PRECISION = 'precision',
  RECALL = 'recall',
  ROC_AUC = 'roc_auc',
  PR_AUC = 'pr_auc',
  LOG_LOSS = 'log_loss',
  MEAN_SQUARED_ERROR = 'mean_squared_error',
  ROOT_MEAN_SQUARED_ERROR = 'root_mean_squared_error',
  MEAN_ABSOLUTE_ERROR = 'mean_absolute_error',
  R_SQUARED = 'r_squared',
  MAPE = 'mape',
  SMAPE = 'smape',
  PERPLEXITY = 'perplexity',
  BLEU = 'bleu',
  ROUGE = 'rouge',
  IOU = 'iou',
  MAP = 'map',
  NDCG = 'ndcg',
  CUSTOM = 'custom',
}

@Entity('automl_experiments')
@Index(['name', 'organizationId'], { unique: true })
@Index(['taskType', 'status'])
@Index(['status', 'createdAt'])
@Index(['createdBy', 'createdAt'])
export class AutoMLExperiment {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ length: 255 })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ type: 'uuid' })
  organizationId: string;

  @Column({
    type: 'enum',
    enum: AutoMLTaskType,
  })
  taskType: AutoMLTaskType;

  @Column({
    type: 'enum',
    enum: AutoMLStatus,
    default: AutoMLStatus.PENDING,
  })
  status: AutoMLStatus;

  @Column({ type: 'jsonb' })
  dataset: {
    trainDataSource: {
      type: 'TABLE' | 'VIEW' | 'QUERY' | 'FILE' | 'STREAM';
      connectionId?: string;
      tableName?: string;
      query?: string;
      filePath?: string;
      format?: 'csv' | 'parquet' | 'json' | 'avro' | 'orc';
    };
    validationDataSource?: {
      type: 'TABLE' | 'VIEW' | 'QUERY' | 'FILE' | 'STREAM';
      connectionId?: string;
      tableName?: string;
      query?: string;
      filePath?: string;
      format?: 'csv' | 'parquet' | 'json' | 'avro' | 'orc';
    };
    testDataSource?: {
      type: 'TABLE' | 'VIEW' | 'QUERY' | 'FILE' | 'STREAM';
      connectionId?: string;
      tableName?: string;
      query?: string;
      filePath?: string;
      format?: 'csv' | 'parquet' | 'json' | 'avro' | 'orc';
    };
    targetColumn: string;
    featureColumns: string[];
    idColumn?: string;
    timestampColumn?: string;
    weightColumn?: string;
    categoricalColumns?: string[];
    numericalColumns?: string[];
    textColumns?: string[];
    imageColumns?: string[];
    datetimeColumns?: string[];
    preprocessing?: {
      missingValueStrategy?: 'drop' | 'mean' | 'median' | 'mode' | 'constant' | 'knn' | 'iterative';
      categoricalEncoding?: 'onehot' | 'label' | 'target' | 'binary' | 'hashing' | 'embedding';
      scaling?: 'standard' | 'minmax' | 'robust' | 'maxabs' | 'quantile' | 'power';
      featureSelection?: 'variance' | 'correlation' | 'mutual_info' | 'chi2' | 'f_classif' | 'f_regression' | 'model_based';
      dimensionalityReduction?: 'pca' | 'tsne' | 'umap' | 'lda' | 'autoencoder';
      textProcessing?: {
        tokenizer?: 'word' | 'char' | 'subword' | 'bert' | 'spacy';
        maxFeatures?: number;
        ngramRange?: [number, number];
        stopWords?: string | string[];
      };
      imageProcessing?: {
        resize?: [number, number];
        normalization?: [number[], number[]];
        augmentation?: string[];
      };
    };
  };

  @Column({ type: 'jsonb', nullable: true })
  searchSpace: {
    algorithms: string[];
    hyperparameterRanges: Record<string, {
      type: 'categorical' | 'int' | 'float' | 'log_uniform' | 'uniform';
      values?: any[];
      min?: number;
      max?: number;
      step?: number;
      base?: number;
    }>;
    fixedHyperparameters: Record<string, any>;
    excludedAlgorithms?: string[];
    customAlgorithms?: Array<{
      name: string;
      classPath: string;
      hyperparameters: Record<string, any>;
    }>;
  };

  @Column({ type: 'jsonb' })
  optimization: {
    metric: AutoMLOptimizationMetric;
    direction: 'maximize' | 'minimize';
    customMetricCode?: string;
    earlyStopping?: {
      enabled: boolean;
      patience: number;
      minDelta: number;
      metric: string;
    };
    timeBudgetSeconds: number;
    trialBudget: number;
    parallelTrials: number;
    resourceBudget?: {
      maxCpuCores?: number;
      maxMemoryGb?: number;
      maxGpuCount?: number;
      maxGpuMemoryGb?: number;
    };
  };

  @Column({ type: 'jsonb', nullable: true })
  constraints: {
    maxTrainingTimePerTrialSeconds?: number;
    maxModelSizeMb?: number;
    maxInferenceLatencyMs?: number;
    minAccuracy?: number;
    maxFalsePositiveRate?: number;
    fairnessConstraints?: Array<{
      attribute: string;
      metric: 'demographic_parity' | 'equal_opportunity' | 'equalized_odds' | 'disparate_impact';
      threshold: number;
    }>;
    privacyConstraints?: {
      differentialPrivacy?: { epsilon: number; delta: number };
      federatedLearning?: boolean;
    };
    explainabilityRequired?: boolean;
    explainabilityMethod?: 'SHAP' | 'LIME' | 'INTEGRATED_GRADIENTS' | 'PERMUTATION' | 'TREE_SHAP';
  };

  @Column({ type: 'jsonb', nullable: true })
  ensemble: {
    enabled: boolean;
    method: 'VOTING' | 'STACKING' | 'BLENDING' | 'BAGGING' | 'BOOSTING';
    maxModels: number;
    votingType?: 'hard' | 'soft';
    stackerAlgorithm?: string;
  };

  @Column({ type: 'jsonb', nullable: true })
  deployment: {
    targetEnvironment: 'CLOUD' | 'EDGE' | 'MOBILE' | 'ON_PREMISE' | 'SERVERLESS';
    runtime: 'TENSORFLOW_SERVING' | 'TORCHSERVE' | 'TRITON' | 'BENTOML' | 'MLFLOW' | 'CUSTOM';
    hardwareRequirements?: {
      cpuArchitecture?: string;
      gpuRequired?: boolean;
      gpuType?: string;
      minMemoryMb?: number;
      minStorageMb?: number;
    };
    optimization?: {
      quantization?: 'none' | 'dynamic' | 'static' | 'qat';
      pruning?: boolean;
      distillation?: boolean;
      tensorRT?: boolean;
      onnxRuntime?: boolean;
    };
    scaling?: {
      minReplicas: number;
      maxReplicas: number;
      targetCpuUtilization: number;
      targetLatencyMs: number;
    };
  };

  @Column({ type: 'jsonb', nullable: true })
  bestTrial: {
    trialId: string;
    algorithm: string;
    hyperparameters: Record<string, any>;
    metrics: Record<string, number>;
    modelPath: string;
    modelSizeMb: number;
    trainingTimeSeconds: number;
  };

  @Column({ type: 'jsonb', nullable: true })
  leaderboard: Array<{
    rank: number;
    trialId: string;
    algorithm: string;
    hyperparameters: Record<string, any>;
    metrics: Record<string, number>;
    trainingTimeSeconds: number;
    modelSizeMb: number;
    status: 'completed' | 'running' | 'failed' | 'pruned';
  }>;

  @Column({ type: 'int', default: 0 })
  totalTrials: number;

  @Column({ type: 'int', default: 0 })
  completedTrials: number;

  @Column({ type: 'int', default: 0 })
  failedTrials: number;

  @Column({ type: 'int', default: 0 })
  prunedTrials: number;

  @Column({ type: 'timestamp', nullable: true })
  startedAt: Date;

  @Column({ type: 'timestamp', nullable: true })
  completedAt: Date;

  @Column({ type: 'text', nullable: true })
  errorMessage: string;

  @Column({ type: 'jsonb', nullable: true })
  errorDetails: Record<string, any>;

  @Column({ type: 'uuid' })
  createdBy: string;

  @Column({ type: 'uuid', nullable: true })
  updatedBy: string;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;

  @OneToMany(() => AutoMLTrial, (trial) => trial.experiment)
  trials: AutoMLTrial[];
}

