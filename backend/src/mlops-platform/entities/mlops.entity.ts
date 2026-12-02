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

export enum MLModelType {
  CLASSIFICATION = 'classification',
  REGRESSION = 'regression',
  CLUSTERING = 'clustering',
  ANOMALY_DETECTION = 'anomaly_detection',
  FORECASTING = 'forecasting',
  RECOMMENDATION = 'recommendation',
  NLP = 'nlp',
  COMPUTER_VISION = 'computer_vision',
  TIME_SERIES = 'time_series',
  REINFORCEMENT_LEARNING = 'reinforcement_learning',
  GENERATIVE = 'generative',
  CUSTOM = 'custom',
}

export enum MLFramework {
  SCIKIT_LEARN = 'scikit_learn',
  TENSORFLOW = 'tensorflow',
  PYTORCH = 'pytorch',
  XGBOOST = 'xgboost',
  LIGHTGBM = 'lightgbm',
  CATBOOST = 'catboost',
  PROPHET = 'prophet',
  HUGGING_FACE = 'hugging_face',
  KERAS = 'keras',
  FASTAI = 'fastai',
  MLFLOW = 'mlflow',
  ONNX = 'onnx',
  CUSTOM = 'custom',
}

export enum ModelStatus {
  DRAFT = 'draft',
  TRAINING = 'training',
  VALIDATING = 'validating',
  STAGING = 'staging',
  PRODUCTION = 'production',
  ARCHIVED = 'archived',
  FAILED = 'failed',
  DEPRECATED = 'deprecated',
}

export enum ExperimentStatus {
  RUNNING = 'running',
  COMPLETED = 'completed',
  FAILED = 'failed',
  STOPPED = 'stopped',
}

export enum RunStatus {
  STARTING = 'starting',
  RUNNING = 'running',
  COMPLETED = 'completed',
  FAILED = 'failed',
  KILLED = 'killed',
}

export enum DeploymentTarget {
  REST_API = 'rest_api',
  GRPC = 'grpc',
  BATCH = 'batch',
  EDGE = 'edge',
  STREAMING = 'streaming',
  SERVERLESS = 'serverless',
  CONTAINER = 'container',
}

export enum ArtifactType {
  MODEL = 'model',
  DATASET = 'dataset',
  METRICS = 'metrics',
  PARAMETERS = 'parameters',
  PLOT = 'plot',
  LOG = 'log',
  CODE = 'code',
  CONFIG = 'config',
  FEATURE_STORE = 'feature_store',
  PIPELINE = 'pipeline',
}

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

export enum PipelineStatus {
  DRAFT = 'draft',
  ACTIVE = 'active',
  PAUSED = 'paused',
  RUNNING = 'running',
  COMPLETED = 'completed',
  FAILED = 'failed',
  ARCHIVED = 'archived',
}

export enum TriggerType {
  MANUAL = 'manual',
  SCHEDULED = 'scheduled',
  EVENT = 'event',
  WEBHOOK = 'webhook',
  DATA_CHANGE = 'data_change',
  MODEL_DRIFT = 'model_drift',
}

