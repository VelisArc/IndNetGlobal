import { apiClient } from '@/lib/api-client';
import {
  MLModel,
  MLModelStatus,
  MLModelType,
  MLFramework,
  MLModelListFilters,
  MLModelVersion,
  MLModelVersionStatus,
  MLExperiment,
  MLExperimentStatus,
  MLExperimentType,
  MLExperimentListFilters,
  MLPipeline,
  MLPipelineStatus,
  MLPipelineType,
  MLPipelineListFilters,
  MLPipelineRun,
  MLFeatureGroup,
  MLFeature,
  MLFeatureValue,
  MLFeatureServingEndpoint,
  MLFeatureListFilters,
  FeatureType,
  FeatureStatus,
  FeatureSourceType,
  MLPipelineMetrics,
  MLPipelineHealth,
  MLExperimentTrial,
  MLExperimentResults,
  MLExperimentComparison,
} from './types';

export const aiMlPlatformApi = {
  // ==================== ML Model CRUD ====================

  async createModel(dto: CreateMLModelDto & { organizationId: string; userId: string }): Promise<MLModel> {
    const { organizationId, userId, ...modelData } = dto;
    return apiClient.post(`/ai-ml-platform/models?orgId=${encodeURIComponent(organizationId)}`, {
      ...modelData,
      createdById: userId,
    });
  },

  async listModels(filters: MLModelListFilters & { organizationId: string }): Promise<{ data: MLModel[]; total: number }> {
    const { organizationId, ...queryFilters } = filters;
    const params = new URLSearchParams();
    Object.entries(queryFilters).forEach(([key, value]) => {
      if (value !== undefined && value !== null) {
        params.set(key, String(value));
      }
    });
    return apiClient.get(`/ai-ml-platform/models?orgId=${encodeURIComponent(organizationId)}&${params.toString()}`);
  },

  async getModel(id: string, organizationId: string): Promise<MLModel> {
    return apiClient.get(`/ai-ml-platform/models/${encodeURIComponent(id)}?orgId=${encodeURIComponent(organizationId)}`);
  },

  async updateModel(
    id: string,
    organizationId: string,
    dto: Partial<MLModel> & { userId?: string }
  ): Promise<MLModel> {
    const { userId, ...updateData } = dto;
    return apiClient.post(`/ai-ml-platform/models/${encodeURIComponent(id)}?orgId=${encodeURIComponent(organizationId)}`, {
      ...updateData,
      ...(userId && { updatedById: userId }),
    });
  },

  async deleteModel(id: string, organizationId: string): Promise<void> {
    return apiClient.delete(`/ai-ml-platform/models/${encodeURIComponent(id)}?orgId=${encodeURIComponent(organizationId)}`);
  },

  async deployModel(
    id: string,
    organizationId: string,
    userId: string,
    deploymentConfig: Record<string, any>
  ): Promise<MLModel> {
    return apiClient.post(`/ai-ml-platform/models/${encodeURIComponent(id)}/deploy?orgId=${encodeURIComponent(organizationId)}`, {
      userId,
      deploymentConfig,
    });
  },

  async archiveModel(id: string, organizationId: string, userId: string): Promise<MLModel> {
    return apiClient.post(`/ai-ml-platform/models/${encodeURIComponent(id)}/archive?orgId=${encodeURIComponent(organizationId)}`, {
      userId,
    });
  },

  // ==================== ML Model Versions ====================

  async createModelVersion(
    modelId: string,
    organizationId: string,
    userId: string,
    dto: Omit<CreateMLModelVersionDto, 'model_id'> & { organizationId: string }
  ): Promise<MLModelVersion> {
    const { organizationId: _dtoOrganizationId, ...versionData } = dto;
    return apiClient.post(`/ai-ml-platform/models/${encodeURIComponent(modelId)}/versions?orgId=${encodeURIComponent(organizationId)}`, {
      ...versionData,
      createdById: userId,
    });
  },

  async listModelVersions(
    modelId: string,
    organizationId: string,
    filters: { status?: MLModelVersionStatus; page?: number; limit?: number } = {}
  ): Promise<{ data: MLModelVersion[]; total: number }> {
    const params = new URLSearchParams();
    Object.entries(filters).forEach(([key, value]) => {
      if (value !== undefined && value !== null) {
        params.set(key, String(value));
      }
    });
    return apiClient.get(`/ai-ml-platform/models/${encodeURIComponent(modelId)}/versions?orgId=${encodeURIComponent(organizationId)}&${params.toString()}`);
  },

  async getModelVersion(id: string, organizationId: string): Promise<MLModelVersion> {
    return apiClient.get(`/ai-ml-platform/models/versions/${encodeURIComponent(id)}?orgId=${encodeURIComponent(organizationId)}`);
  },

  async approveModelVersion(
    id: string,
    organizationId: string,
    userId: string,
    notes?: string
  ): Promise<MLModelVersion> {
    return apiClient.post(`/ai-ml-platform/models/versions/${encodeURIComponent(id)}/approve?orgId=${encodeURIComponent(organizationId)}`, {
      userId,
      notes,
    });
  },

  async deployModelVersion(
    id: string,
    organizationId: string,
    userId: string,
    deploymentConfig: Record<string, any>
  ): Promise<MLModelVersion> {
    return apiClient.post(`/ai-ml-platform/models/versions/${encodeURIComponent(id)}/deploy?orgId=${encodeURIComponent(organizationId)}`, {
      userId,
      deploymentConfig,
    });
  },

  // ==================== ML Experiments ====================

  async createExperiment(dto: CreateMLExperimentDto & { organizationId: string; userId: string }): Promise<MLExperiment> {
    const { organizationId, userId, ...experimentData } = dto;
    return apiClient.post(`/ai-ml-platform/experiments?orgId=${encodeURIComponent(organizationId)}`, {
      ...experimentData,
      createdById: userId,
    });
  },

  async listExperiments(
    organizationId: string,
    filters: MLExperimentListFilters & { status?: MLExperimentStatus; experimentType?: MLExperimentType }
  ): Promise<{ data: MLExperiment[]; total: number }> {
    const params = new URLSearchParams();
    Object.entries(filters).forEach(([key, value]) => {
      if (value !== undefined && value !== null) {
        params.set(key, String(value));
      }
    });
    return apiClient.get(`/ai-ml-platform/experiments?orgId=${encodeURIComponent(organizationId)}&${params.toString()}`);
  },

  async startExperiment(id: string, organizationId: string): Promise<MLExperiment> {
    return apiClient.post(`/ai-ml-platform/experiments/${encodeURIComponent(id)}/start?orgId=${encodeURIComponent(organizationId)}`, {});
  },

  async completeExperiment(
    id: string,
    organizationId: string,
    body: { bestTrial: Record<string, any>; bestMetrics: Record<string, any>; bestHyperparameters: Record<string, any> }
  ): Promise<MLExperiment> {
    return apiClient.post(`/ai-ml-platform/experiments/${encodeURIComponent(id)}/complete?orgId=${encodeURIComponent(organizationId)}`, body);
  },

  // ==================== ML Pipelines ====================

  async createPipeline(dto: CreateMLPipelineDto & { organizationId: string; userId: string }): Promise<MLPipeline> {
    const { organizationId, userId, ...pipelineData } = dto;
    return apiClient.post(`/ai-ml-platform/pipelines?orgId=${encodeURIComponent(organizationId)}`, {
      ...pipelineData,
      createdById: userId,
    });
  },

  async listPipelines(
    organizationId: string,
    filters: MLPipelineListFilters & { status?: MLPipelineStatus; pipelineType?: MLPipelineType; isTemplate?: boolean }
  ): Promise<{ data: MLPipeline[]; total: number }> {
    const params = new URLSearchParams();
    Object.entries(filters).forEach(([key, value]) => {
      if (value !== undefined && value !== null) {
        params.set(key, String(value));
      }
    });
    return apiClient.get(`/ai-ml-platform/pipelines?orgId=${encodeURIComponent(organizationId)}&${params.toString()}`);
  },

  async getPipeline(id: string, organizationId: string): Promise<MLPipeline> {
    return apiClient.get(`/ai-ml-platform/pipelines/${encodeURIComponent(id)}?orgId=${encodeURIComponent(organizationId)}`);
  },

  async runPipeline(
    id: string,
    organizationId: string,
    userId: string,
    runDto: MLPipelineRunDto
  ): Promise<MLPipelineRun> {
    return apiClient.post(`/ai-ml-platform/pipelines/${encodeURIComponent(id)}/run?orgId=${encodeURIComponent(organizationId)}`, {
      userId,
      parameters: runDto.parameters,
      triggerType: runDto.triggerType || 'manual',
    });
  },

  // ==================== ML Feature Store ====================

  async createFeatureGroup(dto: CreateMLFeatureGroupDto & { organizationId: string; userId: string }): Promise<MLFeatureGroup> {
    const { organizationId, userId, ...groupData } = dto;
    return apiClient.post(`/ai-ml-platform/feature-store/feature-groups?orgId=${encodeURIComponent(organizationId)}`, {
      ...groupData,
      createdById: userId,
      status: 'draft',
    });
  },

  async createFeature(dto: CreateMLFeatureDto & { organizationId: string; userId: string }): Promise<MLFeature> {
    const { organizationId, userId, ...featureData } = dto;
    return apiClient.post(`/ai-ml-platform/feature-store/features?orgId=${encodeURIComponent(organizationId)}`, {
      ...featureData,
      createdById: userId,
      status: 'draft',
    });
  },

  async listFeatures(
    organizationId: string,
    filters: MLFeatureListFilters & { featureGroupId?: string; entityType?: string; status?: FeatureStatus; search?: string }
  ): Promise<{ data: MLFeature[]; total: number }> {
    const params = new URLSearchParams();
    Object.entries(filters).forEach(([key, value]) => {
      if (value !== undefined && value !== null) {
        params.set(key, String(value));
      }
    });
    return apiClient.get(`/ai-ml-platform/feature-store/features?orgId=${encodeURIComponent(organizationId)}&${params.toString()}`);
  },

  async getFeatureValues(
    organizationId: string,
    featureGroupId: string,
    dto: GetFeatureValuesDto
  ): Promise<Record<string, any>> {
    return apiClient.post(`/ai-ml-platform/feature-store/feature-groups/${encodeURIComponent(featureGroupId)}/values?orgId=${encodeURIComponent(organizationId)}`, dto);
  },

  async promoteFeature(
    featureId: string,
    organizationId: string,
    userId: string
  ): Promise<MLFeature> {
    return apiClient.post(`/ai-ml-platform/models/features/${encodeURIComponent(featureId)}/promote?orgId=${encodeURIComponent(organizationId)}`, {
      userId,
    });
  },

  // ==================== Enums for UI ====================

  getModelTypes(): { value: MLModelType; label: string }[] {
    return [
      { value: MLModelType.CLASSIFICATION, label: 'Classification' },
      { value: MLModelType.REGRESSION, label: 'Regression' },
      { value: MLModelType.CLUSTERING, label: 'Clustering' },
      { value: MLModelType.ANOMALY_DETECTION, label: 'Anomaly Detection' },
      { value: MLModelType.NLP, label: 'Natural Language Processing' },
      { value: MLModelType.COMPUTER_VISION, label: 'Computer Vision' },
      { value: MLModelType.TIME_SERIES, label: 'Time Series' },
      { value: MLModelType.RECOMMENDATION, label: 'Recommendation' },
      { value: MLModelType.REINFORCEMENT_LEARNING, label: 'Reinforcement Learning' },
      { value: MLModelType.GENERATIVE, label: 'Generative AI' },
      { value: MLModelType.CUSTOM, label: 'Custom' },
    ];
  },

  getModelFrameworks(): { value: MLFramework; label: string }[] {
    return [
      { value: MLFramework.TENSORFLOW, label: 'TensorFlow' },
      { value: MLFramework.PYTORCH, label: 'PyTorch' },
      { value: MLFramework.SCIKIT_LEARN, label: 'Scikit-Learn' },
      { value: MLFramework.XGBOOST, label: 'XGBoost' },
      { value: MLFramework.LIGHTGBM, label: 'LightGBM' },
      { value: MLFramework.CATBOOST, label: 'CatBoost' },
      { value: MLFramework.ONNX, label: 'ONNX' },
      { value: MLFramework.HUGGING_FACE, label: 'Hugging Face' },
      { value: MLFramework.CUSTOM, label: 'Custom' },
    ];
  },

  getModelStatuses(): { value: MLModelStatus; label: string; color: string }[] {
    return [
      { value: MLModelStatus.DRAFT, label: 'Draft', color: 'gray' },
      { value: MLModelStatus.TRAINING, label: 'Training', color: 'blue' },
      { value: MLModelStatus.TRAINED, label: 'Trained', color: 'cyan' },
      { value: MLModelStatus.DEPLOYED, label: 'Deployed', color: 'green' },
      { value: MLModelStatus.ARCHIVED, label: 'Archived', color: 'gray' },
      { value: MLModelStatus.FAILED, label: 'Failed', color: 'red' },
    ];
  },

  getExperimentStatuses(): { value: MLExperimentStatus; label: string; color: string }[] {
    return [
      { value: MLExperimentStatus.CREATED, label: 'Created', color: 'gray' },
      { value: MLExperimentStatus.RUNNING, label: 'Running', color: 'blue' },
      { value: MLExperimentStatus.COMPLETED, label: 'Completed', color: 'green' },
      { value: MLExperimentStatus.FAILED, label: 'Failed', color: 'red' },
    ];
  },

  getExperimentTypes(): { value: MLExperimentType; label: string }[] {
    return [
      { value: MLExperimentType.HYPERPARAMETER_TUNING, label: 'Hyperparameter Tuning' },
      { value: MLExperimentType.ARCHITECTURE_SEARCH, label: 'Architecture Search' },
      { value: MLExperimentType.FEATURE_ENGINEERING, label: 'Feature Engineering' },
      { value: MLExperimentType.DATA_AUGMENTATION, label: 'Data Augmentation' },
      { value: MLExperimentType.ENSEMBLE, label: 'Ensemble' },
      { value: MLExperimentType.A_B_TEST, label: 'A/B Test' },
      { value: MLExperimentType.CHAMPION_CHALLENGER, label: 'Champion/Challenger' },
      { value: MLExperimentType.CUSTOM, label: 'Custom' },
    ];
  },

  getPipelineTypes(): { value: MLPipelineType; label: string }[] {
    return [
      { value: MLPipelineType.TRAINING, label: 'Training Pipeline' },
      { value: MLPipelineType.INFERENCE, label: 'Inference Pipeline' },
      { value: MLPipelineType.DATA_PROCESSING, label: 'Data Processing' },
      { value: MLPipelineType.FEATURE_ENGINEERING, label: 'Feature Engineering' },
      { value: MLPipelineType.MODEL_EVALUATION, label: 'Model Evaluation' },
      { value: MLPipelineType.MODEL_DEPLOYMENT, label: 'Model Deployment' },
      { value: MLPipelineType.DRIFT_DETECTION, label: 'Drift Detection' },
      { value: MLPipelineType.A_B_TEST, label: 'A/B Testing' },
      { value: MLPipelineType.CUSTOM, label: 'Custom Pipeline' },
    ];
  },

  getFeatureTypes(): { value: FeatureType; label: string }[] {
    return [
      { value: FeatureType.NUMERICAL, label: 'Numerical' },
      { value: FeatureType.CATEGORICAL, label: 'Categorical' },
      { value: FeatureType.TEXT, label: 'Text' },
      { value: FeatureType.IMAGE, label: 'Image' },
      { value: FeatureType.TIMESTAMP, label: 'Timestamp' },
      { value: FeatureType.BOOLEAN, label: 'Boolean' },
      { value: FeatureType.EMBEDDING, label: 'Embedding' },
      { value: FeatureType.ARRAY, label: 'Array' },
      { value: FeatureType.STRUCT, label: 'Struct' },
    ];
  },

  getFeatureStatuses(): { value: FeatureStatus; label: string; color: string }[] {
    return [
      { value: FeatureStatus.DRAFT, label: 'Draft', color: 'gray' },
      { value: FeatureStatus.ACTIVE, label: 'Active', color: 'green' },
      { value: FeatureStatus.ARCHIVED, label: 'Archived', color: 'gray' },
    ];
  },

  getFeatureSourceTypes(): { value: FeatureSourceType; label: string }[] {
    return [
      { value: FeatureSourceType.RAW, label: 'Raw Data' },
      { value: FeatureSourceType.DERIVED, label: 'Derived Feature' },
      { value: FeatureSourceType.AGGREGATED, label: 'Aggregated Feature' },
      { value: FeatureSourceType.EMBEDDING, label: 'Embedding' },
      { value: FeatureSourceType.EXTERNAL, label: 'External' },
      { value: FeatureSourceType.COMPUTED, label: 'Computed' },
    ];
  },

  // ==================== Pipelines ====================

  getPipelineById(id: string, organizationId: string): Promise<MLPipeline> {
    return apiClient.get(`/ai-ml-platform/pipelines/${encodeURIComponent(id)}?orgId=${encodeURIComponent(organizationId)}`);
  },

  updatePipeline(id: string, organizationId: string, dto: Partial<MLPipeline>): Promise<MLPipeline> {
    return apiClient.put(`/ai-ml-platform/pipelines/${encodeURIComponent(id)}?orgId=${encodeURIComponent(organizationId)}`, dto);
  },

  deletePipeline(id: string, organizationId: string): Promise<void> {
    return apiClient.delete(`/ai-ml-platform/pipelines/${encodeURIComponent(id)}?orgId=${encodeURIComponent(organizationId)}`);
  },

  stopPipelineRun(runId: string, organizationId: string, userId: string): Promise<MLPipelineRun> {
    return apiClient.post(`/ai-ml-platform/pipelines/runs/${encodeURIComponent(runId)}/stop?orgId=${encodeURIComponent(organizationId)}`, { userId });
  },

  getPipelineRun(runId: string, organizationId: string): Promise<MLPipelineRun> {
    return apiClient.get(`/ai-ml-platform/pipelines/runs/${encodeURIComponent(runId)}?orgId=${encodeURIComponent(organizationId)}`);
  },

  validatePipeline(pipelineId: string, organizationId: string, validationResults: { valid: boolean; errors: string[]; warnings: string[] }): Promise<MLPipeline> {
    return apiClient.post(`/ai-ml-platform/pipelines/${encodeURIComponent(pipelineId)}/validate?orgId=${encodeURIComponent(organizationId)}`, { validationResults });
  },

  createPipelineTemplate(organizationId: string, userId: string, dto: CreateMLPipelineDto): Promise<MLPipeline> {
    return apiClient.post(`/ai-ml-platform/pipelines/templates?orgId=${encodeURIComponent(organizationId)}`, {
      ...dto,
      createdById: userId,
    });
  },

  instantiateFromTemplate(templateId: string, organizationId: string, userId: string, params: Record<string, any>, nameOverride?: string): Promise<MLPipeline> {
    return apiClient.post(`/ai-ml-platform/pipelines/templates/${encodeURIComponent(templateId)}/instantiate?orgId=${encodeURIComponent(organizationId)}`, {
      userId,
      params,
      nameOverride,
    });
  },

  getPipelineMetrics(pipelineId: string, organizationId: string, periodDays?: number): Promise<MLPipelineMetrics> {
    return apiClient.get(`/ai-ml-platform/pipelines/${encodeURIComponent(pipelineId)}/metrics?orgId=${encodeURIComponent(organizationId)}${periodDays ? `&periodDays=${periodDays}` : ''}`);
  },

  getPipelineHealth(pipelineId: string, organizationId: string): Promise<MLPipelineHealth> {
    return apiClient.get(`/ai-ml-platform/pipelines/${encodeURIComponent(pipelineId)}/health?orgId=${encodeURIComponent(organizationId)}`);
  },

  // ==================== Experiments ====================

  deleteExperiment(id: string, organizationId: string): Promise<void> {
    return apiClient.delete(`/ai-ml-platform/experiments/${encodeURIComponent(id)}?orgId=${encodeURIComponent(organizationId)}`);
  },

  failExperiment(id: string, organizationId: string, body: { error: string }): Promise<MLExperiment> {
    return apiClient.post(`/ai-ml-platform/experiments/${encodeURIComponent(id)}/fail?orgId=${encodeURIComponent(organizationId)}`, body);
  },

  pauseExperiment(id: string, organizationId: string): Promise<MLExperiment> {
    return apiClient.post(`/ai-ml-platform/experiments/${encodeURIComponent(id)}/pause?orgId=${encodeURIComponent(organizationId)}`, {});
  },

  resumeExperiment(id: string, organizationId: string): Promise<MLExperiment> {
    return apiClient.post(`/ai-ml-platform/experiments/${encodeURIComponent(id)}/resume?orgId=${encodeURIComponent(organizationId)}`, {});
  },

  // ==================== Experiment Trials ====================

  createTrial(experimentId: string, organizationId: string, dto: { hyperparameters?: Record<string, any>; seed?: number }): Promise<MLExperimentTrial> {
    return apiClient.post(`/ai-ml-platform/experiments/${encodeURIComponent(experimentId)}/trials?orgId=${encodeURIComponent(organizationId)}`, dto);
  },

  getTrial(trialId: string, organizationId: string): Promise<MLExperimentTrial> {
    return apiClient.get(`/ai-ml-platform/experiments/trials/${encodeURIComponent(trialId)}?orgId=${encodeURIComponent(organizationId)}`);
  },

  completeTrial(trialId: string, organizationId: string, body: { metrics: Record<string, number>; artifactPath?: string; status?: 'completed' | 'failed' | 'skipped'; error?: string }): Promise<MLExperimentTrial> {
    return apiClient.post(`/ai-ml-platform/experiments/trials/${encodeURIComponent(trialId)}/complete?orgId=${encodeURIComponent(organizationId)}`, body);
  },

  // ==================== Experiment Results ====================

  getExperimentResults(id: string, organizationId: string): Promise<MLExperimentResults> {
    return apiClient.get(`/ai-ml-platform/experiments/${encodeURIComponent(id)}/results?orgId=${encodeURIComponent(organizationId)}`);
  },

  compareTrials(experimentId: string, organizationId: string, trialIds: string[]): Promise<MLExperimentComparison> {
    return apiClient.post(`/ai-ml-platform/experiments/${encodeURIComponent(experimentId)}/compare?orgId=${encodeURIComponent(organizationId)}`, { trialIds });
  },
};

