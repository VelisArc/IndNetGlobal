/**
 * Enhanced AI Model Registry React Hooks
 * Industry-Grade Production Implementation
 * 
 * Provides React hooks for:
 * - Enhanced model creation and management
 * - Model health monitoring
 * - Model comparison
 * - Cost optimization
 * - Bulk operations
 * - Model experimentation
 */

import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import {
  listEnhancedModels,
  getModelHealth,
  getAllModelHealth,
  deployWithConfig,
  compareModels,
  bulkPromoteModels,
  createExperiment,
  exportModel,
  importModel,
  retireModel,
  getCostOptimizationSuggestions,
  createEnhancedModel,
  HealthReport,
  ModelComparison,
  CostOptimizationSuggestion,
  EnhancedCreateModelDto,
  EnhancedModelListFilters,
  DeploymentConfig,
  ExperimentConfig,
} from './enhanced-api';
import { Model, ModelStatus } from './types';

// ==================== Query Keys ====================

export const enhancedAiModelRegistryKeys = {
  all: ['ai-model-registry-enhanced'] as const,
  models: () => [...enhancedAiModelRegistryKeys.all, 'models'] as const,
  modelsList: (filters: EnhancedModelListFilters) => [...enhancedAiModelRegistryKeys.models(), 'list', filters] as const,
  modelHealth: (modelId: string) => [...enhancedAiModelRegistryKeys.all, 'health', modelId] as const,
  allModelHealth: () => [...enhancedAiModelRegistryKeys.all, 'health', 'all'] as const,
  modelComparison: (params: { modelIds: string[]; metrics?: string[]; timeframe?: '24h' | '7d' | '30d' }) => 
    [...enhancedAiModelRegistryKeys.all, 'comparison', params],
  costOptimization: () => [...enhancedAiModelRegistryKeys.all, 'cost-optimization'] as const,
  modelExperiments: (modelId: string) => [...enhancedAiModelRegistryKeys.all, 'experiments', modelId] as const,
};

// ==================== Enhanced Model Hooks ====================

/**
 * Hook for listing enhanced models with advanced filtering
 */
export function useEnhancedModels(filters: EnhancedModelListFilters = {}) {
  return useQuery({
    queryKey: enhancedAiModelRegistryKeys.modelsList(filters),
    queryFn: () => listEnhancedModels(filters),
    staleTime: 30000,
    keepPreviousData: true,
  });
}

/**
 * Hook for creating an enhanced model
 */
export function useCreateEnhancedModel() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (dto: EnhancedCreateModelDto) => createEnhancedModel(dto),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: enhancedAiModelRegistryKeys.models() });
    },
  });
}

// ==================== Model Health Hooks ====================

/**
 * Hook for getting a single model's health report
 */
export function useModelHealth(modelId: string, enabled: boolean = true) {
  return useQuery({
    queryKey: enhancedAiModelRegistryKeys.modelHealth(modelId),
    queryFn: () => getModelHealth(modelId),
    enabled: !!modelId && enabled,
    staleTime: 60000, // 1 minute
    refetchInterval: 300000, // Refetch every 5 minutes
  });
}

/**
 * Hook for getting health reports for all models
 */
export function useAllModelHealth() {
  return useQuery({
    queryKey: enhancedAiModelRegistryKeys.allModelHealth(),
    queryFn: getAllModelHealth,
    staleTime: 60000,
    refetchInterval: 300000,
  });
}

// ==================== Model Comparison Hooks ====================

/**
 * Hook for comparing multiple models
 */
export function useModelComparison(params: {
  modelIds: string[];
  metrics?: string[];
  timeframe?: '24h' | '7d' | '30d';
  enabled?: boolean;
}) {
  return useQuery({
    queryKey: enhancedAiModelRegistryKeys.modelComparison(params),
    queryFn: () => compareModels({
      modelIds: params.modelIds,
      metrics: params.metrics,
      timeframe: params.timeframe,
    }),
    enabled: (params.modelIds?.length ?? 0) > 0 && (params.enabled !== false),
    staleTime: 60000,
  });
}

// ==================== Bulk Operations Hooks ====================

/**
 * Hook for bulk promoting models
 */
export function useBulkPromoteModels() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (params: { modelIds: string[]; targetStatus?: ModelStatus }) =>
      bulkPromoteModels(params),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: enhancedAiModelRegistryKeys.models() });
      queryClient.invalidateQueries({ queryKey: enhancedAiModelRegistryKeys.allModelHealth() });
    },
  });
}

// ==================== Deployment Hooks ====================

/**
 * Hook for deploying a model with advanced configuration
 */
export function useDeployWithConfig() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ modelId, config }: { modelId: string; config: DeploymentConfig }) =>
      deployWithConfig(modelId, config),
    onSuccess: (_, variables) => {
      queryClient.invalidateQueries({ queryKey: enhancedAiModelRegistryKeys.modelsList({ search: variables.modelId }) });
    },
  });
}

// ==================== Experimentation Hooks ====================

/**
 * Hook for creating a model experiment
 */
export function useCreateExperiment() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (params: {
      modelId: string;
      type: 'hyperparameter_tuning' | 'architecture_search' | 'feature_engineering' | 'ensemble' | 'distillation';
      name: string;
      description?: string;
      configuration?: ExperimentConfig;
    }) => createExperiment(params),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: enhancedAiModelRegistryKeys.all });
    },
  });
}

