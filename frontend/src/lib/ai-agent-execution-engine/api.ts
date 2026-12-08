import { apiClient } from '@/lib/api-client';
import {
  AiAgentExecution,
  ExecutionStatus,
  ExecutionTrigger,
  ExecuteExecutionDto,
  BatchExecuteDto,
  ExecuteWorkflowDto,
  BulkStatusUpdateDto,
  CheckpointInfo,
  ExecutionTreeResponse,
  PaginatedExecutions,
  BulkUpdateResult,
  SystemMetrics,
  HealthReport,
  Anomaly,
  WorkerNode,
  ResourcePool,
  TaskQueue,
  WorkerStatus,
} from './types';

export const aiAgentExecutionApi = {
  // ========================================
  // EXECUTION ENDPOINTS
  // ========================================

  /**
   * Execute an AI agent
   */
  async executeExecution(
    organizationId: string,
    dto: ExecuteExecutionDto,
  ): Promise<AiAgentExecution> {
    return apiClient.post(`/api/v1/ai-execution-engine/executions`, {
      ...dto,
      organization_id: organizationId,
    });
  },

  /**
   * Execute multiple AI agents in batch
   */
  async batchExecute(
    organizationId: string,
    dto: BatchExecuteDto,
  ): Promise<{ created: AiAgentExecution[]; failed: Array<{ index: number; error: string }> }> {
    return apiClient.post(`/api/v1/ai-execution-engine/executions/batch`, {
      installations: dto.installations,
      parallel: dto.parallel,
      stop_on_error: dto.stop_on_error,
      organization_id: organizationId,
    });
  },

  /**
   * Get execution details
   */
  async getExecution(
    organizationId: string,
    executionId: string,
  ): Promise<AiAgentExecution> {
    return apiClient.get(`/api/v1/ai-execution-engine/executions/${executionId}`, {
      params: { organizationId },
    });
  },

  /**
   * List executions with filters
   */
  async listExecutions(
    organizationId: string,
    filters: {
      status?: ExecutionStatus[];
      trigger?: ExecutionTrigger[];
      page?: number;
      limit?: number;
      search?: string;
      tags?: Record<string, string>;
    } = {},
  ): Promise<PaginatedExecutions> {
    const params = new URLSearchParams();
    if (filters.status?.length) params.set('status', filters.status.join(','));
    if (filters.trigger?.length) params.set('trigger', filters.trigger.join(','));
    if (filters.page) params.set('page', String(filters.page));
    if (filters.limit) params.set('limit', String(filters.limit));
    if (filters.search) params.set('search', filters.search);
    Object.entries(filters.tags || {}).forEach(([key, value]) => {
      params.set(`tags[${key}]`, value);
    });

    return apiClient.get(`/api/v1/ai-execution-engine/executions?${params.toString()}`, {
      params: { organizationId },
    });
  },

  /**
   * Cancel an execution
   */
  async cancelExecution(
    organizationId: string,
    executionId: string,
  ): Promise<AiAgentExecution> {
    return apiClient.post(`/api/v1/ai-execution-engine/executions/${executionId}/cancel`, {
      organizationId,
    });
  },

  /**
   * Retry a failed execution
   */
  async retryExecution(
    organizationId: string,
    executionId: string,
    options?: { fromCheckpoint?: boolean },
  ): Promise<AiAgentExecution> {
    const params = new URLSearchParams();
    if (options?.fromCheckpoint !== undefined) {
      params.set('fromCheckpoint', String(options.fromCheckpoint));
    }
    return apiClient.post(`/api/v1/ai-execution-engine/executions/${executionId}/retry?${params.toString()}`, {
      organizationId,
    });
  },

  /**
   * Reschedule an execution
   */
  async rescheduleExecution(
    organizationId: string,
    executionId: string,
    scheduledAt: Date,
    timezone?: string,
  ): Promise<AiAgentExecution> {
    return apiClient.put(`/api/v1/ai-execution-engine/executions/${executionId}/reschedule`, {
      scheduled_at: scheduledAt,
      timezone,
      organizationId,
    });
  },

  // ========================================
  // CHECKPOINT ENDPOINTS
  // ========================================

  /**
   * Create a checkpoint for an execution
   */
  async createCheckpoint(
    organizationId: string,
    executionId: string,
    state: Record<string, any>,
    description?: string,
  ): Promise<{ checkpoint_id: string; created_at: Date }> {
    return apiClient.post(`/api/v1/ai-execution-engine/executions/${executionId}/checkpoints`, {
      organizationId,
      state,
      description,
    });
  },

  /**
   * List checkpoints for an execution
   */
  async listCheckpoints(
    organizationId: string,
    executionId: string,
  ): Promise<CheckpointInfo[]> {
    return apiClient.get(`/api/v1/ai-execution-engine/executions/${executionId}/checkpoints`, {
      params: { organizationId },
    });
  },

  /**
   * Resume execution from a checkpoint
   */
  async resumeFromCheckpoint(
    organizationId: string,
    executionId: string,
    checkpointId: string,
  ): Promise<AiAgentExecution> {
    return apiClient.post(`/api/v1/ai-execution-engine/executions/${executionId}/resume`, {
      organizationId,
      checkpoint_id: checkpointId,
    });
  },

  // ========================================
  // WORKFLOW ENDPOINTS
  // ========================================

  /**
   * Execute a workflow
   */
  async executeWorkflow(
    organizationId: string,
    dto: ExecuteWorkflowDto,
  ): Promise<{ execution_id: string; status: string; message: string }> {
    return apiClient.post('/api/v1/ai-execution-engine/workflows', {
      ...dto,
      organizationId,
    });
  },

  // ========================================
  // EXECUTION TREE ENDPOINTS
  // ========================================

  /**
   * Get execution tree
   */
  async getExecutionTree(
    organizationId: string,
    executionId: string,
    deep?: boolean,
  ): Promise<ExecutionTreeResponse> {
    const params = deep ? new URLSearchParams({ deep: 'true' }) : '';
    return apiClient.get(`/api/v1/ai-execution-engine/executions/${executionId}/tree?${params}`, {
      params: { organizationId },
    });
  },

  // ========================================
  // BULK OPERATIONS
  // ========================================

  /**
   * Bulk update execution statuses
   */
  async bulkUpdateStatus(
    organizationId: string,
    updates: BulkStatusUpdateDto['updates'],
    userId?: string,
  ): Promise<BulkUpdateResult> {
    return apiClient.post('/api/v1/ai-execution-engine/executions/bulk-update', {
      updates,
      organizationId,
      userId,
    });
  },

  // ========================================
  // LOGGING ENDPOINTS
  // ========================================

  /**
   * Get execution logs
   */
  async getExecutionLogs(
    organizationId: string,
    executionId: string,
    level?: 'debug' | 'info' | 'warn' | 'error',
  ): Promise<import('./types').ExecutionLog[]> {
    const params = level ? new URLSearchParams({ level }) : '';
    return apiClient.get(`/api/v1/ai-execution-engine/executions/${executionId}/logs?${params}`, {
      params: { organizationId },
    });
  },

  // ========================================
  // METRICS ENDPOINTS
  // ========================================

  /**
   * Get execution metrics
   */
  async getExecutionMetrics(
    organizationId: string,
    executionId: string,
    metricTypes?: string[],
  ): Promise<import('./types').ExecutionMetric[]> {
    const params = metricTypes?.length
      ? new URLSearchParams({ metricTypes: metricTypes.join(',') })
      : '';
    return apiClient.get(`/api/v1/ai-execution-engine/executions/${executionId}/metrics?${params}`, {
      params: { organizationId },
    });
  },

  // ========================================
  // MONITORING ENDPOINTS
  // ========================================

  /**
   * Get system health report
   */
  async getHealthReport(organizationId: string): Promise<HealthReport> {
    return apiClient.get('/api/v1/ai-execution-engine/monitoring/health', {
      params: { organizationId },
    });
  },

  /**
   * Get system metrics dashboard
   */
  async getDashboard(organizationId: string): Promise<SystemMetrics> {
    return apiClient.get('/api/v1/ai-execution-engine/monitoring/dashboard', {
      params: { organizationId },
    });
  },

  /**
   * Detect system anomalies
   */
  async detectAnomalies(organizationId: string): Promise<{ anomalies: Anomaly[] }> {
    return apiClient.get('/api/v1/ai-execution-engine/monitoring/anomalies', {
      params: { organizationId },
    });
  },

  /**
   * Get queue statistics
   */
  async getQueueStats(organizationId: string): Promise<{
    total: number;
    pending: number;
    processing: number;
    delayed: number;
    by_type: Record<string, number>;
  }> {
    return apiClient.get('/api/v1/ai-execution-engine/monitoring/queues', {
      params: { organizationId },
    });
  },

  // ========================================
  // WORKER POOL ENDPOINTS
  // ========================================

  /**
   * List worker nodes
   */
  async listWorkers(
    organizationId: string,
    filters?: { status?: WorkerStatus[]; region?: string; page?: number; limit?: number },
  ): Promise<{ data: WorkerNode[]; total: number }> {
    const params = new URLSearchParams();
    if (filters?.status?.length) params.set('status', filters.status.join(','));
    if (filters?.region) params.set('region', filters.region);
    if (filters?.page) params.set('page', String(filters.page));
    if (filters?.limit) params.set('limit', String(filters.limit));

    return apiClient.get(`/api/v1/ai-execution-engine/workers?${params.toString()}`, {
      params: { organizationId },
    });
  },

  /**
   * Get worker pool statistics
   */
  async getPoolStats(organizationId?: string): Promise<{
    total: number;
    online: number;
    offline: number;
    busy: number;
    utilization: number;
    byRegion: Record<string, { total: number; online: number; busy: number }>;
  }> {
    return apiClient.get('/api/v1/ai-execution-engine/workers/stats', {
      params: { organizationId },
    });
  },

  /**
   * Register a new worker
   */
  async registerWorker(
    organizationId: string,
    registration: {
      name: string;
      region: string;
      capabilities: {
        cpu_cores: number;
        memory_gb: number;
        gpu?: { type: string; memory_gb: number };
        storage_gb: number;
        max_concurrent_executions: number;
        supported_languages: string[];
        runtime_versions: Record<string, string>;
      };
      network_info?: {
        ip_address?: string;
        public_ip?: string;
        port?: number;
        protocol?: string;
      };
    },
  ): Promise<WorkerNode> {
    return apiClient.post('/api/v1/ai-execution-engine/workers', {
      organizationId,
      ...registration,
    });
  },

  /**
   * Update worker heartbeat
   */
  async updateHeartbeat(
    organizationId: string,
    workerId: string,
    metrics?: {
      cpu_percent?: number;
      memory_percent?: number;
      storage_percent?: number;
      active_executions?: number;
      pending_tasks?: number;
    },
  ): Promise<WorkerNode> {
    return apiClient.post(`/api/v1/ai-execution-engine/workers/${workerId}/heartbeat`, {
      organizationId,
      metrics,
    });
  },

  /**
   * Unregister/decommission a worker
   */
  async unregisterWorker(organizationId: string, workerId: string): Promise<void> {
    return apiClient.delete(`/api/v1/ai-execution-engine/workers/${workerId}`, {
      params: { organizationId },
    });
  },

  // ========================================
  // RESOURCE POOL ENDPOINTS
  // ========================================

  /**
   * List resource pools
   */
  async listPools(
    organizationId: string,
    filters?: { region?: string; pool_type?: string; is_active?: boolean },
  ): Promise<{ data: ResourcePool[]; total: number }> {
    const params = new URLSearchParams();
    if (filters?.region) params.set('region', filters.region);
    if (filters?.pool_type) params.set('pool_type', filters.pool_type);
    if (filters?.is_active !== undefined) params.set('is_active', String(filters.is_active));

    return apiClient.get(`/api/v1/ai-execution-engine/pools?${params.toString()}`, {
      params: { organizationId },
    });
  },

  /**
   * Get a specific resource pool
   */
  async getPool(organizationId: string, poolId: string): Promise<ResourcePool> {
    return apiClient.get(`/api/v1/ai-execution-engine/pools/${poolId}`, {
      params: { organizationId },
    });
  },

  // ========================================
  // ANALYTICS ENDPOINTS
  // ========================================

  /**
   * Get execution summary
   */
  async getExecutionSummary(
    organizationId: string,
    periodDays: number = 30,
  ): Promise<{
    total_executions: number;
    completed: number;
    failed: number;
    cancelled: number;
    running: number;
    success_rate: number;
    avg_duration_seconds: number;
    total_cost_usd: number;
    by_trigger: Record<string, number>;
    by_status: Record<string, number>;
  }> {
    return apiClient.get(`/api/v1/execution-analytics/summary?periodDays=${periodDays}`, {
      params: { organizationId },
    });
  },

  /**
   * Get cost analysis
   */
  async getCostAnalysis(
    organizationId: string,
    periodDays: number = 30,
  ): Promise<{
    total_cost_usd: number;
    avg_cost_per_execution: number;
    cost_by_status: Record<string, number>;
    cost_by_trigger: Record<string, number>;
    daily_costs: Array<{ date: string; cost: number }>;
  }> {
    return apiClient.get(`/api/v1/execution-analytics/costs?periodDays=${periodDays}`, {
      params: { organizationId },
    });
  },

  /**
   * Get performance insights
   */
  async getPerformanceInsights(
    organizationId: string,
    periodDays: number = 30,
  ): Promise<{
    avg_cpu_time_ms: number;
    avg_memory_mb: number;
    avg_network_in_bytes: number;
    avg_network_out_bytes: number;
    total_computes: number;
    efficiency_score: number;
  }> {
    return apiClient.get(`/api/v1/execution-analytics/performance/insights?periodDays=${periodDays}`, {
      params: { organizationId },
    });
  },

  /**
   * Get execution trend
   */
  async getExecutionTrend(
    organizationId: string,
    periodDays: number = 30,
  ): Promise<Array<{ date: string; count: number; completed: number; failed: number }>> {
    return apiClient.get(`/api/v1/execution-analytics/executions/metrics/trends?days=${periodDays}`, {
      params: { organizationId },
    });
  },

  /**
   * Get top executions by metric
   */
  async getTopExecutions(
    organizationId: string,
    metric: 'duration' | 'cost' | 'error_count' = 'duration',
    limit: number = 10,
    periodDays: number = 30,
  ): Promise<AiAgentExecution[]> {
    const period = periodDays <= 1 ? '24h' : periodDays <= 7 ? '7d' : periodDays <= 30 ? '30d' : 'all';
    return apiClient.get(
      `/api/v1/execution-analytics/executions/metrics/top?metric=${metric}&limit=${limit}&period=${period}`,
      { params: { organizationId } },
    );
  },

  /**
   * Generate insights report with recommendations
   */
  async getInsights(
    organizationId: string,
    periodDays: number = 30,
  ): Promise<{
    summary: any;
    cost: any;
    performance: any;
    recommendations: string[];
  }> {
    return apiClient.get(`/api/v1/execution-analytics/insights?periodDays=${periodDays}`, {
      params: { organizationId },
    });
  },

  /**
   * Get resource utilization statistics
   */
  async getResourceUtilization(organizationId: string): Promise<{
    total_workers: number;
    online_workers: number;
    avg_cpu_utilization: number;
    avg_memory_utilization: number;
    worker_types: Record<string, number>;
  }> {
    return apiClient.get('/api/v1/execution-analytics/resources/utilization', {
      params: { organizationId },
    });
  },

  // ========================================
  // ENUM HELPERS
  // ========================================

  getExecutionStatuses(): { value: ExecutionStatus; label: string; color: string }[] {
    return [
      { value: ExecutionStatus.PENDING, label: 'Pending', color: 'gray' },
      { value: ExecutionStatus.QUEUED, label: 'Queued', color: 'blue' },
      { value: ExecutionStatus.RUNNING, label: 'Running', color: 'green' },
      { value: ExecutionStatus.COMPLETED, label: 'Completed', color: 'green' },
      { value: ExecutionStatus.FAILED, label: 'Failed', color: 'red' },
      { value: ExecutionStatus.CANCELLED, label: 'Cancelled', color: 'orange' },
      { value: ExecutionStatus.TIMEOUT, label: 'Timeout', color: 'red' },
      { value: ExecutionStatus.RETRYING, label: 'Retrying', color: 'blue' },
      { value: ExecutionStatus.PAUSED, label: 'Paused', color: 'yellow' },
    ];
  },

  getExecutionTriggers(): { value: ExecutionTrigger; label: string }[] {
    return [
      { value: ExecutionTrigger.MANUAL, label: 'Manual' },
      { value: ExecutionTrigger.SCHEDULED, label: 'Scheduled' },
      { value: ExecutionTrigger.WEBHOOK, label: 'Webhook' },
      { value: ExecutionTrigger.API, label: 'API' },
      { value: ExecutionTrigger.AUTOMATION, label: 'Automation' },
      { value: ExecutionTrigger.EVENT, label: 'Event' },
      { value: ExecutionTrigger.BATCH, label: 'Batch' },
      { value: ExecutionTrigger.WORKFLOW, label: 'Workflow' },
      { value: ExecutionTrigger.PIPELINE, label: 'Pipeline' },
      { value: ExecutionTrigger.CI_CD, label: 'CI/CD' },
    ];
  },

  getWorkerStatuses(): { value: WorkerStatus; label: string; color: string }[] {
    return [
      { value: WorkerStatus.ONLINE, label: 'Online', color: 'green' },
      { value: WorkerStatus.OFFLINE, label: 'Offline', color: 'gray' },
      { value: WorkerStatus.BUSY, label: 'Busy', color: 'orange' },
      { value: WorkerStatus.MAINTENANCE, label: 'Maintenance', color: 'blue' },
      { value: WorkerStatus.ERROR, label: 'Error', color: 'red' },
      { value: WorkerStatus.SHUTTING_DOWN, label: 'Shutting Down', color: 'gray' },
    ];
  },

  getAnomalyTypes(): { value: string; label: string; severity: string }[] {
    return [
      { value: 'high_error_rate', label: 'High Error Rate', severity: 'high' },
      { value: 'slow_executions', label: 'Slow Executions', severity: 'medium' },
      { value: 'resource_starvation', label: 'Resource Starvation', severity: 'medium' },
      { value: 'worker_degradation', label: 'Worker Degradation', severity: 'high' },
    ];
  },
};

// Export types
export type {
  AiAgentExecution,
  ExecutionStatus,
  ExecutionTrigger,
  ExecuteExecutionDto,
  BatchExecuteDto,
  ExecuteWorkflowDto,
  BulkStatusUpdateDto,
  CheckpointInfo,
  ExecutionTreeResponse,
  PaginatedExecutions,
  BulkUpdateResult,
  SystemMetrics,
  HealthReport,
  WorkerNode,
  ResourcePool,
  TaskQueue,
  CostAnalysis,
  PerformanceInsights,
  InsightsReport,
  ExecutionSummary,
} from './types';

export default aiAgentExecutionApi;
