/**
 * Enhanced AI Model Registry Frontend API Client
 * Industry-Grade Production Implementation
 * 
 * Provides advanced API functions for:
 * - Enhanced model creation with business context
 * - Model health monitoring and reporting
 * - Advanced deployment configuration
 * - Cross-model comparison and analysis
 * - Bulk operations
 * - Model experimentation
 * - Cost optimization
 */

import { apiClient } from '@/lib/api-client';
import {
  Model,
  ModelSummary,
  CreateModelDto,
  UpdateModelDto,
  ModelDeployment,
  ModelStatus,
  ModelType,
  ModelFramework,
  DeploymentTarget,
  DeploymentStrategy,
  MetricType,
  MetricAggregation,
  ArtifactType,
  ArtifactStorage,
  ExperimentType,
  LineageType,
  LineageRelation,
  ModelVisibility,
} from './types';

// Enhanced types
export interface HealthReport {
  model_id: string;
  health_status: 'healthy' | 'degraded' | 'critical' | 'unknown';
  last_checked: string;
  metrics_summary: {
    accuracy?: number;
    latency_ms?: number;
    throughput?: number;
    error_rate?: number;
    drift_score?: number;
    data_quality?: number;
  };
  recent_issues: Array<{
    type: string;
    severity: 'low' | 'medium' | 'high' | 'critical';
    timestamp: string;
    message: string;
  }>;
  recommendations: string[];
  next_check_due: string;
}

export interface ModelComparison {
  models: Array<{
    id: string;
    name: string;
    type: ModelType;
    metrics_comparison: Record<string, {
      current: number;
      baseline?: number;
      trend?: 'improving' | 'declining' | 'stable';
      confidence?: number;
    }>;
    recommendation: 'promote' | 'demote' | 'keep' | 'retire';
  }>;
  summary: {
    best_performing: string;
    slowest: string;
    most_cost_effective: string;
  };
}

export interface DeploymentConfig {
  target: DeploymentTarget;
  region?: string;
  instance_type?: string;
  min_replicas?: number;
  max_replicas?: number;
  autoscale_metrics?: Array<{
    type: 'cpu' | 'memory' | 'custom';
    target_value: number;
  }>;
  scaling_policy?: 'cpu' | 'memory' | 'requests_per_second' | 'custom';
  resource_requirements?: {
    cpu?: string;
    memory?: string;
    gpu?: number;
  };
  network_config?: {
    vpc_id?: string;
    subnet_ids?: string[];
    security_groups?: string[];
  };
  cost_optimization?: {
    spot_instances?: boolean;
    reserved_instances?: boolean;
    auto_stop_idle?: boolean;
    idle_timeout_minutes?: number;
  };
}

export interface ExperimentConfig {
  name: string;
  description?: string;
  search_space?: Record<string, any>;
  algorithm?: string;
  algorithm_config?: Record<string, any>;
  max_trials?: number;
  max_duration_hours?: number;
  early_stopping?: {
    enabled: boolean;
    metric?: string;
    patience?: number;
  };
  resource_budget?: {
    cpu_hours?: number;
    gpu_hours?: number;
    memory_gb_hours?: number;
  };
}

export interface CostOptimizationSuggestion {
  model_id: string;
  model_name: string;
  status: ModelStatus;
  deployment_count: number;
  suggestions: string[];
}

// ==================== Enhanced Model Operations ====================

/**
 * Create an enhanced model with business context and requirements
 */
export async function createEnhancedModel(dto: EnhancedCreateModelDto): Promise<Model> {
  return apiClient.post('/api/v1/ai-model-registry-enhanced/models', dto);
}

/**
 * List models with enhanced filtering options
 */
export async function listEnhancedModels(filters: EnhancedModelListFilters = {}): Promise<{ models: Model[]; total: number }> {
  const params = new URLSearchParams();
  Object.entries(filters).forEach(([key, value]) => {
    if (value !== undefined && value !== null) {
      if (Array.isArray(value)) {
        value.forEach(v => params.append(key, String(v)));
      } else {
        params.set(key, String(value));
      }
    }
  });
  return apiClient.get(`/api/v1/ai-model-registry-enhanced/models?${params.toString()}`);
}