@Entity('ml_models')
@Index(['organization_id', 'name', 'version'], { unique: true })
@Index(['organization_id', 'status'])
export class MLModel {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organization_id: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ length: 200 })
  name: string;

  @Column({ length: 50 })
  version: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({
    type: 'simple-enum',
    enum: MLModelType,
  })
  model_type: MLModelType;

  @Column({
    type: 'simple-enum',
    enum: MLFramework,
  })
  framework: MLFramework;

  @Column({ length: 50, nullable: true })
  framework_version: string;

  @Column({ type: 'simple-json', nullable: true })
  architecture: {
    layers?: Array<{
      type: string;
      config: Record<string, any>;
    }>;
    input_shape?: number[];
    output_shape?: number[];
    total_params?: number;
    trainable_params?: number;
  };

  @Column({ type: 'simple-json' })
  hyperparameters: Record<string, any>;

  @Column({ type: 'simple-json', nullable: true })
  training_config: {
    dataset_id?: string;
    train_split?: number;
    val_split?: number;
    test_split?: number;
    epochs?: number;
    batch_size?: number;
    optimizer?: string;
    learning_rate?: number;
    loss_function?: string;
    metrics?: string[];
    callbacks?: string[];
    hardware?: {
      accelerator?: 'cpu' | 'gpu' | 'tpu';
      gpu_type?: string;
      num_gpus?: number;
      memory_gb?: number;
    };
    distributed_training?: {
      enabled: boolean;
      strategy?: string;
      num_workers?: number;
    };
  };

  @Column({
    type: 'simple-enum',
    enum: ModelStatus,
    default: ModelStatus.DRAFT,
  })
  status: ModelStatus;

  @Column({ type: 'simple-json', nullable: true })
  metrics: {
    training?: Record<string, number>;
    validation?: Record<string, number>;
    test?: Record<string, number>;
    custom?: Record<string, number>;
  };

  @Column({ type: 'simple-json', nullable: true })
  evaluation_results: {
    confusion_matrix?: number[][];
    roc_auc?: number;
    precision_recall_curve?: any;
    feature_importance?: Record<string, number>;
    shap_values?: any;
    prediction_distribution?: any;
    error_analysis?: any;
  };

  @Column({ type: 'simple-json', nullable: true })
  model_artifact: {
    storage_path: string;
    format: 'pickle' | 'joblib' | 'onnx' | 'saved_model' | 'pt' | 'h5' | 'pmml' | 'custom';
    size_bytes: number;
    checksum: string;
    metadata?: Record<string, any>;
  };

  @Column({ type: 'simple-json', nullable: true })
  preprocessing_pipeline: {
    steps: Array<{
      name: string;
      type: string;
      config: Record<string, any>;
      order: number;
    }>;
    feature_engineering?: Record<string, any>;
  };

  @Column({ type: 'simple-json', nullable: true })
  postprocessing_pipeline: {
    steps: Array<{
      name: string;
      type: string;
      config: Record<string, any>;
      order: number;
    }>;
  };

  @Column({ type: 'simple-json', nullable: true })
  data_schema: {
    input_features: Array<{
      name: string;
      type: FeatureType;
      shape?: number[];
      description?: string;
      required: boolean;
      default_value?: any;
      constraints?: Record<string, any>;
    }>;
    output_schema: Array<{
      name: string;
      type: FeatureType;
      shape?: number[];
      description?: string;
    }>;
  };

  @Column({ type: 'simple-json', nullable: true })
  drift_config: {
    enabled: boolean;
    detection_method: 'psi' | 'ks' | 'chi_square' | 'js_divergence' | 'wasserstein' | 'custom';
    threshold: number;
    reference_dataset_id?: string;
    check_frequency_hours?: number;
    features_to_monitor?: string[];
    alert_channels?: string[];
  };

  @Column({ type: 'simple-json', nullable: true })
  ab_test_config: {
    enabled: boolean;
    traffic_split: number;
    control_model_id?: string;
    metrics_to_compare: string[];
    minimum_sample_size?: number;
    confidence_level?: number;
  };

  @Column({ type: 'simple-json', nullable: true })
  deployment_config: {
    target: DeploymentTarget;
    replicas?: number;
    autoscaling?: {
      enabled: boolean;
      min_replicas: number;
      max_replicas: number;
      target_cpu_utilization?: number;
      target_memory_utilization?: number;
      target_latency_ms?: number;
    };
    resources?: {
      cpu: string;
      memory: string;
      gpu?: string;
    };
    endpoint_config?: {
      path: string;
      authentication: 'none' | 'api_key' | 'jwt' | 'mutual_tls';
      rate_limit?: {
        requests_per_second: number;
        burst: number;
      };
      timeout_ms?: number;
      batch_size?: number;
    };
    monitoring?: {
      enabled: boolean;
      log_predictions: boolean;
      log_latency: boolean;
      custom_metrics?: string[];
    };
  };

  @Column({ nullable: true })
  deployed_at: Date;

  @Column({ type: 'uuid', nullable: true })
  deployed_by_id: string;

  @Column({ nullable: true })
  last_trained_at: Date;

  @Column({ type: 'uuid', nullable: true })
  trained_by_id: string;

  @Column({ type: 'int', default: 0 })
  training_duration_seconds: number;

  @Column({ type: 'simple-json', nullable: true })
  training_history: Array<{
    epoch: number;
    metrics: Record<string, number>;
    timestamp: string;
  }>;

  @Column({ type: 'simple-json', nullable: true })
  tags: string[];

  @Column({ type: 'simple-json', nullable: true })
  labels: Record<string, string>;

  @Column({ default: false })
  is_registered: boolean;

  @Column({ nullable: true })
  registered_at: Date;

  @Column({ type: 'uuid', nullable: true })
  registered_by_id: string;

  @Column({ type: 'uuid', nullable: true })
  parent_model_id: string;

  @ManyToOne(() => MLModel)
  @JoinColumn({ name: 'parent_model_id' })
  parent_model: MLModel;

  @Column({ type: 'uuid', nullable: true })
  experiment_id: string;

  @Column({ type: 'uuid', nullable: true })
  run_id: string;

  @Column({ type: 'uuid', nullable: true })
  created_by_id: string;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'created_by_id' })
  created_by: User;

  @Column({ type: 'uuid', nullable: true })
  updated_by_id: string;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}

