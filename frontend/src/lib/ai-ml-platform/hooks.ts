import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { aiMlPlatformApi } from './api';
import {
  MLModel,
  MLModelStatus,
  MLModelType,
  MLFramework,
  MLModelListFilters,
  MLModelVersion,
  MLModelVersionStatus,
  MLExperiment,
  MLExperimentType,
  MLExperimentStatus,
  MLPipeline,
  MLPipelineStatus,
  MLPipelineType,
  MLPipelineRun,
  MLFeatureGroup,
  MLFeature,
} from './types';

// ==================== ML Model Hooks ====================

export function useMLModels(
  filters: MLModelListFilters & { organizationId: string },
  enabled: boolean = true
) {
  return useQuery({
    queryKey: ['ml-models', filters],
    queryFn: () => aiMlPlatformApi.listModels(filters),
    enabled,
    staleTime: 5 * 60 * 1000, // 5 minutes
  });
}

export function useMLModel(
  id: string,
  organizationId: string
) {
  return useQuery({
    queryKey: ['ml-model', id, organizationId],
    queryFn: () => aiMlPlatformApi.getModel(id, organizationId),
    enabled: !!id && !!organizationId,
  });
}

export function useCreateMLModel() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (dto: Parameters<typeof aiMlPlatformApi.createModel>[0]) =>
      aiMlPlatformApi.createModel(dto),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['ml-models'] });
    },
  });
}

export function useUpdateMLModel() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, organizationId, dto }: { id: string; organizationId: string; dto: Partial<MLModel> }) =>
      aiMlPlatformApi.updateModel(id, organizationId, dto),
    onSuccess: (_, variables) => {
      queryClient.invalidateQueries({ queryKey: ['ml-models'] });
      queryClient.invalidateQueries({ queryKey: ['ml-model', variables.id, variables.organizationId] });
    },
  });
}

export function useDeleteMLModel() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, organizationId }: { id: string; organizationId: string }) =>
      aiMlPlatformApi.deleteModel(id, organizationId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['ml-models'] });
    },
  });
}

export function useDeployMLModel() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, organizationId, userId, deploymentConfig }: {
      id: string;
      organizationId: string;
      userId: string;
      deploymentConfig: Record<string, any>;
    }) => aiMlPlatformApi.deployModel(id, organizationId, userId, deploymentConfig),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['ml-models'] });
    },
  });
}

export function useArchiveMLModel() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, organizationId, userId }: {
      id: string;
      organizationId: string;
      userId: string;
    }) => aiMlPlatformApi.archiveModel(id, organizationId, userId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['ml-models'] });
    },
  });
}

// ==================== ML Model Version Hooks ====================

export function useMLModelVersions(
  modelId: string,
  organizationId: string,
  filters: { status?: MLModelVersionStatus; page?: number; limit?: number } = {}
) {
  return useQuery({
    queryKey: ['ml-model-versions', modelId, organizationId, filters],
    queryFn: () => aiMlPlatformApi.listModelVersions(modelId, organizationId, filters),
    enabled: !!modelId && !!organizationId,
    staleTime: 5 * 60 * 1000,
  });
}

export function useMLModelVersion(
  id: string,
  organizationId: string
) {
  return useQuery({
    queryKey: ['ml-model-version', id, organizationId],
    queryFn: () => aiMlPlatformApi.getModelVersion(id, organizationId),
    enabled: !!id && !!organizationId,
  });
}

export function useCreateMLModelVersion() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ modelId, organizationId, userId, dto }: {
      modelId: string;
      organizationId: string;
      userId: string;
      dto: Parameters<typeof aiMlPlatformApi.createModelVersion>[3];
    }) => aiMlPlatformApi.createModelVersion(modelId, organizationId, userId, dto),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['ml-model-versions'] });
    },
  });
}