// ==================== DTOs ====================

export interface CreateMLModelDto {
  name: string;
  description?: string;
  modelType: MLModelType;
  framework: MLFramework;
  hyperparameters?: Record<string, any>;
  trainingConfig?: Record<string, any>;
  modelMetadata?: Record<string, any>;
  inputSchema?: Record<string, any>;
  outputSchema?: Record<string, any>;
  isPublic?: boolean;
  tags?: string[];
  labels?: Record<string, string>;
}

export interface CreateMLModelVersionDto {
  hyperparameters?: Record<string, any>;
  trainingConfig?: Record<string, any>;
  codeRepository?: string;
  codeCommitHash?: string;
  dockerImage?: string;
  tags?: string[];
  metadata?: Record<string, any>;
}

export interface CreateMLExperimentDto {
  modelId?: string;
  name: string;
  description?: string;
  experimentType: MLExperimentType;
  searchSpace?: Record<string, any>;
  fixedParameters?: Record<string, any>;
  optimizationMetric?: Record<string, any>;
  maxTrials?: number;
  maxConcurrentTrials?: number;
  algorithmConfig?: Record<string, any>;
  codeRepository?: string;
  codeCommitHash?: string;
  tags?: string[];
  metadata?: Record<string, any>;
}

export interface CreateMLPipelineDto {
  name: string;
  description?: string;
  pipelineType: MLPipelineType;
  dagDefinition?: Record<string, any>;
  parameters?: Record<string, any>;
  defaultParameters?: Record<string, any>;
  parameterSchema?: Record<string, any>;
  resources?: Record<string, any>;
  schedulingConfig?: Record<string, any>;
  notificationConfig?: Record<string, any>;
  retryConfig?: Record<string, any>;
  modelId?: string;
  isTemplate?: boolean;
  templateId?: string;
  tags?: string[];
  metadata?: Record<string, any>;
}

export interface CreateMLFeatureGroupDto {
  name: string;
  description?: string;
  entityType: string;
  entityKeys?: string[];
  offlineStoreConfig?: Record<string, any>;
  onlineStoreConfig?: Record<string, any>;
  tags?: string[];
  metadata?: Record<string, any>;
}

export interface CreateMLFeatureDto {
  featureGroupId?: string;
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
  tags?: string[];
  metadata?: Record<string, any>;
}

export interface MLPipelineRunDto {
  parameters?: Record<string, any>;
  triggerType?: string;
}

export interface GetFeatureValuesDto {
  entityIds: string[];
  eventTimestamp?: Date;
}

// ==================== Feature Service DTOs ====================

export interface UpsertFeatureValuesDto {
  entityId: string;
  timestamp: Date;
  value: Record<string, any>;
}

export interface CreateEndpointDto {
  featureGroupId: string;
  endpointUrl: string;
  isHealthy?: boolean;
}

export interface ValidatePipelineDto {
  validationResults: { valid: boolean; errors: string[]; warnings: string[] };
}

export interface InstantiateTemplateDto {
  params: Record<string, any>;
  nameOverride?: string;
}