@Entity('ml_experiments')
@Index(['organization_id', 'name'])
@Index(['organization_id', 'status'])
export class MLExperiment {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organization_id: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ length: 200 })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ length: 100, nullable: true })
  tags: string;

  @Column({
    type: 'simple-enum',
    enum: ExperimentStatus,
    default: ExperimentStatus.RUNNING,
  })
  status: ExperimentStatus;

  @Column({ type: 'simple-json', nullable: true })
  config: {
    model_type?: MLModelType;
    framework?: MLFramework;
    dataset_id?: string;
    optimization_metric?: string;
    optimization_direction?: 'minimize' | 'maximize';
    max_runs?: number;
    max_duration_hours?: number;
    early_stopping?: {
      enabled: boolean;
      patience: number;
      min_delta: number;
    };
  };

  @Column({ type: 'simple-json', nullable: true })
  search_space: {
    parameters: Array<{
      name: string;
      type: 'categorical' | 'int' | 'float' | 'log_uniform';
      values?: any[];
      min?: number;
      max?: number;
      step?: number;
      log_scale?: boolean;
    }>;
    constraints?: string[];
  };

  @Column({ type: 'simple-json', nullable: true })
  best_run: {
    run_id: string;
    metrics: Record<string, number>;
    parameters: Record<string, any>;
  };

  @Column({ type: 'uuid', nullable: true })
  created_by_id: string;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'created_by_id' })
  created_by: User;

  @Column({ nullable: true })
  started_at: Date;

  @Column({ nullable: true })
  completed_at: Date;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}

@Entity('ml_runs')
@Index(['organization_id', 'experiment_id'])
@Index(['organization_id', 'status'])
@Index(['organization_id', 'model_id'])
export class MLRun {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organization_id: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ type: 'uuid', nullable: true })
  experiment_id: string;

  @ManyToOne(() => MLExperiment)
  @JoinColumn({ name: 'experiment_id' })
  experiment: MLExperiment;

  @Column({ type: 'uuid', nullable: true })
  model_id: string;

  @ManyToOne(() => MLModel)
  @JoinColumn({ name: 'model_id' })
  model: MLModel;

  @Column({ length: 200 })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ type: 'simple-json' })
  parameters: Record<string, any>;

  @Column({ type: 'simple-json', nullable: true })
  metrics: Record<string, number>;

  @Column({ type: 'simple-json', nullable: true })
  tags: Record<string, string>;

  @Column({
    type: 'simple-enum',
    enum: RunStatus,
    default: RunStatus.STARTING,
  })
  status: RunStatus;

  @Column({ type: 'simple-json', nullable: true })
  artifacts: Array<{
    type: ArtifactType;
    name: string;
    path: string;
    size_bytes: number;
    checksum: string;
    metadata?: Record<string, any>;
  }>;

  @Column({ type: 'simple-json', nullable: true })
  system_metrics: {
    cpu_usage?: number[];
    memory_usage?: number[];
    gpu_usage?: number[];
    gpu_memory?: number[];
    disk_io?: number[];
    network_io?: number[];
    timestamps?: string[];
  };

  @Column({ type: 'simple-json', nullable: true })
  git_info: {
    repo_url?: string;
    commit_hash?: string;
    branch?: string;
    is_dirty?: boolean;
  };

  @Column({ type: 'simple-json', nullable: true })
  environment: {
    python_version?: string;
    dependencies?: Record<string, string>;
    docker_image?: string;
    conda_env?: string;
  };

  @Column({ nullable: true })
  started_at: Date;

  @Column({ nullable: true })
  completed_at: Date;

  @Column({ type: 'int', nullable: true })
  duration_seconds: number;

  @Column({ type: 'text', nullable: true })
  error_message: string;

  @Column({ type: 'simple-json', nullable: true })
  error_details: Record<string, any>;

  @Column({ type: 'uuid', nullable: true })
  created_by_id: string;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'created_by_id' })
  created_by: User;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}

