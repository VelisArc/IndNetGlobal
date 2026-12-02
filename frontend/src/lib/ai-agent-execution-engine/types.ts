// ============================================================================
// AI Agent Execution Engine - Types
// ============================================================================

export enum ExecutionStatus {
  PENDING = 'pending',
  QUEUED = 'queued',
  RUNNING = 'running',
  COMPLETED = 'completed',
  FAILED = 'failed',
  CANCELLED = 'cancelled',
  TIMEOUT = 'timeout',
  RETRYING = 'retrying',
  PAUSED = 'paused',
}

export enum ExecutionTrigger {
  MANUAL = 'manual',
  SCHEDULED = 'scheduled',
  WEBHOOK = 'webhook',
  API = 'api',
  AUTOMATION = 'automation',
  EVENT = 'event',
  BATCH = 'batch',
  WORKFLOW = 'workflow',
  PIPELINE = 'pipeline',
  CI_CD = 'ci_cd',
}

export interface AiAgentExecution {
  id: string;
  organization_id: string;
  installation_id: string;
  name: string;
  trigger: ExecutionTrigger;
  status: ExecutionStatus;
  input: Record<string, any>;
  configuration?: Record<string, any>;
  context?: Record<string, any>;
  priority?: number;
  scheduled_at?: Date;
  timeout?: {
    enabled: boolean;
    max_duration_ms: number;
    warning_at_ms: number;
  };
  notifications?: {
    on_success: boolean;
    on_failure: boolean;
    on_completion: boolean;
    channels?: {
      email?: string[];
      slack?: string[];
      webhook?: string[];
    };
  };
  correlation_id?: string;
  parent_execution_id?: string;
  triggered_by?: string;
  created_by?: string;
  started_by?: string;
  cancelled_by?: string;
  restarted_by?: string;
  started_at?: Date;
  paused_at?: Date;
  resumed_at?: Date;
  completed_at?: Date;
  cancelled_at?: Date;
  failed_at?: Date;
  metrics?: ExecutionMetrics;
  error?: {
    code: string;
    message: string;
    stack?: string;
    type: string;
    retryable: boolean;
  };
  result?: {
    output: Record<string, any>;
    artifacts?: Array<{
      type: 'file' | 'image' | 'data' | 'model';
      uri: string;
      size_bytes: number;
      mime_type?: string;
    }>;
    summary?: string;
    confidence?: number;
    predictions?: Record<string, any>;
  };
  retry_policy: ExecutionRetryPolicy;
  checkpoint?: ExecutionCheckpoint;
  streaming?: {
    enabled: boolean;
    chunk_size: number;
    format: 'json' | 'text' | 'binary';
  };
  tags?: Record<string, string>;
  metadata?: Record<string, any>;
  extensions?: Record<string, any>;
  deployment?: ExecutionDeployment;
  created_at: Date;
  updated_at: Date;
}

export interface ExecutionMetrics {
  start_time: Date;
  end_time: Date;
  duration: number;
  cpu_time_ms: number;
  memory_peak_mb: number;
  memory_avg_mb: number;
  network_in_bytes: number;
  network_out_bytes: number;
  disk_reads: number;
  disk_writes: number;
  io_wait_time_ms: number;
  context_switches: number;
  thread_count: number;
  cost_usd: number;
  tokens_processed: {
    input_tokens: number;
    output_tokens: number;
    total_tokens: number;
  };
  latency_percentiles: {
    p50: number;
    p75: number;
    p90: number;
    p95: number;
    p99: number;
  };
  error_breakdown: Record<string, number>;
  throughput: {
    requests_per_second: number;
    requests_per_minute: number;
  };
}

export interface ExecutionRetryPolicy {
  max_attempts: number;
  backoff_multiplier: number;
  initial_delay_ms: number;
  max_delay_ms: number;
  retryable_errors: string[];
  non_retryable_errors: string[];
}

export interface ExecutionCheckpoint {
  enabled: boolean;
  interval_ms: number;
  resume_enabled: boolean;
  state?: Record<string, any>;
}

