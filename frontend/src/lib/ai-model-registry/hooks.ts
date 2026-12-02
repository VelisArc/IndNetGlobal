import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { aiModelRegistryApi } from './api';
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
  ExperimentType,
  LineageType,
  LineageRelation,
} from './types';

// Query keys
export const aiModelRegistryKeys = {
  all: ['ai-model-registry'] as const,
  models: () => [...aiModelRegistryKeys.all, 'models'] as const,
  modelsList: (filters: ModelListFilters) => [...aiModelRegistryKeys.models(), 'list', filters] as const,
  modelsSummary: () => [...aiModelRegistryKeys.models(), 'summary'] as const,
  model: (id: string) => [...aiModelRegistryKeys.models(), 'detail', id] as const,
  modelWithVersions: (id: string) => [...aiModelRegistryKeys.model(id), 'with-versions'] as const,
  versions: (modelId: string, filters?: any) => [...aiModelRegistryKeys.model(modelId), 'versions', filters] as const,
  version: (id: string) => [...aiModelRegistryKeys.all, 'version', id] as const,
  artifacts: (versionId: string) => [...aiModelRegistryKeys.version(versionId), 'artifacts'] as const,
  deployments: () => [...aiModelRegistryKeys.all, 'deployments'] as const,
  deploymentsList: (filters: any) => [...aiModelRegistryKeys.deployments(), 'list', filters] as const,
  deployment: (id: string) => [...aiModelRegistryKeys.deployments(), 'detail', id] as const,
  metrics: (filters: any) => [...aiModelRegistryKeys.all, 'metrics', filters] as const,
  aggregatedMetrics: (modelId: string, params: any) => [...aiModelRegistryKeys.model(modelId), 'metrics', 'aggregated', params] as const,
  lineage: (modelId: string, direction: string, depth: number) => [...aiModelRegistryKeys.model(modelId), 'lineage', direction, depth] as const,
};

// ==================== Models ====================

export function useModels(filters: ModelListFilters = {}) {
  return useQuery({
    queryKey: aiModelRegistryKeys.modelsList(filters),
    queryFn: () => aiModelRegistryApi.listModels(filters),
    staleTime: 30000,
  });
}

export function useModelSummary() {
  return useQuery({
    queryKey: aiModelRegistryKeys.modelsSummary(),
    queryFn: () => aiModelRegistryApi.getModelSummary(),
    staleTime: 60000,
  });
}

export function useModel(id: string) {
  return useQuery({
    queryKey: aiModelRegistryKeys.model(id),
    queryFn: () => aiModelRegistryApi.getModel(id),
    enabled: !!id,
    staleTime: 30000,
  });
}

export function useModelWithVersions(id: string) {
  return useQuery({
    queryKey: aiModelRegistryKeys.modelWithVersions(id),
    queryFn: () => aiModelRegistryApi.getModelWithVersions(id),
    enabled: !!id,
    staleTime: 30000,
  });
}

export function useCreateModel() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (dto: CreateModelDto) => aiModelRegistryApi.createModel(dto),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: aiModelRegistryKeys.models() });
    },
  });
}

export function useUpdateModel() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, dto }: { id: string; dto: UpdateModelDto }) => aiModelRegistryApi.updateModel(id, dto),
    onSuccess: (data) => {
      queryClient.invalidateQueries({ queryKey: aiModelRegistryKeys.models() });
      queryClient.setQueryData(aiModelRegistryKeys.model(data.id), data);
    },
  });
}

export function useDeleteModel() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => aiModelRegistryApi.deleteModel(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: aiModelRegistryKeys.models() });
    },
  });
}

// ==================== Versions ====================

export function useVersions(modelId: string, filters: any = {}) {
  return useQuery({
    queryKey: aiModelRegistryKeys.versions(modelId, filters),
    queryFn: () => aiModelRegistryApi.listVersions(modelId, filters),
    enabled: !!modelId,
    staleTime: 30000,
  });
}

export function useVersion(id: string) {
  return useQuery({
    queryKey: aiModelRegistryKeys.version(id),
    queryFn: () => aiModelRegistryApi.getVersion(id),
    enabled: !!id,
    staleTime: 30000,
  });
}

