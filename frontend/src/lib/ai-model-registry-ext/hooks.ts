import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import {
  createMonitoringConfig,
  getMonitoringConfig,
  updateMonitoringConfig,
  deleteMonitoringConfig,
  recordPerformanceSnapshot,
  getPerformanceHistory,
  createRetrainingJob,
  getRetrainingJob,
  listRetrainingJobs,
  updateRetrainingJob,
  cancelRetrainingJob,
  createAutoRetrainPolicy,
  createGovernanceRequirements,
  createComplianceAudit,
  logModelAccess,
  recordModelCost,
  getCostReport,
  createCostOptimizationRecommendation,
  listCostOptimizationRecommendations,
  createPricingTier,
} from './api';

import {
  ModelMonitoringConfig,
  ModelPerformanceSnapshot,
  CreateMonitoringConfigDto,
  UpdateMonitoringConfigDto,
  ModelRetrainingJob,
  CreateRetrainingJobDto,
  UpdateRetrainingJobDto,
  ModelAutoRetrainPolicy,
  CreateComplianceAuditDto,
  ModelCost,
  CreateModelCostDto,
  CostOptimizationRecommendation,
  CreateCostOptimizationRecommendationDto,
  CostReportQueryDto,
} from './types';

// Monitoring Hooks
export const useMonitoringConfig = (modelId: string, enabled: boolean = true) => {
  return useQuery({
    queryKey: ['monitoring-config', modelId],
    queryFn: () => getMonitoringConfig(modelId),
    enabled,
    staleTime: 5 * 60 * 1000, // 5 minutes
  });
};

export const useCreateMonitoringConfig = () => {
  const queryClient = useQueryClient();
  return useMutation(
    ({ modelId, config }: { modelId: string; config: CreateMonitoringConfigDto }) =>
      createMonitoringConfig(modelId, config),
    {
      onSuccess: (_, variables) => {
        queryClient.invalidateQueries(['monitoring-config', variables.modelId]);
      },
    },
  );
};

export const useUpdateMonitoringConfig = () => {
  const queryClient = useQueryClient();
  return useMutation(
    ({ modelId, config }: { modelId: string; config: UpdateMonitoringConfigDto }) =>
      updateMonitoringConfig(modelId, config),
    {
      onSuccess: (_, variables) => {
        queryClient.invalidateQueries(['monitoring-config', variables.modelId]);
      },
    }
  );
};

export const useDeleteMonitoringConfig = () => {
  const queryClient = useQueryClient();
  return useMutation(deleteMonitoringConfig, {
    onSuccess: (_, modelId) => {
      queryClient.invalidateQueries(['monitoring-config', modelId]);
    },
  });
};

export const usePerformanceHistory = (modelId: string) =>
  useQuery({
    queryKey: ['performance-history', modelId],
    queryFn: (context) => getPerformanceHistory(modelId, context.queryKey[1] as any),
  });

export const useRecordPerformanceSnapshot = () => {
  const queryClient = useQueryClient();
  return useMutation(
    ({
      modelId,
      snapshot,
    }: {
      modelId: string;
      snapshot: Omit<ModelPerformanceSnapshot, 'id' | 'created_at' | 'model_id'>;
    }) => recordPerformanceSnapshot(modelId, snapshot),
    {
      onSuccess: (_, variables) => {
        queryClient.invalidateQueries(['performance-history', variables.modelId]);
      },
    },
  );
};

// Retraining Hooks
export const useRetrainingJobs = (filters?: Record<string, any>) =>
  useQuery({
    queryKey: ['retraining-jobs', filters],
    queryFn: () => listRetrainingJobs(filters),
    staleTime: 30 * 1000,
  });

export const useRetrainingJob = (jobId: string) =>
  useQuery({
    queryKey: ['retraining-job', jobId],
    queryFn: () => getRetrainingJob(jobId),
    enabled: !!jobId,
  });

export const useCreateRetrainingJob = () => {
  const queryClient = useQueryClient();
  return useMutation(createRetrainingJob, {
    onSuccess: () => {
      queryClient.invalidateQueries(['retraining-jobs']);
    },
  });
};

export const useUpdateRetrainingJob = () => {
  const queryClient = useQueryClient();
  return useMutation(
    ({ jobId, update }: { jobId: string; update: UpdateRetrainingJobDto }) =>
      updateRetrainingJob(jobId, update),
    {
      onSuccess: (_, variables) => {
        queryClient.invalidateQueries(['retraining-job', variables.jobId]);
        queryClient.invalidateQueries(['retraining-jobs']);
      },
    }
  );
};

export const useCancelRetrainingJob = () => {
  const queryClient = useQueryClient();
  return useMutation(cancelRetrainingJob, {
    onSuccess: () => {
      queryClient.invalidateQueries(['retraining-jobs']);
    },
  });
};

export const useAutoRetrainPolicy = (modelId: string) =>
  useQuery({
    queryKey: ['auto-retrain-policy', modelId],
    queryFn: () =>
      fetch(`/api/v1/private/ai-model-registry-ext/models/${modelId}/auto-retrain-policy`).then((res) =>
        res.json()
      ),
    enabled: !!modelId,
  });

// Governance Hooks
export const useComplianceAudits = (modelId: string) =>
  useQuery({
    queryKey: ['compliance-audits', modelId],
    queryFn: () =>
      fetch(`/api/v1/private/ai-model-registry-ext/models/${modelId}/compliance-audits`).then((res) =>
        res.json()
      ),
    enabled: !!modelId,
  });

export const useCreateComplianceAudit = () => {
  const queryClient = useQueryClient();
  return useMutation(
    ({ modelId, audit }: { modelId: string; audit: CreateComplianceAuditDto }) =>
      createComplianceAudit(modelId, audit),
    {
      onSuccess: (_, variables) => {
        queryClient.invalidateQueries(['compliance-audits', variables.modelId]);
      },
    }
  );
};

// Cost Hooks
export const useCostReport = (query: CostReportQueryDto) =>
  useQuery({
    queryKey: ['cost-report', query],
    queryFn: () => getCostReport(query),
    staleTime: 5 * 60 * 1000,
  });

export const useCostRecommendations = (filters?: Record<string, any>) =>
  useQuery({
    queryKey: ['cost-recommendations', filters],
    queryFn: () => listCostOptimizationRecommendations(filters),
    staleTime: 30 * 1000,
  });

export const useCreateCostOptimizationRecommendation = () => {
  const queryClient = useQueryClient();
  return useMutation(createCostOptimizationRecommendation, {
    onSuccess: () => {
      queryClient.invalidateQueries(['cost-recommendations']);
    },
  });
};