@Entity('ml_model_deployments')
@Index(['organization_id', 'model_id'])
@Index(['organization_id', 'status'])
export class MLModelDeployment {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organization_id: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ type: 'uuid' })
  model_id: string;

  @ManyToOne(() => MLModel)
  @JoinColumn({ name: 'model_id' })
  model: MLModel;

  @Column({ length: 100 })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({
    type: 'simple-enum',
    enum: DeploymentTarget,
  })
  target: DeploymentTarget;

  @Column({ type: 'simple-json' })
  config: MLModel['deployment_config'];

  @Column({ type: 'simple-json', nullable: true })
  endpoint: {
    url: string;
    api_key?: string;
    health_check_url?: string;
    metrics_url?: string;
  };

  @Column({ type: 'varchar', default: 'pending' })
  status: 'pending' | 'deploying' | 'running' | 'stopped' | 'failed' | 'rolling_back';

  @Column({ type: 'simple-json', nullable: true })
  health_status: {
    status: 'healthy' | 'degraded' | 'unhealthy';
    last_check: string;
    checks: Array<{
      name: string;
      status: 'pass' | 'fail' | 'warn';
      message?: string;
      latency_ms?: number;
    }>;
    uptime_percentage?: number;
  };

  @Column({ type: 'simple-json', nullable: true })
  performance_metrics: {
    requests_per_second?: number;
    avg_latency_ms?: number;
    p50_latency_ms?: number;
    p95_latency_ms?: number;
    p99_latency_ms?: number;
    error_rate?: number;
    throughput_mbps?: number;
  };

  @Column({ type: 'int', default: 0 })
  total_requests: number;

  @Column({ type: 'int', default: 0 })
  successful_requests: number;

  @Column({ type: 'int', default: 0 })
  failed_requests: number;

  @Column({ nullable: true })
  deployed_at: Date;

  @Column({ type: 'uuid', nullable: true })
  deployed_by_id: string;

  @Column({ nullable: true })
  last_health_check: Date;

  @Column({ nullable: true })
  stopped_at: Date;

  @Column({ type: 'uuid', nullable: true })
  stopped_by_id: string;

  @Column({ type: 'simple-json', nullable: true })
  rollback_config: {
    enabled: boolean;
    trigger_metrics?: string[];
    trigger_thresholds?: Record<string, number>;
    target_deployment_id?: string;
  };

  @Column({ type: 'uuid', nullable: true })
  created_by_id: string;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'created_by_id' })
  created_by: User;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}

