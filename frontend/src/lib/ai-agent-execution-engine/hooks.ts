'use client';

import { useQuery, useMutation, useQueryClient } from '@/lib/shims/react-query';
import { aiAgentExecutionApi } from './api';
import {
  AiAgentExecution,
  ExecutionStatus,
  ExecutionTrigger,
  WorkerStatus,
} from './types';

// ============================================================================
// EXECUTION QUERIES
// ============================================================================

export function useExecutions(
  organizationId: string,
  filters: {
    status?: ExecutionStatus[];
    trigger?: ExecutionTrigger[];
    search?: string;
  } = {},
  pagination: { page?: number; limit?: number } = {},
) {
  return useQuery({
    queryKey: ['ai-execution-engine', 'executions', organizationId, filters, pagination],
    queryFn: () =>
      aiAgentExecutionApi.listExecutions(organizationId, {
        ...filters,
        page: pagination.page ?? 1,
        limit: pagination.limit ?? 50,
      }),
    placeholderData: (previous: any, current: any) => {
      if (previous?.data) {
        return {
          ...current,
          data: [...previous.data, ...current.data],
        };
      }
      return current;
    },
  });
}

export function useExecution(
  organizationId: string,
  executionId: string,
) {
  return useQuery({
    queryKey: ['ai-execution-engine', 'execution', organizationId, executionId],
    queryFn: () => aiAgentExecutionApi.getExecution(organizationId, executionId),
    enabled: !!organizationId && !!executionId,
  });
}

export function useExecutionTree(
  organizationId: string,
  executionId: string,
  deep = false,
) {
  return useQuery({
    queryKey: ['ai-execution-engine', 'execution-tree', organizationId, executionId, deep],
    queryFn: () => aiAgentExecutionApi.getExecutionTree(organizationId, executionId, deep),
    enabled: !!organizationId && !!executionId,
  });
}

// ============================================================================
// EXECUTION MUTATIONS
// ============================================================================

export function useExecuteExecution(organizationId: string) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (dto: Parameters<typeof aiAgentExecutionApi.executeExecution>[1]) =>
      aiAgentExecutionApi.executeExecution(organizationId, dto),
    onSuccess: () => {
      queryClient.invalidateQueries(['ai-execution-engine', 'executions', organizationId]);
    },
  });
}

export function useBatchExecute(organizationId: string) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (dto: Parameters<typeof aiAgentExecutionApi.batchExecute>[1]) =>
      aiAgentExecutionApi.batchExecute(organizationId, dto),
    onSuccess: () => {
      queryClient.invalidateQueries(['ai-execution-engine', 'executions', organizationId]);
    },
  });
}

export function useCancelExecution(organizationId: string) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (executionId: string) =>
      aiAgentExecutionApi.cancelExecution(organizationId, executionId),
    onSuccess: () => {
      queryClient.invalidateQueries(['ai-execution-engine', 'executions', organizationId]);
    },
  });
}

export function useRetryExecution(organizationId: string) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({ executionId, fromCheckpoint }: { executionId: string; fromCheckpoint?: boolean }) =>
      aiAgentExecutionApi.retryExecution(
        organizationId,
        executionId,
        fromCheckpoint !== undefined ? { fromCheckpoint } : undefined,
      ),
    onSuccess: () => {
      queryClient.invalidateQueries(['ai-execution-engine', 'executions', organizationId]);
    },
  });
}

export function useRescheduleExecution(organizationId: string) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({
      executionId,
      scheduledAt,
      timezone,
    }: {
      executionId: string;
      scheduledAt: Date;
      timezone?: string;
    }) => aiAgentExecutionApi.rescheduleExecution(organizationId, executionId, scheduledAt, timezone),
    onSuccess: () => {
      queryClient.invalidateQueries(['ai-execution-engine', 'executions', organizationId]);
    },
  });
}