export function useCreateVersion() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ modelId, dto }: { modelId: string; dto: Omit<CreateVersionDto, 'model_id'> }) =>
      aiModelRegistryApi.createVersion(modelId, dto),
    onSuccess: (data) => {
      queryClient.invalidateQueries({ queryKey: aiModelRegistryKeys.versions(data.model_id) });
      queryClient.invalidateQueries({ queryKey: aiModelRegistryKeys.model(data.model_id) });
    },
  });
}

export function useUpdateVersionStatus() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, status, validationNotes }: { id: string; status: ModelVersionStatus; validationNotes?: string }) =>
      aiModelRegistryApi.updateVersionStatus(id, status, validationNotes),
    onSuccess: (data) => {
      queryClient.invalidateQueries({ queryKey: aiModelRegistryKeys.versions(data.model_id) });
      queryClient.setQueryData(aiModelRegistryKeys.version(data.id), data);
    },
  });
}

// ==================== Artifacts ====================

export function useArtifacts(versionId: string) {
  return useQuery({
    queryKey: aiModelRegistryKeys.artifacts(versionId),
    queryFn: () => aiModelRegistryApi.listArtifacts(versionId),
    enabled: !!versionId,
    staleTime: 30000,
  });
}

export function useUploadArtifact() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ versionId, dto }: { versionId: string; dto: any }) =>
      aiModelRegistryApi.uploadArtifact(versionId, dto),
    onSuccess: (data) => {
      queryClient.invalidateQueries({ queryKey: aiModelRegistryKeys.artifacts(data.version_id) });
    },
  });
}

export function useDeleteArtifact() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => aiModelRegistryApi.deleteArtifact(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: aiModelRegistryKeys.all });
    },
  });
}

// ==================== Deployments ====================

export function useDeployments(filters: any = {}) {
  return useQuery({
    queryKey: aiModelRegistryKeys.deploymentsList(filters),
    queryFn: () => aiModelRegistryApi.listDeployments(filters),
    staleTime: 30000,
  });
}

export function useDeployment(id: string) {
  return useQuery({
    queryKey: aiModelRegistryKeys.deployment(id),
    queryFn: () => aiModelRegistryApi.getDeployment(id),
    enabled: !!id,
    staleTime: 30000,
  });
}

export function useCreateDeployment() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (dto: CreateDeploymentDto) => aiModelRegistryApi.createDeployment(dto),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: aiModelRegistryKeys.deployments() });
    },
  });
}

export function useUpdateDeploymentStatus() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, status, error_message, endpoint_url }: { id: string; status: DeploymentStatus; error_message?: string; endpoint_url?: string }) =>
      aiModelRegistryApi.updateDeploymentStatus(id, status, error_message, endpoint_url),
    onSuccess: (data) => {
      queryClient.invalidateQueries({ queryKey: aiModelRegistryKeys.deployments() });
      queryClient.setQueryData(aiModelRegistryKeys.deployment(data.id), data);
    },
  });
}

// ==================== Metrics ====================

export function useMetrics(filters: any = {}) {
  return useQuery({
    queryKey: aiModelRegistryKeys.metrics(filters),
    queryFn: () => aiModelRegistryApi.getMetrics(filters),
    staleTime: 60000,
  });
}

export function useAggregatedMetrics(
  modelId: string,
  metricNames: string[],
  from: Date,
  to: Date,
  aggregation: MetricAggregation = MetricAggregation.HOUR
) {
  return useQuery({
    queryKey: aiModelRegistryKeys.aggregatedMetrics(modelId, { metricNames, from, to, aggregation }),
    queryFn: () => aiModelRegistryApi.getAggregatedMetrics(modelId, metricNames, from, to, aggregation),
    enabled: !!modelId && metricNames.length > 0,
    staleTime: 60000,
  });
}

export function useRecordMetrics() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (dto: RecordMetricsDto) => aiModelRegistryApi.recordMetrics(dto),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: aiModelRegistryKeys.all });
    },
  });
}

// ==================== Lineage ====================

export function useLineage(modelId: string, direction: 'upstream' | 'downstream' | 'both' = 'both', depth: number = 10) {
  return useQuery({
    queryKey: aiModelRegistryKeys.lineage(modelId, direction, depth),
    queryFn: () => aiModelRegistryApi.getLineage(modelId, direction, depth),
    enabled: !!modelId,
    staleTime: 300000, // 5 minutes
  });
}

// ==================== Utility Hooks ====================

export function useModelTypes() {
  return aiModelRegistryApi.getModelTypes();
}

