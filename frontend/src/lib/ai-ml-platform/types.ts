// =============================================================================
// AI/ML Platform Types - Extended for Industry-Grade Enterprise Features
// =============================================================================

// ==================== ML Model Types ====================

export enum MLModelType {
  CLASSIFICATION = 'classification',
  REGRESSION = 'regression',
  CLUSTERING = 'clustering',
  ANOMALY_DETECTION = 'anomaly_detection',
  NLP = 'nlp',
  COMPUTER_VISION = 'computer_vision',
  TIME_SERIES = 'time_series',
  RECOMMENDATION = 'recommendation',
  REINFORCEMENT_LEARNING = 'reinforcement_learning',
  GENERATIVE = 'generative',
  CUSTOM = 'custom',
}

export enum MLModelStatus {
  DRAFT = 'draft',
  TRAINING = 'training',
  TRAINED = 'trained',
  DEPLOYED = 'deployed',
  ARCHIVED = 'archived',
  FAILED = 'failed',
}

export enum MLFramework {
  TENSORFLOW = 'tensorflow',
  PYTORCH = 'pytorch',
  SCIKIT_LEARN = 'scikit_learn',
  XGBOOST = 'xgboost',
  LIGHTGBM = 'lightgbm',
  CATBOOST = 'catboost',
  HUGGING_FACE = 'hugging_face',
  ONNX = 'onnx',
  CUSTOM = 'custom',
}

// ==================== ML Model ====================

export interface MLModel {
  id: string;
  organizationId: string;
  name: string;
  description?: string;
  modelType: MLModelType;
  framework: MLFramework;
  status: MLModelStatus;
  hyperparameters?: Record<string, any>;
  trainingConfig?: Record<string, any>;
  modelMetadata?: Record<string, any>;
  inputSchema?: Record<string, any>;
  outputSchema?: Record<string, any>;
  modelPath?: string;
  artifactPath?: string;
  modelSizeBytes?: number;
  trainingMetrics?: Record<string, any>;
  validationMetrics?: Record<string, any>;
  testMetrics?: Record<string, any>;
  createdById?: string;
  deployedById?: string;
  deployedAt?: Date;
  version: number;
  parentModelId?: string;
  isPublic: boolean;
  tags?: string[];
  labels?: Record<string, string>;
  createdAt: Date;
  updatedAt: Date;
  archivedAt?: Date;
}

// ==================== ML Model Version ====================

export enum MLModelVersionStatus {
  PENDING = 'pending',
  TRAINING = 'training',
  TRAINED = 'trained',
  FAILED = 'failed',
  DEPLOYED = 'deployed',
  ARCHIVED = 'archived',
}

export interface MLModelVersion {
  id: string;
  modelId: string;
  organizationId: string;
  version: number;
  status: MLModelVersionStatus;
  hyperparameters?: Record<string, any>;
  trainingConfig?: Record<string, any>;
  modelPath?: string;
  artifactPath?: string;
  trainedById?: string;
  trainedAt?: Date;
  approvedById?: string;
  approvedAt?: Date;
  approvalNotes?: string;
  deploymentConfig?: Record<string, any>;
  createdAt: Date;
  updatedAt: Date;
}

// ==================== ML Experiment ====================

export enum MLExperimentStatus {
  CREATED = 'created',
  RUNNING = 'running',
  COMPLETED = 'completed',
  FAILED = 'failed',
  CANCELLED = 'cancelled',
}

export enum MLExperimentType {
  HYPERPARAMETER_TUNING = 'hyperparameter_tuning',
  ARCHITECTURE_SEARCH = 'architecture_search',
  FEATURE_ENGINEERING = 'feature_engineering',
  DATA_AUGMENTATION = 'data_augmentation',
  ENSEMBLE = 'ensemble',
  A_B_TEST = 'a_b_test',
  CHAMPION_CHALLENGER = 'champion_challenger',
  CUSTOM = 'custom',
}

export interface MLExperiment {
  id: string;
  organizationId: string;
  name: string;
  description?: string;
  experimentType: MLExperimentType;
  status: MLExperimentStatus;
  modelId?: string;
  searchSpace?: Record<string, any>;
  fixedParameters?: Record<string, any>;
  optimizationMetric?: Record<string, any>;
  maxTrials?: number;
  maxConcurrentTrials?: number;
  algorithmConfig?: Record<string, any>;
  codeRepository?: string;
  codeCommitHash?: string;
  createdById?: string;
  startedAt?: Date;
  completedAt?: Date;
  durationSeconds?: number;
  bestTrial?: Record<string, any>;
  bestMetrics?: Record<string, any>;
  bestHyperparameters?: Record<string, any>;
  tags?: string[];
  metadata?: Record<string, any>;
  createdAt: Date;
  updatedAt: Date;
}

