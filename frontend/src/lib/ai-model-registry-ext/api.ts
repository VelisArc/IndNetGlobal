import { apiClient } from '@/lib/api-client';
import {
  ModelMonitoringConfig,
  ModelPerformanceSnapshot,
  CreateMonitoringConfigDto,
  UpdateMonitoringConfigDto,
  ModelRetrainingJob,
  CreateRetrainingJobDto,
  UpdateRetrainingJobDto,
  ModelAutoRetrainPolicy,
  CreateAutoRetrainPolicyDto,
  ModelGovernanceRequirement,
  ModelComplianceAudit,
  CreateComplianceAuditDto,
  ModelCost,
  CreateModelCostDto,
  CostOptimizationRecommendation,
  CreateCostOptimizationRecommendationDto,
  ModelPricingTier,
  CostReportQueryDto,
} from './types';

// Monitoring API
export const createMonitoringConfig = (
  modelId: string,
  config: CreateMonitoringConfigDto,
) => apiClient.post<ModelMonitoringConfig>(`/api/v1/private/ai-model-registry-ext/models/${modelId}/monitoring`, config);

export const getMonitoringConfig = (modelId: string) =>
  apiClient.get<ModelMonitoringConfig>(`/api/v1/private/ai-model-registry-ext/models/${modelId}/monitoring`);

export const updateMonitoringConfig = (modelId: string, config: UpdateMonitoringConfigDto) =>
  apiClient.patch<ModelMonitoringConfig>(`/api/v1/private/ai-model-registry-ext/models/${modelId}/monitoring`, config);

export const deleteMonitoringConfig = (modelId: string) =>
  apiClient.delete(`/api/v1/private/ai-model-registry-ext/models/${modelId}/monitoring`);

export const recordPerformanceSnapshot = (modelId: string, snapshot: Omit<ModelPerformanceSnapshot, 'id' | 'created_at' | 'model_id'>) =>
  apiClient.post<ModelPerformanceSnapshot>(`/api/v1/private/ai-model-registry-ext/models/${modelId}/performance-snapshots`, snapshot);

export const getPerformanceHistory = (modelId: string, options: { limit?: number; from?: string; to?: string }) =>
  apiClient.get<ModelPerformanceSnapshot[]>(
    `/api/v1/private/ai-model-registry-ext/models/${modelId}/performance-snapshots`,
    { params: options }
  );

// Retraining API
export const createRetrainingJob = (job: CreateRetrainingJobDto) =>
  apiClient.post<ModelRetrainingJob>('/api/v1/private/ai-model-registry-ext/retraining-jobs', job);

export const getRetrainingJob = (jobId: string) =>
  apiClient.get<ModelRetrainingJob>(`/api/v1/private/ai-model-registry-ext/retraining-jobs/${jobId}`);

export const listRetrainingJobs = (filters?: Record<string, any>) =>
  apiClient.get<{ jobs: ModelRetrainingJob[]; total: number }>(
    '/api/v1/private/ai-model-registry-ext/retraining-jobs',
    { params: filters }
  );

export const updateRetrainingJob = (jobId: string, update: UpdateRetrainingJobDto) =>
  apiClient.put<ModelRetrainingJob>(`/api/v1/private/ai-model-registry-ext/retraining-jobs/${jobId}`, update);

export const cancelRetrainingJob = (jobId: string) =>
  apiClient.delete<{ cancelled: boolean }>(`/api/v1/private/ai-model-registry-ext/retraining-jobs/${jobId}`);

export const createAutoRetrainPolicy = (modelId: string, policy: CreateAutoRetrainPolicyDto) =>
  apiClient.post<ModelAutoRetrainPolicy>(`/api/v1/private/ai-model-registry-ext/models/${modelId}/auto-retrain-policy`, policy);

// Governance API
export const createGovernanceRequirements = (modelId: string, requirements: Omit<ModelGovernanceRequirement, 'created_at' | 'updated_at' | 'model_id'>) =>
  apiClient.post<ModelGovernanceRequirement>(`/api/v1/private/ai-model-registry-ext/models/${modelId}/governance`, requirements);

export const createComplianceAudit = (modelId: string, audit: CreateComplianceAuditDto) =>
  apiClient.post<ModelComplianceAudit>(`/api/v1/private/ai-model-registry-ext/models/${modelId}/compliance-audit`, audit);

export const logModelAccess = (log: Omit<ModelAccessLog, 'id' | 'created_at' | 'model_id' | 'user_id'> & { model_id: string }) =>
  apiClient.post<ModelAccessLog>('/api/v1/private/ai-model-registry-ext/access-logs', log);

// Cost API
export const recordModelCost = (cost: CreateModelCostDto) =>
  apiClient.post<ModelCost>('/api/v1/private/ai-model-registry-ext/costs', cost);

export const getCostReport = (query: CostReportQueryDto) =>
  apiClient.get<{
    total_cost_usd: number;
    costs_by_type: Record<string, number>;
    costs_by_model: Array<{ model_id: string; model_name: string; total_cost_usd: number }>;
    period: { start: string; end: string };
    breakdown: ModelCost[];
  }>('/api/v1/private/ai-model-registry-ext/costs/report', { params: query });

export const createCostOptimizationRecommendation = (
  recommendation: CreateCostOptimizationRecommendationDto,
) =>
  apiClient.post<CostOptimizationRecommendation>('/api/v1/private/ai-model-registry-ext/cost-recommendations', recommendation);

export const listCostOptimizationRecommendations = (filters?: Record<string, any>) =>
  apiClient.get<{ recommendations: CostOptimizationRecommendation[]; total: number }>(
    '/api/v1/private/ai-model-registry-ext/cost-recommendations',
    { params: filters }
  );

export const createPricingTier = (modelId: string, tier: Omit<ModelPricingTier, 'model_id' | 'created_at' | 'updated_at'>) =>
  apiClient.post<ModelPricingTier>(`/api/v1/private/ai-model-registry-ext/models/${modelId}/pricing-tiers`, tier);

// Import ModelAccessLog type
import { ModelAccessLog } from './types';