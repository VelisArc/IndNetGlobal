/**
 * AI Agent Execution Result Interface
 * Comprehensive result handling with streaming, metrics, and audit trail
 */

export enum ExecutionResultStatus {
  SUCCESS = 'success',
  PARTIAL_SUCCESS = 'partial_success',
  FAILED = 'failed',
  CANCELLED = 'cancelled',
  TIMEOUT = 'timeout',
  DEGRADED = 'degraded',
  RETRIED = 'retried',
}

export interface ExecutionResult {
  execution_id: string;
  status: ExecutionResultStatus;
  output?: Record<string, any>;
  output_format?: 'json' | 'text' | 'binary' | 'stream';
  output_url?: string;
  output_size_bytes?: number;
  error?: {
    code: string;
    message: string;
    stack?: string;
    type: string;
    retryable: boolean;
  };
  metrics: ExecutionMetrics;
  trace?: ExecutionTrace;
  checkpoints?: CheckpointMetadata[];
  notifications?: NotificationResult[];
  audit?: ExecutionAudit;
}

export interface ExecutionMetrics {
  duration_ms: number;
  cpu_time_ms: number;
  memory_peak_mb: number;
  memory_avg_mb: number;
  network_in_bytes: number;
  network_out_bytes: number;
  disk_io_bytes: number;
  gpu_utilization_percent?: number;
  gpu_memory_mb?: number;
  io_wait_ms: number;
  context_switches: number;
  system_calls: number;
  thread_count: number;
  cost_usd: number;
  tokens_used?: number;
  model_calls?: number;
}

export interface ExecutionTrace {
  start_time: Date;
  end_time?: Date;
  steps: ExecutionStep[];
  total_steps: number;
  completed_steps: number;
  failed_steps: number;
  skipped_steps: number;
  durations: StepDuration[];
}

export interface ExecutionStep {
  id: string;
  name: string;
  status: 'pending' | 'running' | 'completed' | 'failed' | 'skipped';
  start_time?: Date;
  end_time?: Date;
  duration_ms?: number;
  input?: Record<string, any>;
  output?: Record<string, any>;
  error?: string;
  metadata?: Record<string, any>;
  child_executions?: ExecutionStep[];
  dependencies?: string[];
  retry_count: number;
  max_retries: number;
}

export interface StepDuration {
  step_id: string;
  wall_time_ms: number;
  cpu_time_ms: number;
  io_time_ms: number;
}

export interface CheckpointMetadata {
  id: string;
  created_at: Date;
  state_size_bytes: number;
  description?: string;
  hash?: string;
  metadata?: Record<string, any>;
}

export interface NotificationResult {
  channel: 'email' | 'slack' | 'discord' | 'webhook' | 'sms' | 'push';
  recipient: string;
  status: 'sent' | 'failed' | 'skipped';
  timestamp: Date;
  message_id?: string;
  error?: string;
}

export interface ExecutionAudit {
  triggered_by: string;
  trigger_type: 'manual' | 'scheduled' | 'webhook' | 'api' | 'event' | 'user';
  correlation_id?: string;
  parent_execution_id?: string;
  child_execution_ids?: string[];
  tags?: string[];
  approval?: {
    approved: boolean;
    approver_id?: string;
    approved_at?: Date;
    approval_id?: string;
  };
  compliance?: {
    requires_approval: boolean;
    approved_by?: string;
    approval_deadline?: Date;
  };
  rollback?: {
    enabled: boolean;
    point?: string;
    state?: Record<string, any>;
  };
}

export interface StreamingResult {
  execution_id: string;
  chunk_id: string;
  content: string;
  is_final: boolean;
  metadata?: Record<string, any>;
  timestamp: Date;
}

export interface ResultAggregation {
  execution_ids: string[];
  aggregated_results: Record<string, ExecutionResult>;
  summary: {
    total: number;
    success: number;
    failed: number;
    cancelled: number;
    timeout: number;
    average_duration_ms: number;
    total_cost_usd: number;
  };
  correlations?: {
    parent_id?: string;
    children_ids: string[];
  };
}