// ==================== Cost Optimization Hooks ====================

/**
 * Hook for getting cost optimization suggestions
 */
export function useCostOptimizationSuggestions() {
  return useQuery({
    queryKey: enhancedAiModelRegistryKeys.costOptimization(),
    queryFn: getCostOptimizationSuggestions,
    staleTime: 3600000, // 1 hour
  });
}

// ==================== Model Lifecycle Hooks ====================

/**
 * Hook for retiring a model
 */
export function useRetireModel() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (params: { modelId: string; reason?: string; archiveAtEndpoints?: boolean }) =>
      retireModel(params),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: enhancedAiModelRegistryKeys.models() });
    },
  });
}

/**
 * Hook for exporting a model
 */
export function useExportModel() {
  return useMutation({
    mutationFn: (modelId: string) => exportModel(modelId),
  });
}

/**
 * Hook for importing a model
 */
export function useImportModel() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (params: {
      modelData: any;
      sourceSystem: string;
      mapping?: Record<string, string>;
    }) => importModel(params),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: enhancedAiModelRegistryKeys.models() });
    },
  });
}

// ==================== Utility Functions ====================

/**
 * Get color for health status
 */
export function getHealthStatusColor(status: HealthReport['health_status']): string {
  const colors: Record<HealthReport['health_status'], string> = {
    healthy: 'bg-green-500',
    degraded: 'bg-orange-500',
    critical: 'bg-red-500',
    unknown: 'bg-gray-500',
  };
  return colors[status] || 'bg-gray-500';
}

/**
 * Get gradient color based on health score
 */
export function getHealthGradient(healthReport: HealthReport | undefined): string {
  if (!healthReport) return 'bg-gray-200';
  
  const score = calculateHealthScore(healthReport);
  if (score >= 0.8) return 'bg-green-200';
  if (score >= 0.6) return 'bg-yellow-200';
  if (score >= 0.4) return 'bg-orange-200';
  return 'bg-red-200';
}

/**
 * Calculate health score from report
 */
export function calculateHealthScore(report: HealthReport): number {
  const { metrics_summary, recent_issues } = report;
  
  let score = 1.0;
  
  // Penalize based on metrics
  if (metrics_summary.error_rate) score -= metrics_summary.error_rate;
  if (metrics_summary.drift_score) score -= metrics_summary.drift_score * 0.5;
  if (metrics_summary.latency_ms && metrics_summary.latency_ms > 100) score -= 0.1;
  
  // Penalize for issues
  score -= recent_issues.length * 0.1;
  
  return Math.max(0, Math.min(1, score));
}

/**
 * Get recommendation label
 */
export function getRecommendationLabel(recommendation: 'promote' | 'demote' | 'keep' | 'retire'): string {
  const labels: Record<string, string> = {
    promote: 'Promote to Production',
    demote: 'Move to Staging',
    keep: 'Maintain Current Status',
    retire: 'Retire Model',
  };
  return labels[recommendation] || recommendation;
}

/**
 * Get recommendation color
 */
export function getRecommendationColor(recommendation: 'promote' | 'demote' | 'keep' | 'retire'): string {
  const colors: Record<string, string> = {
    promote: 'text-green-600',
    demote: 'text-orange-600',
    keep: 'text-blue-600',
    retire: 'text-red-600',
  };
  return colors[recommendation] || 'text-gray-600';
}

/**
 * Format duration from timestamp difference
 */
export function formatDurationSince(timestamp: string): string {
  const diff = Date.now() - new Date(timestamp).getTime();
  const minutes = Math.floor(diff / 60000);
  const hours = Math.floor(minutes / 60);
  const days = Math.floor(hours / 24);
  const weeks = Math.floor(days / 7);
  
  if (weeks > 0) return `${weeks}w ago`;
  if (days > 0) return `${days}d ago`;
  if (hours > 0) return `${hours}h ago`;
  if (minutes > 0) return `${minutes}m ago`;
  return 'just now';
}

/**
 * Format large numbers to abbreviated form
 */
export function formatNumber(value: number): string {
  if (value >= 1e9) return `${(value / 1e9).toFixed(1)}B`;
  if (value >= 1e6) return `${(value / 1e6).toFixed(1)}M`;
  if (value >= 1e3) return `${(value / 1e3).toFixed(1)}K`;
  return value.toString();
}

/**
 * Get status color for model status
 */
export function getModelStatusColor(status: ModelStatus): string {
  const colors: Record<ModelStatus, string> = {
    [ModelStatus.DRAFT]: 'bg-gray-200 text-gray-700',
    [ModelStatus.TRAINING]: 'bg-blue-200 text-blue-700',
    [ModelStatus.VALIDATING]: 'bg-orange-200 text-orange-700',
    [ModelStatus.STAGING]: 'bg-purple-200 text-purple-700',
    [ModelStatus.PRODUCTION]: 'bg-green-200 text-green-700',
    [ModelStatus.ARCHIVED]: 'bg-gray-200 text-gray-700',
    [ModelStatus.DEPRECATED]: 'bg-red-200 text-red-700',
    [ModelStatus.FAILED]: 'bg-red-200 text-red-700',
  };
  return colors[status] || 'bg-gray-200 text-gray-700';
}