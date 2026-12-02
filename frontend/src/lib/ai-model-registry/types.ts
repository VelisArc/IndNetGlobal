export enum ModelType {
  CLASSIFICATION = 'classification',
  REGRESSION = 'regression',
  CLUSTERING = 'clustering',
  ANOMALY_DETECTION = 'anomaly_detection',
  RECOMMENDATION = 'recommendation',
  NLP = 'nlp',
  COMPUTER_VISION = 'computer_vision',
  TIME_SERIES = 'time_series',
  REINFORCEMENT_LEARNING = 'reinforcement_learning',
  GENERATIVE = 'generative',
  MULTIMODAL = 'multimodal',
  CUSTOM = 'custom',
}

export enum ModelFramework {
  TENSORFLOW = 'tensorflow',
  PYTORCH = 'pytorch',
  SCIKIT_LEARN = 'scikit_learn',
  XGBOOST = 'xgboost',
  LIGHTGBM = 'lightgbm',
  CATBOOST = 'catboost',
  ONNX = 'onnx',
  HUGGINGFACE = 'huggingface',
  LANGCHAIN = 'langchain',
  CUSTOM = 'custom',
}

export enum ModelStatus {
  DRAFT = 'draft',
  TRAINING = 'training',
  VALIDATING = 'validating',
  STAGING = 'staging',
  PRODUCTION = 'production',
  ARCHIVED = 'archived',
  DEPRECATED = 'deprecated',
  FAILED = 'failed',
}

export enum ModelVisibility {
  PRIVATE = 'private',
  ORGANIZATION = 'organization',
  PUBLIC = 'public',
}

export enum ModelVersionStatus {
  PENDING = 'pending',
  TRAINING = 'training',
  TRAINED = 'trained',
  VALIDATING = 'validating',
  VALIDATED = 'validated',
  FAILED = 'failed',
  ARCHIVED = 'archived',
}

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

export enum MetricType {
  PERFORMANCE = 'performance',
  LATENCY = 'latency',
  THROUGHPUT = 'throughput',
  ERROR_RATE = 'error_rate',
  ACCURACY = 'accuracy',
  PRECISION = 'precision',
  RECALL = 'recall',
  F1_SCORE = 'f1_score',
  AUC_ROC = 'auc_roc',
  AUC_PR = 'auc_pr',
  CUSTOM = 'custom',
  BUSINESS = 'business',
  DRIFT = 'drift',
  DATA_QUALITY = 'data_quality',
  RESOURCE = 'resource',
  COST = 'cost',
}

export enum MetricAggregation {
  RAW = 'raw',
  MINUTE = 'minute',
  HOUR = 'hour',
  DAY = 'day',
  WEEK = 'week',
  MONTH = 'month',
}

export enum ArtifactType {
  MODEL_WEIGHTS = 'model_weights',
  MODEL_CONFIG = 'model_config',
  TOKENIZER = 'tokenizer',
  PREPROCESSOR = 'preprocessor',
  POSTPROCESSOR = 'postprocessor',
  FEATURE_STORE = 'feature_store',
  DATASET = 'dataset',
  EVALUATION_REPORT = 'evaluation_report',
  EXPLANATION = 'explanation',
  DOCUMENTATION = 'documentation',
  DOCKERFILE = 'dockerfile',
  REQUIREMENTS = 'requirements',
  CUSTOM = 'custom',
}

export enum ArtifactStorage {
  LOCAL = 'local',
  S3 = 's3',
  GCS = 'gcs',
  AZURE_BLOB = 'azure_blob',
  MLFLOW = 'mlflow',
  WANDB = 'wandb',
  NEPTUNE = 'neptune',
  CUSTOM = 'custom',
}

export enum ExperimentStatus {
  CREATED = 'created',
  RUNNING = 'running',
  COMPLETED = 'completed',
  FAILED = 'failed',
  STOPPED = 'stopped',
  ARCHIVED = 'archived',
}

export enum ExperimentType {
  HYPERPARAMETER_TUNING = 'hyperparameter_tuning',
  ARCHITECTURE_SEARCH = 'architecture_search',
  DATA_AUGMENTATION = 'data_augmentation',
  FEATURE_ENGINEERING = 'feature_engineering',
  ENSEMBLE = 'ensemble',
  DISTILLATION = 'distillation',
  QUANTIZATION = 'quantization',
  PRUNING = 'pruning',
  TRANSFER_LEARNING = 'transfer_learning',
  FEW_SHOT = 'few_shot',
  PROMPT_ENGINEERING = 'prompt_engineering',
  RAG_CONFIGURATION = 'rag_configuration',
  AGENT_WORKFLOW = 'agent_workflow',
  CUSTOM = 'custom',
}