@Entity('ml_feature_store')
@Index(['organization_id', 'name', 'version'], { unique: true })
@Index(['organization_id', 'entity_type'])
export class MLFeatureStore {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organization_id: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ length: 200 })
  name: string;

  @Column({ length: 50 })
  version: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ length: 100 })
  entity_type: string;

  @Column({ type: 'simple-json' })
  features: Array<{
    name: string;
    type: FeatureType;
    description?: string;
    transformation?: {
      type: string;
      sql?: string;
      python_code?: string;
      dependencies?: string[];
    };
    source: {
      type: 'table' | 'view' | 'query' | 'api' | 'file';
      connection_id?: string;
      query?: string;
      table_name?: string;
    };
    freshness: 'real_time' | 'near_real_time' | 'batch_daily' | 'batch_weekly' | 'custom';
    tags?: string[];
    owner?: string;
    documentation?: string;
  }>;

  @Column({ type: 'simple-json', nullable: true })
  feature_groups: Array<{
    name: string;
    features: string[];
    description?: string;
    primary_keys: string[];
    event_timestamp_column?: string;
    created_timestamp_column?: string;
  }>;

  @Column({ type: 'simple-json', nullable: true })
  storage_config: {
    online_store: {
      type: 'redis' | 'cassandra' | 'dynamodb' | 'bigtable' | 'custom';
      config: Record<string, any>;
    };
    offline_store: {
      type: 'postgresql' | 'snowflake' | 'bigquery' | 'redshift' | 'parquet' | 'delta' | 'iceberg';
      config: Record<string, any>;
    };
  };

  @Column({ type: 'simple-json', nullable: true })
  registry_config: {
    enabled: boolean;
    description?: string;
    tags?: string[];
  };

  @Column({ default: true })
  is_active: boolean;

  @Column({ nullable: true })
  last_materialized_at: Date;

  @Column({ type: 'uuid', nullable: true })
  created_by_id: string;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'created_by_id' })
  created_by: User;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}

@Entity('ml_pipelines')
@Index(['organization_id', 'name'])
@Index(['organization_id', 'status'])
export class MLPipeline {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organization_id: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ length: 200 })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ type: 'simple-json' })
  definition: {
    nodes: Array<{
      id: string;
      name: string;
      type: 'data_ingestion' | 'data_preprocessing' | 'feature_engineering' | 'model_training' | 'model_evaluation' | 'model_validation' | 'model_deployment' | 'custom';
      config: Record<string, any>;
      inputs: string[];
      outputs: string[];
      dependencies: string[];
      retry_policy?: {
        max_retries: number;
        backoff_seconds: number;
        retry_on: string[];
      };
      timeout_seconds?: number;
      resources?: {
        cpu: string;
        memory: string;
        gpu?: string;
      };
    }>;
    edges: Array<{
      source: string;
      target: string;
      condition?: string;
    }>;
    parameters: Record<string, any>;
    schedule?: {
      cron: string;
      timezone: string;
      enabled: boolean;
    };
  };

  @Column({
    type: 'simple-enum',
    enum: PipelineStatus,
    default: PipelineStatus.DRAFT,
  })
  status: PipelineStatus;

  @Column({ type: 'simple-json', nullable: true })
  default_parameters: Record<string, any>;

  @Column({ type: 'simple-json', nullable: true })
  notifications: {
    on_success?: string[];
    on_failure?: string[];
    on_start?: string[];
    channels?: Array<'email' | 'slack' | 'webhook' | 'pagerduty'>;
  };

  @Column({ type: 'uuid', nullable: true })
  created_by_id: string;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'created_by_id' })
  created_by: User;

  @Column({ nullable: true })
  last_run_at: Date;

  @Column({ type: 'uuid', nullable: true })
  last_run_id: string;

  @Column({ nullable: true })
  next_run_at: Date;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}

@Entity('ml_pipeline_runs')
@Index(['organization_id', 'pipeline_id'])
@Index(['organization_id', 'status'])
@Index(['organization_id', 'trigger_type'])
export class MLPipelineRun {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organization_id: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ type: 'uuid' })
  pipeline_id: string;

  @ManyToOne(() => MLPipeline)
  @JoinColumn({ name: 'pipeline_id' })
  pipeline: MLPipeline;

  @Column({ length: 200 })
  name: string;

  @Column({
    type: 'simple-enum',
    enum: TriggerType,
    default: TriggerType.MANUAL,
  })
  trigger_type: TriggerType;

  @Column({ type: 'simple-json', nullable: true })
  trigger_data: Record<string, any>;

  @Column({ type: 'simple-json' })
  parameters: Record<string, any>;

  @Column({ type: 'simple-json', nullable: true })
  node_statuses: Array<{
    node_id: string;
    status: 'pending' | 'running' | 'completed' | 'failed' | 'skipped' | 'cancelled';
    started_at?: string;
    completed_at?: string;
    duration_seconds?: number;
    input_artifacts?: any[];
    output_artifacts?: any[];
    logs?: string;
    error?: string;
    retry_count?: number;
  }>;

  @Column({ type: 'varchar', default: 'pending' })
  status: 'pending' | 'running' | 'completed' | 'failed' | 'cancelled' | 'partial';

  @Column({ nullable: true })
  started_at: Date;

  @Column({ nullable: true })
  completed_at: Date;

  @Column({ type: 'int', nullable: true })
  duration_seconds: number;

  @Column({ type: 'text', nullable: true })
  error_message: string;

  @Column({ type: 'simple-json', nullable: true })
  metrics: Record<string, number>;

  @Column({ type: 'simple-json', nullable: true })
  artifacts: Array<{
    node_id: string;
    type: ArtifactType;
    name: string;
    path: string;
    size_bytes: number;
  }>;

  @Column({ type: 'uuid', nullable: true })
  created_by_id: string;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'created_by_id' })
  created_by: User;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}

