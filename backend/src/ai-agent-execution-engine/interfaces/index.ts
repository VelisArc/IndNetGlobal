export * from './execution-queue.interface';
export * from './execution-result.interface';

import {
  Injectable,
  Logger,
  NotFoundException,
  BadRequestException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';

import { AiAgentExecution, ExecutionStatus } from '../entities/ai-agent-execution.entity';

/**
 * Execution Queue Interface
 * Industry-grade distributed queue management for AI agent orchestration
 */

export enum QueueType {
  HIGH_PRIORITY = 'high_priority',
  STANDARD = 'standard',
  BATCH = 'batch',
  STREAMING = 'streaming',
  BACKGROUND = 'background',
}

export enum QueueStrategy {
  ROUND_ROBIN = 'round_robin',
  LEAST_CONNECTED = 'least_connected',
  PRIORITY = 'priority',
  WEIGHTED = 'weighted',
  FIFO = 'fifo',
  LIFO = 'lifo',
}

export interface QueueWorker {
  id: string;
  name: string;
  type: 'cpu' | 'gpu' | 'memory_optimized' | 'io_bound';
  status: 'idle' | 'busy' | 'offline' | 'maintenance';
  capacity: number;
  currentLoad: number;
  region?: string;
  labels?: Record<string, string>;
  capabilities?: string[];
  cost_per_hour?: number;
  last_heartbeat?: Date;
}

export interface QueueTask {
  id: string;
  execution_id?: string;
  worker_id?: string;
  payload: Record<string, any>;
  priority: number;
  delay?: Date;
  attempts: number;
  max_attempts: number;
  status: 'queued' | 'processing' | 'completed' | 'failed' | 'cancelled' | 'delayed';
  created_at: Date;
  updated_at: Date;
  scheduled_at?: Date;
  started_at?: Date;
  completed_at?: Date;
  error?: string;
  metadata?: Record<string, any>;
  trace?: string[];
}

export interface QueueMetrics {
  total_tasks: number;
  pending_tasks: number;
  processing_tasks: number;
  completed_tasks: number;
  failed_tasks: number;
  cancelled_tasks: number;
  average_wait_time_ms: number;
  average_processing_time_ms: number;
  throughput_per_minute: number;
  worker_utilization: Record<string, number>;
  queue_depth: Record<string, number>;
}

export interface QueuePolicy {
  max_concurrent_tasks: number;
  task_timeout_ms: number;
  retry_attempts: number;
  retry_backoff_ms: number;
  dead_letter_enabled: boolean;
  dead_letter_queue?: string;
  visibility_timeout_ms: number;
  max_receive_count: number;
}

export interface QueueConfiguration {
  type: QueueType;
  strategy: QueueStrategy;
  max_size: number;
  default_priority: number;
  priority_ranges: Record<string, { min: number; max: number }>;
  deduplication_enabled: boolean;
  dedup_window_ms: number;
  retention_hours: number;
  encryption_enabled: boolean;
  compression_enabled: boolean;
  auto_scaling: {
    enabled: boolean;
    min_workers: number;
    max_workers: number;
    target_utilization: number;
    scale_up_threshold: number;
    scale_down_threshold: number;
  };
  policies: QueuePolicy;
}

export interface QueueHealth {
  is_healthy: boolean;
  workers_online: number;
  workers_total: number;
  tasks_queued: number;
  tasks_processing: number;
  error_rate: number;
  last_error?: string;
  last_heartbeat: Date;
}

/**
 * Execution Result Interface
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