export enum LineageType {
  DATA = 'data',
  CODE = 'code',
  MODEL = 'model',
  ENVIRONMENT = 'environment',
  PARAMETER = 'parameter',
  METRIC = 'metric',
  ARTIFACT = 'artifact',
}

export enum LineageRelation {
  DERIVED_FROM = 'derived_from',
  TRAINED_ON = 'trained_on',
  VALIDATED_ON = 'validated_on',
  DEPLOYED_WITH = 'deployed_with',
  MONITORED_WITH = 'monitored_with',
  EXPERIMENTED_ON = 'experimented_on',
  COMPARED_WITH = 'compared_with',
  PROMOTED_FROM = 'promoted_from',
  ROLLED_BACK_TO = 'rolled_back_to',
  FORKED_FROM = 'forked_from',
  MERGED_WITH = 'merged_with',
  DEPENDS_ON = 'depends_on',
}

export interface Model {
  id: string;
  organization_id: string;
  name: string;
  description: string | null;
  type: ModelType;
  framework: ModelFramework;
  framework_version: string | null;
  status: ModelStatus;
  visibility: ModelVisibility;
  tags: string[];
  metadata: ModelMetadata | null;
  documentation: ModelDocumentation | null;
  governance: ModelGovernance | null;
  created_by: string;
  updated_by: string | null;
  created_at: string;
  updated_at: string;
  deleted_at: string | null;
  version_count: number;
  latest_version_id: string | null;
  latest_version_tag: string | null;
  is_favorite: boolean;
  download_count: number;
  deployment_count: number;
}

export interface ModelMetadata {
  input_schema?: any;
  output_schema?: any;
  feature_requirements?: any[];
  hyperparameters?: Record<string, any>;
  training_config?: any;
  evaluation_metrics?: Record<string, number>;
  resource_requirements?: {
    cpu?: string;
    memory?: string;
    gpu?: string;
    storage?: string;
  };
  explainability?: {
    supported: boolean;
    methods?: string[];
  };
  fairness?: {
    assessed: boolean;
    metrics?: Record<string, number>;
  };
  bias_mitigation?: {
    applied: boolean;
    techniques?: string[];
  };
}

export interface ModelDocumentation {
  readme?: string;
  api_docs?: string;
  examples?: any[];
  changelog?: any[];
}

export interface ModelGovernance {
  approval_required: boolean;
  approved_by?: string;
  approved_at?: string;
  compliance_checks?: Record<string, boolean>;
  risk_level?: 'low' | 'medium' | 'high' | 'critical';
  data_classification?: 'public' | 'internal' | 'confidential' | 'restricted';
}

export interface ModelVersion {
  id: string;
  model_id: string;
  version: string;
  version_number: number;
  status: ModelVersionStatus;
  hyperparameters: Record<string, any> | null;
  training_config: ModelVersionTrainingConfig | null;
  training_metrics: ModelVersionTrainingMetrics | null;
  evaluation_results: ModelVersionEvaluationResults | null;
  data_lineage: ModelVersionDataLineage | null;
  model_artifacts: ModelVersionArtifacts | null;
  environment: ModelVersionEnvironment | null;
  training_logs: string | null;
  validation_notes: string | null;
  parent_version_id: string | null;
  is_baseline: boolean;
  is_champion: boolean;
  is_challenger: boolean;
  created_by: string;
  validated_by: string | null;
  validated_at: string | null;
  organization_id: string;
  created_at: string;
  updated_at: string;
  completed_at: string | null;
  tags: string[];
  custom_metadata: Record<string, any>;
}

export interface ModelVersionTrainingConfig {
  dataset_id?: string;
  dataset_version?: string;
  train_split?: number;
  val_split?: number;
  test_split?: number;
  epochs?: number;
  batch_size?: number;
  learning_rate?: number;
  optimizer?: string;
  loss_function?: string;
  early_stopping?: boolean;
  early_stopping_patience?: number;
  distributed_training?: boolean;
  num_workers?: number;
  mixed_precision?: boolean;
  gradient_accumulation_steps?: number;
}

export interface ModelVersionTrainingMetrics {
  train_loss?: number;
  val_loss?: number;
  test_loss?: number;
  train_accuracy?: number;
  val_accuracy?: number;
  test_accuracy?: number;
  custom_metrics?: Record<string, number>;
  epoch_metrics?: any[];
  training_time_seconds?: number;
  peak_memory_mb?: number;
  gpu_utilization?: number;
}