/**
 * Get comprehensive model health report
 */
export async function getModelHealth(modelId: string): Promise<HealthReport> {
  return apiClient.get(`/api/v1/ai-model-registry-enhanced/models/${modelId}/health`);
}

/**
 * Get health reports for all models in organization
 */
export async function getAllModelHealth(): Promise<HealthReport[]> {
  return apiClient.get('/api/v1/ai-model-registry-enhanced/models/health/all');
}

/**
 * Deploy model with advanced configuration
 */
export async function deployWithConfig(
  modelId: string,
  config: DeploymentConfig,
): Promise<ModelDeployment> {
  return apiClient.post(`/api/v1/ai-model-registry-enhanced/models/${modelId}/deploy-with-config`, config);
}

// ==================== Model Comparison Operations ====================

/**
 * Compare multiple models across metrics
 */
export async function compareModels(params: {
  modelIds: string[];
  metrics?: string[];
  timeframe?: '24h' | '7d' | '30d';
}): Promise<ModelComparison> {
  return apiClient.post('/api/v1/ai-model-registry-enhanced/models/compare', params);
}

// ==================== Bulk Operations ====================

/**
 * Bulk promote models to specified status
 */
export async function bulkPromoteModels(params: {
  modelIds: string[];
  targetStatus?: ModelStatus;
}): Promise<{
  promoted: string[];
  skipped: Array<{ id: string; reason: string }>;
  errors: Array<{ id: string; error: string }>;
}> {
  return apiClient.patch('/api/v1/ai-model-registry-enhanced/models/bulk-promote', params);
}

// ==================== Experimentation Operations ====================

/**
 * Create a model experiment
 */
export async function createExperiment(params: {
  modelId: string;
  type: 'hyperparameter_tuning' | 'architecture_search' | 'feature_engineering' | 'ensemble' | 'distillation';
  name: string;
  description?: string;
  configuration?: ExperimentConfig;
}): Promise<any> {
  return apiClient.post(`/api/v1/ai-model-registry-enhanced/models/${params.modelId}/experiments`, {
    type: params.type,
    name: params.name,
    description: params.description,
    configuration: params.configuration,
  });
}

// ==================== Lineage Operations ====================

/**
 * Get complete model lineage graph with depth control
 */
export async function getFullLineage(params: {
  modelId: string;
  depth?: number;
  includeMetrics?: boolean;
}): Promise<any> {
  const queryParams = new URLSearchParams();
  if (params.depth) queryParams.set('depth', String(params.depth));
  if (params.includeMetrics) queryParams.set('includeMetrics', String(params.includeMetrics));
  
  return apiClient.get(`/api/v1/ai-model-registry-enhanced/models/${params.modelId}/lineage/full?${queryParams.toString()}`);
}

// ==================== Cost Optimization ====================

/**
 * Get cost optimization suggestions for all models
 */
export async function getCostOptimizationSuggestions(): Promise<CostOptimizationSuggestion[]> {
  return apiClient.get('/api/v1/ai-model-registry-enhanced/models/cost-optimization-suggestions');
}

// ==================== Model Retirement ====================

/**
 * Initiate model retirement process
 */
export async function retireModel(params: {
  modelId: string;
  reason?: string;
  archiveAtEndpoints?: boolean;
}): Promise<{ message: string; model_id: string; status: string }> {
  return apiClient.post(`/api/v1/ai-model-registry-enhanced/models/${params.modelId}/retire`, {
    reason: params.reason,
    archive_at_endpoints: params.archiveAtEndpoints,
  });
}

// ==================== Model Import/Export ====================

/**
 * Export model with all artifacts and lineage
 */