export function useExecuteWorkflow(organizationId: string) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (dto: Parameters<typeof aiAgentExecutionApi.executeWorkflow>[1]) =>
      aiAgentExecutionApi.executeWorkflow(organizationId, dto),
    onSuccess: () => {
      queryClient.invalidateQueries(['ai-execution-engine', 'executions', organizationId]);
    },
  });
}

export function useBulkUpdateStatus(organizationId: string) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (updates: Parameters<typeof aiAgentExecutionApi.bulkUpdateStatus>[1]) =>
      aiAgentExecutionApi.bulkUpdateStatus(organizationId, updates),
    onSuccess: () => {
      queryClient.invalidateQueries(['ai-execution-engine', 'executions', organizationId]);
    },
  });
}

// ============================================================================
// CHECKPOINT MUTATIONS
// ============================================================================

export function useCreateCheckpoint(organizationId: string) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({
      executionId,
      state,
      description,
    }: {
      executionId: string;
      state: Record<string, any>;
      description?: string;
    }) =>
      aiAgentExecutionApi.createCheckpoint(organizationId, executionId, state, description),
    onSuccess: () => {
      queryClient.invalidateQueries(['ai-execution-engine', 'executions', organizationId]);
    },
  });
}

export function useResumeFromCheckpoint(organizationId: string) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({
      executionId,
      checkpointId,
    }: {
      executionId: string;
      checkpointId: string;
    }) => aiAgentExecutionApi.resumeFromCheckpoint(organizationId, executionId, checkpointId),
    onSuccess: () => {
      queryClient.invalidateQueries(['ai-execution-engine', 'executions', organizationId]);
    },
  });
}

// ============================================================================
// MONITORING QUERIES
// ============================================================================

export function useHealthReport(organizationId: string) {
  return useQuery({
    queryKey: ['ai-execution-engine', 'health', organizationId],
    queryFn: () => aiAgentExecutionApi.getHealthReport(organizationId),
    refetchInterval: 30000, // Refresh every 30 seconds
  });
}

export function useSystemDashboard(organizationId: string) {
  return useQuery({
    queryKey: ['ai-execution-engine', 'dashboard', organizationId],
    queryFn: () => aiAgentExecutionApi.getDashboard(organizationId),
    refetchInterval: 60000, // Refresh every minute
  });
}

export function useAnomalies(organizationId: string) {
  return useQuery({
    queryKey: ['ai-execution-engine', 'anomalies', organizationId],
    queryFn: () => aiAgentExecutionApi.detectAnomalies(organizationId),
    refetchInterval: 60000,
  });
}

export function useQueueStats(organizationId: string) {
  return useQuery({
    queryKey: ['ai-execution-engine', 'queues', organizationId],
    queryFn: () => aiAgentExecutionApi.getQueueStats(organizationId),
    refetchInterval: 30000,
  });
}

// ============================================================================
// WORKER POOL QUERIES
// ============================================================================

export function useWorkers(
  organizationId: string,
  filters?: { status?: WorkerStatus[]; region?: string; page?: number; limit?: number },
) {
  return useQuery({
    queryKey: ['ai-execution-engine', 'workers', organizationId, filters],
    queryFn: () => aiAgentExecutionApi.listWorkers(organizationId, filters),
  });
}

export function usePoolStats(organizationId?: string) {
  return useQuery({
    queryKey: ['ai-execution-engine', 'pool-stats', organizationId],
    queryFn: () => aiAgentExecutionApi.getPoolStats(organizationId),
  });
}

// ============================================================================
// WORKER MUTATIONS
// ============================================================================

export function useRegisterWorker(organizationId: string) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (registration: Parameters<typeof aiAgentExecutionApi.registerWorker>[1]) =>
      aiAgentExecutionApi.registerWorker(organizationId, registration),
    onSuccess: () => {
      queryClient.invalidateQueries(['ai-execution-engine', 'workers', organizationId]);
    },
  });
}