export interface ExecutionDeployment {
  environment?: string;
  region?: string;
  pod_id?: string;
  container_id?: string;
  node_id?: string;
}

export interface ExecutionLog {
  id: string;
  execution_id: string;
  level: 'debug' | 'info' | 'warn' | 'error';
  message: string;
  metadata?: Record<string, any>;
  timestamp: Date;
  worker_id?: string;
  trace_id?: string;
  span_id?: string;
  parent_span_id?: string;
  duration_ms?: number;
  created_at: Date;
}

export interface ExecutionMetric {
  id: string;
  execution_id: string;
  metric_type: string;
  value: number;
  tags?: Record<string, string>;
  unit?: string;
  created_at: Date;
  expires_at?: Date;
}

export interface WorkerNode {
  id: string;
  name: string;
  region: string;
  status: WorkerStatus;
  worker_type: string;
  organization_id?: string;
  capabilities: {
    cpu_cores: number;
    memory_gb: number;
    gpu?: { type: string; memory_gb: number };
    storage_gb: number;
    max_concurrent_executions: number;
    supported_languages: string[];
    runtime_versions: Record<string, string>;
  };
  resource_utilization: {
    cpu_percent: number;
    memory_percent: number;
    storage_percent: number;
    gpu_utilization?: number;
    active_executions: number;
    pending_tasks: number;
  };
  network_info?: {
    ip_address?: string;
    public_ip?: string;
    port?: number;
    protocol?: string;
  };
  last_heartbeat?: Date;
  last_error?: string;
  labels?: Record<string, string>;
  annotations?: Record<string, string>;
  total_executions: number;
  successful_executions: number;
  failed_executions: number;
  total_execution_time_ms: number;
  total_cost_usd: number;
  deployed_at?: Date;
  decommissioned_at?: Date;
  created_at: Date;
  updated_at: Date;
}

export enum WorkerStatus {
  ONLINE = 'online',
  OFFLINE = 'offline',
  BUSY = 'busy',
  MAINTENANCE = 'maintenance',
  ERROR = 'error',
  SHUTTING_DOWN = 'shutting_down',
}

export interface ResourcePool {
  id: string;
  name: string;
  organization_id?: string;
  region: string;
  pool_type: 'managed' | 'dedicated' | 'shared';
  config: {
    min_workers: number;
    max_workers: number;
    worker_types: string[];
    idle_timeout_ms: number;
    scale_up_threshold: number;
    scale_down_threshold: number;
    auto_scaling_enabled: boolean;
    max_concurrent_per_worker: number;
  };
  capacity: {
    total_workers: number;
    available_workers: number;
    busy_workers: number;
    total_cpu_cores: number;
    available_cpu_cores: number;
    total_memory_gb: number;
    available_memory_gb: number;
    total_storage_gb: number;
    available_storage_gb: number;
  };
  quotas?: {
    max_concurrent_executions: number;
    max_cpu_percent: number;
    max_memory_percent: number;
    daily_execution_limit: number;
    daily_cost_limit_usd: number;
  };
  current_concurrent_executions: number;
  daily_executions: number;
  daily_cost_usd: number;
  is_active: boolean;
  description?: string;
  created_at: Date;
  updated_at: Date;
}

export interface TaskQueue {
  id: string;
  queue_name: string;
  status: 'pending' | 'processing' | 'completed' | 'failed' | 'cancelled' | 'delayed';
  execution_id: string;
  organization_id?: string;
  priority: number;
  payload?: Record<string, any>;
  scheduled_at?: Date;
  started_at?: Date;
  completed_at?: Date;
  worker_id?: string;
  error?: string;
  retry_info: {
    attempt: number;
    max_attempts: number;
    backoff_strategy: 'exponential' | 'linear' | 'fixed';
    backoff_base_ms: number;
    next_retry_at: Date;
  };
  dead_letter_info?: {
    reason: string;
    final_error: string;
  };
  requires_confirmation: boolean;
  parent_task_id?: string;
  branch_task_id?: string;
  output?: Record<string, any>;
  timeout_ms: number;
  created_at: Date;
  updated_at: Date;
}

