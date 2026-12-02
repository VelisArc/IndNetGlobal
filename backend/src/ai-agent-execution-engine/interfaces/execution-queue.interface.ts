/**
 * AI Agent Execution Queue Interface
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