@Entity('ml_model_monitoring')
@Index(['organization_id', 'model_id'])
@Index(['organization_id', 'deployment_id'])
@Index(['timestamp'])
export class MLModelMonitoring {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organization_id: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ type: 'uuid' })
  model_id: string;

  @ManyToOne(() => MLModel)
  @JoinColumn({ name: 'model_id' })
  model: MLModel;

  @Column({ type: 'uuid', nullable: true })
  deployment_id: string;

  @ManyToOne(() => MLModelDeployment)
  @JoinColumn({ name: 'deployment_id' })
  deployment: MLModelDeployment;

  @Column()
  timestamp: Date;

  @Column({ type: 'simple-json' })
  predictions: {
    count: number;
    latency_p50_ms: number;
    latency_p95_ms: number;
    latency_p99_ms: number;
    error_count: number;
    error_rate: number;
    throughput_rps: number;
  };

  @Column({ type: 'simple-json', nullable: true })
  data_drift: {
    psi_scores: Record<string, number>;
    ks_scores: Record<string, number>;
    drift_detected: boolean;
    drifted_features: string[];
    overall_psi: number;
  };

  @Column({ type: 'simple-json', nullable: true })
  concept_drift: {
    detected: boolean;
    method: string;
    score: number;
    threshold: number;
    details: Record<string, any>;
  };

  @Column({ type: 'simple-json', nullable: true })
  performance: {
    accuracy?: number;
    precision?: number;
    recall?: number;
    f1?: number;
    auc?: number;
    rmse?: number;
    mae?: number;
    custom_metrics?: Record<string, number>;
  };

  @Column({ type: 'simple-json', nullable: true })
  feature_stats: Record<string, {
    mean: number;
    std: number;
    min: number;
    max: number;
    missing_rate: number;
    distribution?: number[];
  }>;

  @Column({ type: 'simple-json', nullable: true })
  prediction_distribution: {
    bins: number[];
    counts: number[];
    mean: number;
    std: number;
  };

  @Column({ type: 'simple-json', nullable: true })
  alerts: Array<{
    type: 'data_drift' | 'concept_drift' | 'performance_degradation' | 'latency_spike' | 'error_rate_spike' | 'throughput_drop';
    severity: 'info' | 'warning' | 'critical';
    message: string;
    metric: string;
    value: number;
    threshold: number;
  }>;

  @CreateDateColumn()
  created_at: Date;
}