// ==================== ML Pipeline ====================

export enum MLPipelineStatus {
  DRAFT = 'draft',
  ACTIVE = 'active',
  RUNNING = 'running',
  COMPLETED = 'completed',
  FAILED = 'failed',
  PAUSED = 'paused',
  CANCELLED = 'cancelled',
}

export enum MLPipelineType {
  TRAINING = 'training',
  INFERENCE = 'inference',
  DATA_PROCESSING = 'data_processing',
  FEATURE_ENGINEERING = 'feature_engineering',
  MODEL_EVALUATION = 'model_evaluation',
  MODEL_DEPLOYMENT = 'model_deployment',
  DATA_VALIDATION = 'data_validation',
  DRIFT_DETECTION = 'drift_detection',
  A_B_TEST = 'a_b_test',
  CUSTOM = 'custom',
}

export interface MLPipeline {
  id: string;
  organizationId: string;
  name: string;
  description?: string;
  pipelineType: MLPipelineType;
  status: MLPipelineStatus;
  dagDefinition?: Record<string, any>;
  parameters?: Record<string, any>;
  defaultParameters?: Record<string, any>;
  parameterSchema?: Record<string, any>;
  resources?: Record<string, any>;
  schedulingConfig?: Record<string, any>;
  notificationConfig?: Record<string, any>;
  retryConfig?: Record<string, any>;
  modelId?: string;
  isTemplate: boolean;
  templateId?: string;
  createdById?: string;
  tags?: string[];
  metadata?: Record<string, any>;
  createdAt: Date;
  updatedAt: Date;
}

export interface MLPipelineRun {
  id: string;
  pipelineId: string;
  organizationId: string;
  runNumber: number;
  status: MLPipelineStatus;
  parameters?: Record<string, any>;
  triggeredById?: string;
  triggerType: string;
  queuedAt: Date;
  startedAt?: Date;
  completedAt?: Date;
  output?: Record<string, any>;
  error?: string;
  createdAt: Date;
}

// ==================== ML Feature Store ====================

export enum FeatureType {
  NUMERICAL = 'numerical',
  CATEGORICAL = 'categorical',
  TEXT = 'text',
  IMAGE = 'image',
  TIMESTAMP = 'timestamp',
  BOOLEAN = 'boolean',
  EMBEDDING = 'embedding',
  ARRAY = 'array',
  STRUCT = 'struct',
}

export enum FeatureStatus {
  DRAFT = 'draft',
  ACTIVE = 'active',
  ARCHIVED = 'archived',
}

export enum FeatureSourceType {
  RAW = 'raw',
  DERIVED = 'derived',
  AGGREGATED = 'aggregated',
  EMBEDDING = 'embedding',
  EXTERNAL = 'external',
  COMPUTED = 'computed',
}

export interface MLFeatureGroup {
  id: string;
  organizationId: string;
  name: string;
  description?: string;
  entityType: string;
  entityKeys?: string[];
  status: FeatureStatus;
  offlineStoreConfig?: Record<string, any>;
  onlineStoreConfig?: Record<string, any>;
  tags?: string[];
  metadata?: Record<string, any>;
  createdAt: Date;
  updatedAt: Date;
}

export interface MLFeature {
  id: string;
  organizationId: string;
  featureGroupId: string;
  name: string;
  description?: string;
  featureType: FeatureType;
  sourceType: FeatureSourceType;
  entityType: string;
  schema?: Record<string, any>;
  transformationLogic?: Record<string, any>;
  sqlDefinition?: string;
  pythonDefinition?: Record<string, any>;
  validationRules?: Record<string, any>;
  driftDetectionConfig?: Record<string, any>;
  status: FeatureStatus;
  approvedById?: string;
  approvedAt?: Date;
  tags?: string[];
  metadata?: Record<string, any>;
  createdAt: Date;
  updatedAt: Date;
}

export interface MLFeatureValue {
  id: string;
  featureGroupId: string;
  featureId: string;
  entityId: string;
  eventTimestamp: Date;
  value: any;
  isLatest: boolean;
  createdAt: Date;
}

export interface MLFeatureServingEndpoint {
  id: string;
  featureGroupId: string;
  endpointUrl: string;
  status: string;
  latencyMs: number;
  throughputPerSec: number;
  createdAt: Date;
  updatedAt: Date;
}

// ==================== List Filters ====================

export interface MLModelListFilters {
  status?: MLModelStatus;
  modelType?: MLModelType;
  framework?: MLFramework;
  search?: string;
  page?: number;
  limit?: number;
  sortBy?: string;
  sortOrder?: 'ASC' | 'DESC';
}

export interface MLExperimentListFilters {
  status?: MLExperimentStatus;
  experimentType?: MLExperimentType;
  search?: string;
  page?: number;
  limit?: number;
}