export interface SystemMetrics {
  executions: {
    total: number;
    by_status: Record<string, number>;
    by_trigger: Record<string, number>;
    success_rate: number;
    avg_duration_seconds: number;
    throughput_per_hour: number;
  };
  resources: {
    workers: {
      total: number;
      online: number;
      busy: number;
      offline: number;
      avg_utilization: number;
    };
    pools: {
      total: number;
      active: number;
      regions: string[];
    };
  };
  infrastructure: {
    queues: {
      pending: number;
      processing: number;
      delayed: number;
    };
  };
}

export interface HealthReport {
  timestamp: Date;
  overall_health: 'healthy' | 'degraded' | 'critical';
  status: {
    executions: 'healthy' | 'degraded' | 'critical';
    workers: 'healthy' | 'degraded' | 'critical';
    queues: 'healthy' | 'degraded' | 'critical';
  };
  metrics: SystemMetrics;
  issues: string[];
}

export interface Anomaly {
  type: 'high_error_rate' | 'slow_executions' | 'resource_starvation' | 'worker_degradation';
  severity: 'low' | 'medium' | 'high' | 'critical';
  description: string;
  affected_executions: string[];
  recommendation: string;
}

export interface ExecuteExecutionDto {
  installation_id: string;
  name: string;
  input_data: Record<string, any>;
  configuration?: Record<string, any>;
  context?: Record<string, any>;
  trigger?: ExecutionTrigger;
  priority?: number;
  scheduled_at?: Date;
  timeout_ms?: number;
  notifications?: {
    on_success?: boolean;
    on_failure?: boolean;
    channels?: {
      email?: string[];
      slack?: string[];
      webhook?: string[];
    };
  };
  correlation_id?: string;
  parent_execution_id?: string;
  tags?: Record<string, string>;
  retry_policy?: {
    max_attempts?: number;
    backoff_multiplier?: number;
    initial_delay_ms?: number;
    max_delay_ms?: number;
  };
  timeout?: {
    enabled: boolean;
    max_duration_ms: number;
    warning_at_ms?: number;
  };
  checkpoint?: {
    enabled: boolean;
    interval_ms?: number;
  };
  streaming?: {
    enabled: boolean;
    chunk_size?: number;
    format?: 'json' | 'text' | 'binary';
  };
}

export interface BatchExecuteDto {
  installations: Array<{
    installation_id: string;
    name: string;
    input_data: Record<string, any>;
    configuration?: Record<string, any>;
  }>;
  parallel?: number;
  stop_on_error?: boolean;
}

export interface ExecuteWorkflowDto {
  workflow_id: string;
  trigger?: ExecutionTrigger;
  variables?: Record<string, any>;
  run_as_user_id?: string;
  dry_run?: boolean;
}

export interface BulkStatusUpdateDto {
  updates: Array<{
    execution_id: string;
    status: ExecutionStatus;
    reason?: string;
  }>;
}

export interface CheckpointInfo {
  checkpoint_id: string;
  description?: string;
  created_at: Date;
}

export interface ExecutionTreeResponse {
  root: AiAgentExecution;
  children: AiAgentExecution[];
  descendants?: AiAgentExecution[];
}

export interface PaginatedExecutions {
  data: AiAgentExecution[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}

export interface BulkUpdateResult {
  updated: number;
  failed: number;
  errors: Array<{ execution_id: string; error: string }>;
}

export interface CostAnalysis {
  total_cost_usd: number;
  avg_cost_per_execution: number;
  cost_by_status: Record<string, number>;
  cost_by_trigger: Record<string, number>;
  daily_costs: Array<{ date: string; cost: number }>;
}

export interface PerformanceInsights {
  avg_cpu_time_ms: number;
  avg_memory_mb: number;
  avg_network_in_bytes: number;
  avg_network_out_bytes: number;
  total_computes: number;
  efficiency_score: number;
}

export interface InsightsReport {
  summary: ExecutionSummary;
  cost: CostAnalysis;
  performance: PerformanceInsights;
  recommendations: string[];
}

export interface ExecutionSummary {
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
}