export interface ModelVersionEvaluationResults {
  metrics: Record<string, number>;
  confusion_matrix?: number[][];
  roc_auc?: number;
  precision_recall_curve?: any;
  feature_importance?: Record<string, number>;
  prediction_distribution?: any;
  error_analysis?: any;
  fairness_metrics?: Record<string, number>;
  bias_metrics?: Record<string, number>;
  robustness_metrics?: Record<string, number>;
}

export interface ModelVersionDataLineage {
  dataset_ids: string[];
  dataset_versions: Record<string, string>;
  preprocessing_steps: any[];
  feature_engineering: any[];
  data_quality_checks: Record<string, boolean>;
}

export interface ModelVersionArtifacts {
  model_file_path?: string;
  model_file_size?: number;
  model_format?: string;
  checksum?: string;
  additional_files?: string[];
}

export interface ModelVersionEnvironment {
  python_version?: string;
  dependencies?: Record<string, string>;
  conda_env?: string;
  docker_image?: string;
  runtime_config?: Record<string, any>;
}

export interface ModelArtifact {
  id: string;
  version_id: string;
  type: ArtifactType;
  name: string;
  description: string | null;
  storage_type: ArtifactStorage;
  storage_path: string;
  file_size_bytes: number | null;
  checksum_sha256: string | null;
  mime_type: string | null;
  metadata: any;
  organization_id: string;
  uploaded_by: string;
  created_at: string;
  is_active: boolean;
  expires_at: string | null;
  download_count: number;
  last_accessed_at: string | null;
}

export interface ModelDeployment {
  id: string;
  model_id: string;
  version_id: string;
  name: string;
  description: string | null;
  status: DeploymentStatus;
  target: DeploymentTarget;
  strategy: DeploymentStrategy;
  configuration: DeploymentConfiguration | null;
  environment_variables: Record<string, string> | null;
  secrets: string[] | null;
  endpoint_url: string | null;
  internal_endpoint: string | null;
  grpc_endpoint: string | null;
  networking: DeploymentNetworking | null;
  monitoring: DeploymentMonitoring | null;
  security: DeploymentSecurity | null;
  organization_id: string;
  created_by: string;
  updated_by: string | null;
  created_at: string;
  updated_at: string;
  deployed_at: string | null;
  stopped_at: string | null;
  deployment_logs: string | null;
  error_message: string | null;
  rollback_info: DeploymentRollbackInfo | null;
  tags: string[];
  custom_metadata: Record<string, any>;
  is_default: boolean;
  deployment_id_external: string | null;
}

export interface DeploymentConfiguration {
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
  canary_config?: {
    traffic_percentage: number;
    duration_minutes: number;
    success_criteria: Record<string, any>;
  };
}

export interface DeploymentNetworking {
  ingress_enabled?: boolean;
  ingress_host?: string;
  ingress_tls?: boolean;
  service_type?: string;
  load_balancer_ip?: string;
  vpc_config?: any;
  private_endpoint?: boolean;
}

export interface DeploymentMonitoring {
  prometheus_enabled?: boolean;
  grafana_dashboard_uid?: string;
  alerting_rules?: any[];
  log_aggregation?: any;
  tracing_enabled?: boolean;
  custom_metrics?: string[];
}

export interface DeploymentSecurity {
  authentication?: 'none' | 'api_key' | 'oauth2' | 'mtls' | 'jwt';
  authorization_enabled?: boolean;
  rate_limiting?: {
    requests_per_minute?: number;
    burst?: number;
  };
  ip_whitelist?: string[];
  cors_origins?: string[];
  tls_config?: any;
}

export interface DeploymentRollbackInfo {
  previous_deployment_id?: string;
  reason?: string;
  rolled_back_at?: string;
  rolled_back_by?: string;
}

export interface ModelMetric {
  id: string;
  model_id: string;
  version_id: string | null;
  deployment_id: string | null;
  metric_type: MetricType;
  metric_name: string;
  value: number;
  unit: string | null;
  aggregation: MetricAggregation;
  dimensions: Record<string, string> | null;
  labels: Record<string, string> | null;
  timestamp: string;
  organization_id: string;
  recorded_at: string;
  metadata: ModelMetricMetadata | null;
}

export interface ModelMetricMetadata {
  sample_count?: number;
  min_value?: number;
  max_value?: number;
  std_deviation?: number;
  percentile_50?: number;
  percentile_90?: number;
  percentile_95?: number;
  percentile_99?: number;
  threshold_breached?: boolean;
  threshold_value?: number;
  alert_triggered?: boolean;
  alert_severity?: 'info' | 'warning' | 'critical';
}