export function useModelFrameworks() {
  return aiModelRegistryApi.getModelFrameworks();
}

export function useModelStatuses() {
  return aiModelRegistryApi.getModelStatuses();
}

export function useDeploymentStatuses() {
  return aiModelRegistryApi.getDeploymentStatuses();
}

export function useMetricTypes() {
  return aiModelRegistryApi.getMetricTypes();
}

export function useArtifactTypes() {
  return aiModelRegistryApi.getArtifactTypes();
}

export function useExperimentTypes() {
  return aiModelRegistryApi.getExperimentTypes();
}

export function useModelVisibilities() {
  return [
    { value: 'private', label: 'Private' },
    { value: 'organization', label: 'Organization' },
    { value: 'public', label: 'Public' },
  ];
}

// ==================== Form Helpers ====================

export function getStatusColor(status: string): string {
  const statusColors: Record<string, string> = {
    [ModelStatus.DRAFT]: 'gray',
    [ModelStatus.TRAINING]: 'blue',
    [ModelStatus.VALIDATING]: 'orange',
    [ModelStatus.STAGING]: 'purple',
    [ModelStatus.PRODUCTION]: 'green',
    [ModelStatus.ARCHIVED]: 'gray',
    [ModelStatus.DEPRECATED]: 'red',
    [ModelStatus.FAILED]: 'red',
    [DeploymentStatus.PENDING]: 'gray',
    [DeploymentStatus.BUILDING]: 'blue',
    [DeploymentStatus.DEPLOYING]: 'orange',
    [DeploymentStatus.RUNNING]: 'green',
    [DeploymentStatus.SCALING]: 'purple',
    [DeploymentStatus.UPDATING]: 'blue',
    [DeploymentStatus.STOPPING]: 'orange',
    [DeploymentStatus.STOPPED]: 'gray',
    [DeploymentStatus.FAILED]: 'red',
    [DeploymentStatus.ROLLED_BACK]: 'red',
  };
  return statusColors[status] || 'gray';
}

export function getStatusLabel(status: string): string {
  const statusLabels: Record<string, string> = {
    [ModelStatus.DRAFT]: 'Draft',
    [ModelStatus.TRAINING]: 'Training',
    [ModelStatus.VALIDATING]: 'Validating',
    [ModelStatus.STAGING]: 'Staging',
    [ModelStatus.PRODUCTION]: 'Production',
    [ModelStatus.ARCHIVED]: 'Archived',
    [ModelStatus.DEPRECATED]: 'Deprecated',
    [ModelStatus.FAILED]: 'Failed',
    [DeploymentStatus.PENDING]: 'Pending',
    [DeploymentStatus.BUILDING]: 'Building',
    [DeploymentStatus.DEPLOYING]: 'Deploying',
    [DeploymentStatus.RUNNING]: 'Running',
    [DeploymentStatus.SCALING]: 'Scaling',
    [DeploymentStatus.UPDATING]: 'Updating',
    [DeploymentStatus.STOPPING]: 'Stopping',
    [DeploymentStatus.STOPPED]: 'Stopped',
    [DeploymentStatus.FAILED]: 'Failed',
    [DeploymentStatus.ROLLED_BACK]: 'Rolled Back',
  };
  return statusLabels[status] || status;
}

export function formatMetricValue(value: number, metricType: MetricType): string {
  if (metricType === MetricType.LATENCY) {
    if (value < 1) return `${(value * 1000).toFixed(2)} ms`;
    if (value < 1000) return `${value.toFixed(2)} ms`;
    return `${(value / 1000).toFixed(2)} s`;
  }
  if (metricType === MetricType.THROUGHPUT) {
    return `${value.toFixed(1)} RPS`;
  }
  if (metricType === MetricType.ERROR_RATE) {
    return `${(value * 100).toFixed(2)}%`;
  }
  if (metricType === MetricType.ACCURACY || metricType === MetricType.PRECISION || metricType === MetricType.RECALL || metricType === MetricType.F1_SCORE || metricType === MetricType.AUC_ROC || metricType === MetricType.AUC_PR) {
    return `${(value * 100).toFixed(2)}%`;
  }
  if (metricType === MetricType.COST) {
    return `$${value.toFixed(4)}`;
  }
  if (metricType === MetricType.DRIFT) {
    return value.toFixed(4);
  }
  return value.toFixed(4);
}