@Entity('ml_ab_test')
@Index(['organization_id', 'status'])
@Index(['organization_id', 'model_a_id'])
@Index(['organization_id', 'model_b_id'])
export class MLABTest {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organization_id: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ length: 200 })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ type: 'uuid' })
  model_a_id: string;

  @ManyToOne(() => MLModel)
  @JoinColumn({ name: 'model_a_id' })
  model_a: MLModel;

  @Column({ type: 'uuid' })
  model_b_id: string;

  @ManyToOne(() => MLModel)
  @JoinColumn({ name: 'model_b_id' })
  model_b: MLModel;

  @Column({ type: 'simple-json' })
  config: {
    traffic_split: number;
    metrics: string[];
    minimum_sample_size: number;
    confidence_level: number;
    max_duration_days: number;
    early_stopping: {
      enabled: boolean;
      significance_threshold: number;
      min_effect_size: number;
    };
    segmentation?: string[];
  };

  @Column({ type: 'varchar', default: 'draft' })
  status: 'draft' | 'running' | 'completed' | 'stopped' | 'inconclusive';

  @Column({ type: 'simple-json', nullable: true })
  results: {
    model_a: Record<string, { mean: number; std: number; count: number }>;
    model_b: Record<string, { mean: number; std: number; count: number }>;
    statistical_tests: Array<{
      metric: string;
      test: string;
      p_value: number;
      significant: boolean;
      effect_size: number;
      confidence_interval: [number, number];
    }>;
    winner?: 'A' | 'B' | 'tie';
    recommendation?: string;
  };

  @Column({ nullable: true })
  started_at: Date;

  @Column({ nullable: true })
  completed_at: Date;

  @Column({ type: 'uuid', nullable: true })
  created_by_id: string;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'created_by_id' })
  created_by: User;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}

@Entity('ml_model_registry')
@Index(['organization_id', 'model_id'])
@Index(['organization_id', 'stage'])
export class MLModelRegistry {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organization_id: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ type: 'uuid' })
  model_id: string;

  @ManyToOne(() => MLModel)
  @JoinColumn({ name: 'model_id' })
  model: MLModel;

  @Column({ type: 'varchar', length: 50 })
  stage: 'staging' | 'production' | 'archived' | 'none';

  @Column({ type: 'simple-json', nullable: true })
  transition_request: {
    from_stage: string;
    to_stage: string;
    requested_by: string;
    requested_at: string;
    approved_by?: string;
    approved_at?: string;
    reason?: string;
  };

  @Column({ type: 'simple-json', nullable: true })
  metadata: {
    description?: string;
    use_cases?: string[];
    limitations?: string[];
    ethical_considerations?: string[];
    compliance_tags?: string[];
    business_owner?: string;
    technical_owner?: string;
  };

  @Column({ nullable: true })
  entered_stage_at: Date;

  @Column({ type: 'uuid', nullable: true })
  entered_by_id: string;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'entered_by_id' })
  entered_by: User;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}

@Entity('ml_compute_resources')
@Index(['organization_id', 'name'])
export class MLComputeResource {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organization_id: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ length: 100 })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ type: 'simple-enum', enum: ['kubernetes', 'vm', 'serverless', 'bare_metal', 'hybrid'] })
  type: 'kubernetes' | 'vm' | 'serverless' | 'bare_metal' | 'hybrid';

  @Column({ type: 'simple-json' })
  config: {
    cluster_name?: string;
    namespace?: string;
    node_pools?: Array<{
      name: string;
      instance_type: string;
      min_nodes: number;
      max_nodes: number;
      gpu_type?: string;
      gpu_count?: number;
      labels?: Record<string, string>;
      taints?: Array<{ key: string; value: string; effect: string }>;
    }>;
    storage?: {
      type: 'persistent_volume' | 'object_storage' | 'filestore';
      size_gb: number;
      class?: string;
    };
    networking?: {
      vpc?: string;
      subnets?: string[];
      security_groups?: string[];
    };
    autoscaling?: {
      enabled: boolean;
      scale_up_stabilization: number;
      scale_down_stabilization: number;
      resource_limits?: Record<string, any>;
    };
  };

  @Column({ type: 'varchar', default: 'available' })
  status: 'available' | 'provisioning' | 'maintenance' | 'degraded' | 'unavailable';

  @Column({ type: 'simple-json', nullable: true })
  current_usage: {
    cpu_cores: number;
    memory_gb: number;
    gpu_count: number;
    storage_gb: number;
    active_pods: number;
    pending_pods: number;
  };

  @Column({ type: 'simple-json', nullable: true })
  quotas: {
    max_cpu_cores?: number;
    max_memory_gb?: number;
    max_gpu_count?: number;
    max_storage_gb?: number;
    max_concurrent_jobs?: number;
  };

  @Column({ type: 'uuid', nullable: true })
  created_by_id: string;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'created_by_id' })
  created_by: User;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}