export function useApproveMLModelVersion() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, organizationId, userId, notes }: {
      id: string;
      organizationId: string;
      userId: string;
      notes?: string;
    }) => aiMlPlatformApi.approveModelVersion(id, organizationId, userId, notes),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['ml-model-versions'] });
    },
  });
}

// ==================== ML Experiment Hooks ====================

export function useMLExperiments(
  organizationId: string,
  filters: {
    status?: MLExperimentStatus;
    experimentType?: MLExperimentType;
    search?: string;
    page?: number;
    limit?: number;
  } = {}
) {
  return useQuery({
    queryKey: ['ml-experiments', organizationId, filters],
    queryFn: () => aiMlPlatformApi.listExperiments(organizationId, filters),
    enabled: !!organizationId,
    staleTime: 5 * 60 * 1000,
  });
}

export function useCreateMLExperiment() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (dto: Parameters<typeof aiMlPlatformApi.createExperiment>[0]) =>
      aiMlPlatformApi.createExperiment(dto),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['ml-experiments'] });
    },
  });
}

export function useStartMLExperiment() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, organizationId }: { id: string; organizationId: string }) =>
      aiMlPlatformApi.startExperiment(id, organizationId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['ml-experiments'] });
    },
  });
}

export function useCompleteMLExperiment() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, organizationId, body }: {
      id: string;
      organizationId: string;
      body: Parameters<typeof aiMlPlatformApi.completeExperiment>[2];
    }) => aiMlPlatformApi.completeExperiment(id, organizationId, body),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['ml-experiments'] });
    },
  });
}

// ==================== ML Pipeline Hooks ====================

export function useMLPipelines(
  organizationId: string,
  filters: {
    status?: MLPipelineStatus;
    pipelineType?: MLPipelineType;
    isTemplate?: boolean;
    search?: string;
    page?: number;
    limit?: number;
  } = {}
) {
  return useQuery({
    queryKey: ['ml-pipelines', organizationId, filters],
    queryFn: () => aiMlPlatformApi.listPipelines(organizationId, filters),
    enabled: !!organizationId,
    staleTime: 5 * 60 * 1000,
  });
}

export function useMLPipeline(
  id: string,
  organizationId: string
) {
  return useQuery({
    queryKey: ['ml-pipeline', id, organizationId],
    queryFn: () => aiMlPlatformApi.getPipeline(id, organizationId),
    enabled: !!id && !!organizationId,
  });
}

export function useCreateMLPipeline() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (dto: Parameters<typeof aiMlPlatformApi.createPipeline>[0]) =>
      aiMlPlatformApi.createPipeline(dto),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['ml-pipelines'] });
    },
  });
}

export function useRunMLPipeline() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, organizationId, userId, runDto }: {
      id: string;
      organizationId: string;
      userId: string;
      runDto: Parameters<typeof aiMlPlatformApi.runPipeline>[3];
    }) => aiMlPlatformApi.runPipeline(id, organizationId, userId, runDto),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['ml-pipelines'] });
    },
  });
}

// ==================== ML Feature Store Hooks ====================

export function useMLFeatures(
  organizationId: string,
  filters: {
    featureGroupId?: string;
    entityType?: string;
    status?: import('./types').FeatureStatus;
    search?: string;
    page?: number;
    limit?: number;
  } = {}
) {
  return useQuery({
    queryKey: ['ml-features', organizationId, filters],
    queryFn: () => aiMlPlatformApi.listFeatures(organizationId, filters),
    enabled: !!organizationId,
    staleTime: 5 * 60 * 1000,
  });
}

export function useCreateMLFeature() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (dto: Parameters<typeof aiMlPlatformApi.createFeature>[0]) =>
      aiMlPlatformApi.createFeature(dto),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['ml-features'] });
    },
  });
}

export function usePromoteMLFeature() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ featureId, organizationId, userId }: {
      featureId: string;
      organizationId: string;
      userId: string;
    }) => aiMlPlatformApi.promoteFeature(featureId, organizationId, userId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['ml-features'] });
    },
  });
}