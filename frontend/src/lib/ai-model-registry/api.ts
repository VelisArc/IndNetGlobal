import { apiClient } from '@/lib/api-client';
import {
  Model,
  ModelListFilters,
  ModelSummary,
  CreateModelDto,
  UpdateModelDto,
  ModelVersion,
  CreateVersionDto,
  ModelArtifact,
  ModelDeployment,
  CreateDeploymentDto,
  ModelMetric,
  RecordMetricsDto,
  ModelExperiment,
  ModelLineage,
  ModelStatus,
  ModelType,
  ModelFramework,
  ModelVisibility,
  ModelVersionStatus,
  DeploymentStatus,
  DeploymentTarget,
  DeploymentStrategy,
  MetricType,
  MetricAggregation,
  ArtifactType,
  ArtifactStorage,
  ExperimentStatus,
  ExperimentType,
  LineageType,
  LineageRelation,
} from './types';

export const aiModelRegistryApi = {
  // ==================== Models ====================

  async listModels(filters: ModelListFilters = {}): Promise<{ models: Model[]; total: number }> {
    const params = new URLSearchParams();
    Object.entries(filters).forEach(([key, value]) => {
      if (value !== undefined && value !== null) {
        if (Array.isArray(value)) {
          value.forEach(v => params.append(key, v));
        } else {
          params.set(key, String(value));
        }
      }
    });
    return apiClient.get(`/ai-model-registry/models?${params.toString()}`);
  },

  async getModelSummary(): Promise<ModelSummary> {
    return apiClient.get('/ai-model-registry/models/summary');
  },

  async getModel(id: string): Promise<Model> {
    return apiClient.get(`/ai-model-registry/models/${id}`);
  },

  async getModelWithVersions(id: string): Promise<Model> {
    return apiClient.get(`/ai-model-registry/models/${id}/with-versions`);
  },

  async createModel(dto: CreateModelDto): Promise<Model> {
    return apiClient.post('/ai-model-registry/models', dto);
  },

  async updateModel(id: string, dto: UpdateModelDto): Promise<Model> {
    return apiClient.put(`/ai-model-registry/models/${id}`, dto);
  },

  async deleteModel(id: string): Promise<void> {
    return apiClient.delete(`/ai-model-registry/models/${id}`);
  },

  // ==================== Versions ====================

  async listVersions(
    modelId: string,
    filters: {
      status?: ModelVersionStatus;
      is_baseline?: boolean;
      is_champion?: boolean;
      is_challenger?: boolean;
      page?: number;
      limit?: number;
    } = {}
  ): Promise<{ versions: ModelVersion[]; total: number }> {
    const params = new URLSearchParams();
    Object.entries(filters).forEach(([key, value]) => {
      if (value !== undefined && value !== null) {
        params.set(key, String(value));
      }
    });
    return apiClient.get(`/ai-model-registry/models/${modelId}/versions?${params.toString()}`);
  },

  async getVersion(id: string): Promise<ModelVersion> {
    return apiClient.get(`/ai-model-registry/versions/${id}`);
  },

  async createVersion(modelId: string, dto: Omit<CreateVersionDto, 'model_id'>): Promise<ModelVersion> {
    return apiClient.post(`/ai-model-registry/models/${modelId}/versions`, dto);
  },

  async updateVersionStatus(
    id: string,
    status: ModelVersionStatus,
    validationNotes?: string
  ): Promise<ModelVersion> {
    return apiClient.put(`/ai-model-registry/versions/${id}/status`, { status, validation_notes: validationNotes });
  },

  // ==================== Artifacts ====================

  async listArtifacts(versionId: string): Promise<ModelArtifact[]> {
    return apiClient.get(`/ai-model-registry/versions/${versionId}/artifacts`);
  },

  async uploadArtifact(
    versionId: string,
    dto: {
      type: ArtifactType;
      name: string;
      description?: string;
      storage_type: ArtifactStorage;
      storage_path: string;
      file_size_bytes?: number;
      checksum_sha256?: string;
      mime_type?: string;
      metadata?: any;
      expires_at?: string;
    }
  ): Promise<ModelArtifact> {
    return apiClient.post(`/ai-model-registry/versions/${versionId}/artifacts`, dto);
  },

  async deleteArtifact(id: string): Promise<void> {
    return apiClient.delete(`/ai-model-registry/artifacts/${id}`);
  },

  // ==================== Deployments ====================

  async listDeployments(filters: {
    model_id?: string;
    version_id?: string;
    status?: DeploymentStatus;
    target?: DeploymentTarget;
    page?: number;
    limit?: number;
  } = {}): Promise<{ deployments: ModelDeployment[]; total: number }> {
    const params = new URLSearchParams();
    Object.entries(filters).forEach(([key, value]) => {
      if (value !== undefined && value !== null) {
        params.set(key, String(value));
      }
    });
    return apiClient.get(`/ai-model-registry/deployments?${params.toString()}`);
  },

  async getDeployment(id: string): Promise<ModelDeployment> {
    return apiClient.get(`/ai-model-registry/deployments/${id}`);
  },

  async createDeployment(dto: CreateDeploymentDto): Promise<ModelDeployment> {
    return apiClient.post('/ai-model-registry/deployments', dto);
  },

  async updateDeploymentStatus(
    id: string,
    status: DeploymentStatus,
    error_message?: string,
    endpoint_url?: string
  ): Promise<ModelDeployment> {
    return apiClient.put(`/ai-model-registry/deployments/${id}/status`, { status, error_message, endpoint_url });
  },

  // ==================== Metrics ====================

  async recordMetrics(dto: RecordMetricsDto): Promise<ModelMetric[]> {
    return apiClient.post('/ai-model-registry/metrics', dto);
  },

  async getMetrics(filters: {
    model_id?: string;
    deployment_id?: string;
    version_id?: string;
    metric_type?: MetricType;
    metric_name?: string;
    from?: string;
    to?: string;
    aggregation?: MetricAggregation;
    limit?: number;
  } = {}): Promise<ModelMetric[]> {
    const params = new URLSearchParams();
    Object.entries(filters).forEach(([key, value]) => {
      if (value !== undefined && value !== null) {
        params.set(key, String(value));
      }
    });
    return apiClient.get(`/ai-model-registry/metrics?${params.toString()}`);
  },

  async getAggregatedMetrics(
    modelId: string,
    metricNames: string[],
    from: Date,
    to: Date,
    aggregation: MetricAggregation = MetricAggregation.HOUR
  ): Promise<Record<string, Array<{ timestamp: Date; value: number }>>> {
    return apiClient.get(
      `/ai-model-registry/models/${modelId}/metrics/aggregated?` +
        `metric_names=${metricNames.join(',')}&from=${from.toISOString()}&to=${to.toISOString()}&aggregation=${aggregation}`
    );
  },

  // ==================== Lineage ====================

  async getLineage(
    modelId: string,
    direction: 'upstream' | 'downstream' | 'both' = 'both',
    depth: number = 10
  ): Promise<{
    nodes: Array<{ id: string; type: LineageType; name: string; version?: string }>;
    edges: Array<{ source: string; target: string; relation: LineageRelation }>;
  }> {
    return apiClient.get(
      `/ai-model-registry/models/${modelId}/lineage?direction=${direction}&depth=${depth}`
    );
  },

  // ==================== Enums for UI ====================

  getModelTypes(): { value: ModelType; label: string }[] {
    return [
      { value: ModelType.CLASSIFICATION, label: 'Classification' },
      { value: ModelType.REGRESSION, label: 'Regression' },
      { value: ModelType.CLUSTERING, label: 'Clustering' },
      { value: ModelType.ANOMALY_DETECTION, label: 'Anomaly Detection' },
      { value: ModelType.RECOMMENDATION, label: 'Recommendation' },
      { value: ModelType.NLP, label: 'Natural Language Processing' },
      { value: ModelType.COMPUTER_VISION, label: 'Computer Vision' },
      { value: ModelType.TIME_SERIES, label: 'Time Series' },
      { value: ModelType.REINFORCEMENT_LEARNING, label: 'Reinforcement Learning' },
      { value: ModelType.GENERATIVE, label: 'Generative AI' },
      { value: ModelType.MULTIMODAL, label: 'Multimodal' },
      { value: ModelType.CUSTOM, label: 'Custom' },
    ];
  },

  getModelFrameworks(): { value: ModelFramework; label: string }[] {
    return [
      { value: ModelFramework.TENSORFLOW, label: 'TensorFlow' },
      { value: ModelFramework.PYTORCH, label: 'PyTorch' },
      { value: ModelFramework.SCIKIT_LEARN, label: 'Scikit-Learn' },
      { value: ModelFramework.XGBOOST, label: 'XGBoost' },
      { value: ModelFramework.LIGHTGBM, label: 'LightGBM' },
      { value: ModelFramework.CATBOOST, label: 'CatBoost' },
      { value: ModelFramework.ONNX, label: 'ONNX' },
      { value: ModelFramework.HUGGINGFACE, label: 'Hugging Face' },
      { value: ModelFramework.LANGCHAIN, label: 'LangChain' },
      { value: ModelFramework.CUSTOM, label: 'Custom' },
    ];
  },

  getModelStatuses(): { value: ModelStatus; label: string; color: string }[] {
    return [
      { value: ModelStatus.DRAFT, label: 'Draft', color: 'gray' },
      { value: ModelStatus.TRAINING, label: 'Training', color: 'blue' },
      { value: ModelStatus.VALIDATING, label: 'Validating', color: 'orange' },
      { value: ModelStatus.STAGING, label: 'Staging', color: 'purple' },
      { value: ModelStatus.PRODUCTION, label: 'Production', color: 'green' },
      { value: ModelStatus.ARCHIVED, label: 'Archived', color: 'gray' },
      { value: ModelStatus.DEPRECATED, label: 'Deprecated', color: 'red' },
      { value: ModelStatus.FAILED, label: 'Failed', color: 'red' },
    ];
  },

  getDeploymentStatuses(): { value: DeploymentStatus; label: string; color: string }[] {
    return [
      { value: DeploymentStatus.PENDING, label: 'Pending', color: 'gray' },
      { value: DeploymentStatus.BUILDING, label: 'Building', color: 'blue' },
      { value: DeploymentStatus.DEPLOYING, label: 'Deploying', color: 'orange' },
      { value: DeploymentStatus.RUNNING, label: 'Running', color: 'green' },
      { value: DeploymentStatus.SCALING, label: 'Scaling', color: 'purple' },
      { value: DeploymentStatus.UPDATING, label: 'Updating', color: 'blue' },
      { value: DeploymentStatus.STOPPING, label: 'Stopping', color: 'orange' },
      { value: DeploymentStatus.STOPPED, label: 'Stopped', color: 'gray' },
      { value: DeploymentStatus.FAILED, label: 'Failed', color: 'red' },
      { value: DeploymentStatus.ROLLED_BACK, label: 'Rolled Back', color: 'red' },
    ];
  },

  getMetricTypes(): { value: MetricType; label: string }[] {
    return [
      { value: MetricType.PERFORMANCE, label: 'Performance' },
      { value: MetricType.LATENCY, label: 'Latency' },
      { value: MetricType.THROUGHPUT, label: 'Throughput' },
      { value: MetricType.ERROR_RATE, label: 'Error Rate' },
      { value: MetricType.ACCURACY, label: 'Accuracy' },
      { value: MetricType.PRECISION, label: 'Precision' },
      { value: MetricType.RECALL, label: 'Recall' },
      { value: MetricType.F1_SCORE, label: 'F1 Score' },
      { value: MetricType.AUC_ROC, label: 'AUC ROC' },
      { value: MetricType.AUC_PR, label: 'AUC PR' },
      { value: MetricType.CUSTOM, label: 'Custom' },
      { value: MetricType.BUSINESS, label: 'Business' },
      { value: MetricType.DRIFT, label: 'Drift' },
      { value: MetricType.DATA_QUALITY, label: 'Data Quality' },
      { value: MetricType.RESOURCE, label: 'Resource' },
      { value: MetricType.COST, label: 'Cost' },
    ];
  },

  getArtifactTypes(): { value: ArtifactType; label: string }[] {
    return [
      { value: ArtifactType.MODEL_WEIGHTS, label: 'Model Weights' },
      { value: ArtifactType.MODEL_CONFIG, label: 'Model Config' },
      { value: ArtifactType.TOKENIZER, label: 'Tokenizer' },
      { value: ArtifactType.PREPROCESSOR, label: 'Preprocessor' },
      { value: ArtifactType.POSTPROCESSOR, label: 'Postprocessor' },
      { value: ArtifactType.FEATURE_STORE, label: 'Feature Store' },
      { value: ArtifactType.DATASET, label: 'Dataset' },
      { value: ArtifactType.EVALUATION_REPORT, label: 'Evaluation Report' },
      { value: ArtifactType.EXPLANATION, label: 'Explanation' },
      { value: ArtifactType.DOCUMENTATION, label: 'Documentation' },
      { value: ArtifactType.DOCKERFILE, label: 'Dockerfile' },
      { value: ArtifactType.REQUIREMENTS, label: 'Requirements' },
      { value: ArtifactType.CUSTOM, label: 'Custom' },
    ];
  },

  getExperimentTypes(): { value: ExperimentType; label: string }[] {
    return [
      { value: ExperimentType.HYPERPARAMETER_TUNING, label: 'Hyperparameter Tuning' },
      { value: ExperimentType.ARCHITECTURE_SEARCH, label: 'Architecture Search' },
      { value: ExperimentType.DATA_AUGMENTATION, label: 'Data Augmentation' },
      { value: ExperimentType.FEATURE_ENGINEERING, label: 'Feature Engineering' },
      { value: ExperimentType.ENSEMBLE, label: 'Ensemble' },
      { value: ExperimentType.DISTILLATION, label: 'Distillation' },
      { value: ExperimentType.QUANTIZATION, label: 'Quantization' },
      { value: ExperimentType.PRUNING, label: 'Pruning' },
      { value: ExperimentType.TRANSFER_LEARNING, label: 'Transfer Learning' },
      { value: ExperimentType.FEW_SHOT, label: 'Few Shot' },
      { value: ExperimentType.PROMPT_ENGINEERING, label: 'Prompt Engineering' },
      { value: ExperimentType.RAG_CONFIGURATION, label: 'RAG Configuration' },
      { value: ExperimentType.AGENT_WORKFLOW, label: 'Agent Workflow' },
      { value: ExperimentType.CUSTOM, label: 'Custom' },
    ];
  },

  getModelVisibilities(): { value: ModelVisibility; label: string }[] {
    return [
      { value: ModelVisibility.PRIVATE, label: 'Private' },
      { value: ModelVisibility.ORGANIZATION, label: 'Organization' },
      { value: ModelVisibility.PUBLIC, label: 'Public' },
    ];
  },
};

export default aiModelRegistryApi;