export interface ModelExperiment {
  id: string;
  model_id: string;
  name: string;
  description: string | null;
  type: ExperimentType;
  status: ExperimentStatus;
  configuration: ExperimentConfiguration | null;
  base_version: ExperimentBaseVersion | null;
  best_trial: ExperimentBestTrial | null;
  trials_summary: ExperimentTrialsSummary | null;
  results: ExperimentResults | null;
  winning_version_id: string | null;
  organization_id: string;
  created_by: string;
  created_at: string;
  updated_at: string;
  started_at: string | null;
  completed_at: string | null;
  error_message: string | null;
  tags: string[];
  custom_metadata: Record<string, any>;
}

export interface ExperimentConfiguration {
  search_space?: Record<string, any>;
  algorithm?: string;
  algorithm_config?: Record<string, any>;
  max_trials?: number;
  max_parallel_trials?: number;
  max_duration_hours?: number;
  early_stopping?: {
    enabled: boolean;
    metric?: string;
    patience?: number;
    min_delta?: number;
  };
  resource_budget?: {
    cpu_hours?: number;
    gpu_hours?: number;
    memory_gb_hours?: number;
  };
}

export interface ExperimentBaseVersion {
  version_id: string;
  version_tag: string;
  metrics: Record<string, number>;
}

export interface ExperimentBestTrial {
  trial_id: string;
  parameters: Record<string, any>;
  metrics: Record<string, number>;
  artifacts: string[];
}

export interface ExperimentTrialsSummary {
  total: number;
  completed: number;
  failed: number;
  running: number;
  best_metrics: Record<string, number>;
  worst_metrics: Record<string, number>;
}

export interface ExperimentResults {
  leaderboard: any[];
  parameter_importance: Record<string, number>;
  correlation_matrix: Record<string, Record<string, number>>;
  convergence_plot: any;
  pareto_frontier: any[];
}

export interface ModelLineage {
  id: string;
  organization_id: string;
  source_type: LineageType;
  source_id: string;
  source_model_id: string | null;
  source_version_id: string | null;
  target_type: LineageType;
  target_id: string;
  target_model_id: string | null;
  target_version_id: string | null;
  relation_type: LineageRelation;
  metadata: any;
  diff: any;
  created_by: string;
  created_at: string;
  is_active: boolean;
  deactivated_at: string | null;
  deactivated_by: string | null;
  custom_metadata: Record<string, any>;
}

export interface ModelListFilters {
  status?: ModelStatus | 'all';
  type?: ModelType;
  framework?: ModelFramework;
  visibility?: ModelVisibility;
  created_by?: string;
  tags?: string[];
  search?: string;
  page?: number;
  limit?: number;
  sortBy?: 'created_at' | 'updated_at' | 'name' | 'version_count' | 'deployment_count';
  sortOrder?: 'ASC' | 'DESC';
}

export interface ModelSummary {
  total: number;
  by_status: Record<ModelStatus, number>;
  by_type: Record<ModelType, number>;
  by_framework: Record<ModelFramework, number>;
  total_deployments: number;
  total_experiments: number;
  models_in_production: number;
  models_with_drift: number;
}

export interface CreateModelDto {
  name: string;
  description?: string;
  type: ModelType;
  framework: ModelFramework;
  framework_version?: string;
  visibility?: ModelVisibility;
  tags?: string[];
  metadata?: ModelMetadata;
  documentation?: ModelDocumentation;
  governance?: ModelGovernance;
}

export interface UpdateModelDto {
  name?: string;
  description?: string;
  visibility?: ModelVisibility;
  tags?: string[];
  metadata?: ModelMetadata;
  documentation?: ModelDocumentation;
  governance?: ModelGovernance;
  is_favorite?: boolean;
}

export interface CreateVersionDto {
  model_id: string;
  version: string;
  hyperparameters?: Record<string, any>;
  training_config?: ModelVersionTrainingConfig;
  environment?: ModelVersionEnvironment;
  parent_version_id?: string;
  is_baseline?: boolean;
  tags?: string[];
  custom_metadata?: Record<string, any>;
}

export interface CreateDeploymentDto {
  model_id: string;
  version_id: string;
  name: string;
  description?: string;
  target: DeploymentTarget;
  strategy?: DeploymentStrategy;
  configuration?: DeploymentConfiguration;
  environment_variables?: Record<string, string>;
  secrets?: string[];
  networking?: DeploymentNetworking;
  monitoring?: DeploymentMonitoring;
  security?: DeploymentSecurity;
  tags?: string[];
}

export interface RecordMetricsDto {
  model_id: string;
  version_id?: string;
  deployment_id?: string;
  metrics: Array<{
    metric_type: MetricType;
    metric_name: string;
    value: number;
    unit?: string;
    aggregation?: MetricAggregation;
    dimensions?: Record<string, string>;
    labels?: Record<string, string>;
    timestamp?: string;
    metadata?: ModelMetricMetadata;
  }>;
}