export interface MLPipelineListFilters {
  status?: MLPipelineStatus;
  pipelineType?: MLPipelineType;
  isTemplate?: boolean;
  search?: string;
  page?: number;
  limit?: number;
}

export interface MLFeatureListFilters {
  featureGroupId?: string;
  entityType?: string;
  status?: FeatureStatus;
  search?: string;
  page?: number;
  limit?: number;
}

// ==================== Pipeline Metrics ====================

export interface MLPipelineMetrics {
  totalRuns: number;
  successfulRuns: number;
  failedRuns: number;
  successRate: number;
  avgDurationMs: number;
  avgRunNumber: number;
}

// ==================== Pipeline Health ====================

export interface MLPipelineHealth {
  pipeline: MLPipeline;
  metrics: MLPipelineMetrics;
  recentRuns: MLPipelineRun[];
}

// ==================== Experiment Trial ====================

export enum MLExperimentTrialStatus {
  PENDING = 'pending',
  RUNNING = 'running',
  COMPLETED = 'completed',
  FAILED = 'failed',
  SKIPPED = 'skipped',
}

export interface MLExperimentTrial {
  id: string;
  experimentId: string;
  organizationId: string;
  number: number;
  status: MLExperimentTrialStatus;
  hyperparameters?: Record<string, any>;
  metrics?: Record<string, number>;
  artifactPath?: string;
  seed?: number;
  startedAt?: Date;
  completedAt?: Date;
  durationSeconds?: number;
  error?: string;
  createdAt: Date;
  updatedAt: Date;
}

// ==================== Experiment Metrics ====================

export enum ExperimentMetric {
  ACCURACY = 'accuracy',
  PRECISION = 'precision',
  RECALL = 'recall',
  F1_SCORE = 'f1_score',
  AUC_ROC = 'auc_roc',
  LOSS = 'loss',
  MAE = 'mae',
  MSE = 'mse',
  RMSE = 'rmse',
  MAPE = 'mape',
}

// ==================== Experiment Results ====================

export interface MLExperimentResults {
  experiment: MLExperiment;
  trials: MLExperimentTrial[];
  summary: {
    totalTrials: number;
    completedTrials: number;
    successRate: number;
    bestMetrics: Record<string, number> | null;
  };
}

// ==================== Experiment Comparison ====================

export interface MLExperimentComparison {
  trials: MLExperimentTrial[];
  comparison: Array<{
    trialId: string;
    metrics: Record<string, number>;
    hyperparameters: Record<string, any>;
  }>;
}

// ==================== Trial DTOs ====================

export interface CreateMLTrialDto {
  hyperparameters?: Record<string, any>;
  seed?: number;
}

export interface CompleteMLTrialDto {
  metrics: Record<string, number>;
  artifactPath?: string;
  status?: 'completed' | 'failed' | 'skipped';
  error?: string;
}

// ==================== Experiment Actions ====================

export type ExperimentAction = 'start' | 'complete' | 'fail' | 'pause' | 'resume';

// ==================== Extended Pipeline Types ====================

export interface TrainingJobSpec {
  modelId: string;
  datasetId: string;
  computeTarget?: 'cpu' | 'gpu' | 'tpu';
  instanceType?: string;
  resourceLimits?: {
    cpu?: number;
    memoryGb?: number;
    gpuCount?: number;
  };
}

export interface BatchPredictionSpec {
  modelId: string;
  inputDataPath: string;
  outputDataPath: string;
  batchSize?: number;
  featureHeaders?: string[];
}

// ==================== REQUEST DTOs ====================

export type CreateMLModelDto = Partial<Omit<MLModel, 'id' | 'created_at' | 'updated_at'>> & { name: string; model_type: MLModelType };
export type CreateMLModelVersionDto = Partial<Omit<MLModelVersion, 'id' | 'created_at' | 'updated_at'>> & { model_id: string; version: string };
export type CreateMLExperimentDto = Partial<Omit<MLExperiment, 'id' | 'created_at' | 'updated_at'>> & { name: string; experiment_type: MLExperimentType };
export type CreateMLPipelineDto = Partial<Omit<MLPipeline, 'id' | 'created_at' | 'updated_at'>> & { name: string; pipeline_type: MLPipelineType };
export type CreateMLFeatureGroupDto = Partial<Omit<MLFeatureGroup, 'id' | 'created_at' | 'updated_at'>> & { name: string };
export type CreateMLFeatureDto = Partial<Omit<MLFeature, 'id' | 'created_at' | 'updated_at'>> & { name: string; feature_type: FeatureType };
export type MLPipelineRunDto = Partial<MLPipelineRun> & { pipeline_id: string };
export interface GetFeatureValuesDto {
  feature_ids?: string[];
  entity_ids?: string[];
  limit?: number;
}