export async function exportModel(modelId: string): Promise<{
  model_id: string;
  export_package: {
    includes: string[];
    format: string;
    generated_by: string;
    generated_at: string;
  };
}> {
  return apiClient.post(`/api/v1/ai-model-registry-enhanced/models/${modelId}/export`, {});
}

/**
 * Import model from external source
 */
export async function importModel(params: {
  modelData: any;
  sourceSystem: string;
  mapping?: Record<string, string>;
}): Promise<any> {
  return apiClient.post('/api/v1/ai-model-registry-enhanced/models/import', {
    ...params,
  });
}

// ==================== Enhanced Type Definitions ====================

export interface EnhancedCreateModelDto {
  name: string;
  description?: string;
  type: ModelType;
  framework: ModelFramework;
  framework_version?: string;
  visibility?: ModelVisibility;
  tags?: string[];
  metadata?: any;
  documentation?: any;
  governance?: any;
  
  // Enhanced fields
  use_case?: string; // e.g., 'procurement', 'pricing', 'demand_forecasting'
  business_impact?: 'low' | 'medium' | 'high' | 'critical';
  sla_requirements?: {
    max_latency_ms?: number;
    availability_target?: number;
    accuracy_threshold?: number;
  };
  cost_structure?: {
    estimated_monthly_cost?: number;
    billing_model?: 'pay_per_use' | 'subscription' | 'reserved';
    cost_center?: string;
  };
  security_profile?: {
    data_classification?: 'public' | 'internal' | 'confidential' | 'restricted';
    encryption_required?: boolean;
    pii_handling?: boolean;
  };
  performance_targets?: {
    target_accuracy?: number;
    target_latency_ms?: number;
    target_throughput?: number;
  };
  explainability_config?: {
    required?: boolean;
    methods?: ('shap' | 'lime' | 'attention' | 'embedded')[];
  };
  fairness_config?: {
    required?: boolean;
    protected_attributes?: string[];
    fairness_threshold?: number;
  };
  integration_targets?: {
    module?: string;
    api_endpoint?: string;
    expected_frequency?: string;
  }[];
}

export interface EnhancedModelListFilters {
  status?: ModelStatus | 'all';
  type?: ModelType;
  framework?: ModelFramework;
  visibility?: ModelVisibility;
  created_by?: string;
  tags?: string[];
  search?: string;
  use_case?: string;
  business_impact?: 'low' | 'medium' | 'high' | 'critical';
  has_drift_issues?: boolean;
  needs_attention?: boolean;
  page?: number;
  limit?: number;
  sortBy?: 'created_at' | 'updated_at' | 'name' | 'version_count' | 'deployment_count' | 'last_monitored_at';
  sortOrder?: 'ASC' | 'DESC';
}

// ==================== Utility Functions ====================

/**
 * Get color for health status
 */
export function getHealthStatusColor(status: HealthReport['health_status']): string {
  const colors: Record<HealthReport['health_status'], string> = {
    healthy: 'green',
    degraded: 'orange',
    critical: 'red',
    unknown: 'gray',
  };
  return colors[status] || 'gray';
}

/**
 * Format duration from timestamp difference
 */
export function formatDurationSince(timestamp: string): string {
  const diff = Date.now() - new Date(timestamp).getTime();
  const minutes = Math.floor(diff / 60000);
  const hours = Math.floor(minutes / 60);
  const days = Math.floor(hours / 24);
  
  if (days > 0) return `${days}d ago`;
  if (hours > 0) return `${hours}h ago`;
  if (minutes > 0) return `${minutes}m ago`;
  return 'just now';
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

export default {
  createEnhancedModel,
  listEnhancedModels,
  getModelHealth,
  getAllModelHealth,
  deployWithConfig,
  compareModels,
  bulkPromoteModels,
  createExperiment,
  getFullLineage,
  getCostOptimizationSuggestions,
  retireModel,
  exportModel,
  importModel,
  getHealthStatusColor,
  formatDurationSince,
  getRecommendationLabel,
};