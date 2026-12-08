import {
  Entity,
  Column,
  PrimaryGeneratedColumn,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
  ManyToOne,
  JoinColumn,
} from 'typeorm';

// Core execution entity for the execution engine.

export enum ExecutionStatus {
  PENDING = 'pending',
  QUEUED = 'queued',
  PROCESSING = 'processing',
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

@Entity('ai_execution_engine_executions')
@Index(['organization_id', 'status'])
@Index(['installation_id', 'status'])
@Index(['created_at'])
@Index(['trigger'])
@Index(['workflow_id'])
export class AiAgentExecution {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  @Index()
  installation_id: string;

  @Column({ nullable: true })
  @Index()
  organization_id: string;

  @Column({ length: 200 })
  name: string;

  @Column({ type: 'enum', enum: ExecutionTrigger })
  @Index()
  trigger: ExecutionTrigger;

  @Column({ type: 'enum', enum: ExecutionStatus, default: ExecutionStatus.PENDING })
  @Index()
  status: ExecutionStatus;

  @Column({ default: 0 })
  priority: number;

  @Column({ type: 'simple-json' })
  input: Record<string, any>;

  @Column({ type: 'simple-json', nullable: true })
  configuration: Record<string, any>;

  @Column({ type: 'simple-json', nullable: true })
  context: Record<string, any>;

  @Column({ type: 'simple-json' })
  retry_policy: {
    max_attempts: number;
    backoff_multiplier: number;
    initial_delay_ms: number;
    max_delay_ms: number;
    retryable_errors: string[];
    non_retryable_errors: string[];
  };

  @Column({ type: 'simple-json', nullable: true })
  checkpoint: {
    enabled: boolean;
    interval_ms: number;
    resume_enabled: boolean;
    state?: Record<string, any>;
  };

  @Column({ type: 'simple-json', nullable: true })
  streaming: {
    enabled: boolean;
    chunk_size: number;
    format: 'json' | 'text' | 'binary';
  };

  @Column({ nullable: true })
  workflow_id: string;

  @Column({ nullable: true })
  correlation_id: string;

  @Column({ nullable: true })
  parent_execution_id: string;

  @Column({ nullable: true })
  @Index()
  triggered_by: string;

  @Column({ nullable: true })
  created_by: string;

  @Column({ nullable: true })
  started_by: string;

  @Column({ nullable: true })
  cancelled_by: string;

  @Column({ nullable: true })
  restarted_by: string;

  @Column({ nullable: true })
  scheduled_at: Date;

  @Column({ nullable: true })
  started_at: Date;

  @Column({ nullable: true })
  paused_at: Date;

  @Column({ nullable: true })
  resumed_at: Date;

  @Column({ nullable: true })
  completed_at: Date;

  @Column({ nullable: true })
  cancelled_at: Date;

  @Column({ nullable: true })
  failed_at: Date;

  @Column({ type: 'simple-json' })
  metrics: {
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
  };

  @Column({ type: 'simple-json', nullable: true })
  error: {
    code: string;
    message: string;
    stack?: string;
    type: string;
    retryable: boolean;
  };

  @Column({ type: 'simple-json', nullable: true })
  result: {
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

  @Column({ type: 'simple-json', default: '{}' })
  notifications: {
    on_success: boolean;
    on_failure: boolean;
    on_completion: boolean;
    on_progress?: boolean;
    webhookSecret?: string;
    webhook?: string[];
    email?: string[];
    slack?: string[];
    channels: {
      email?: string[];
      slack?: string[];
      webhook?: string[];
    };
  };

  @Column({ type: 'simple-json', nullable: true })
  timeout: {
    enabled: boolean;
    max_duration_ms?: number;
    warning_at_ms?: number;
  };

  @Column({ type: 'simple-json', default: '{}' })
  tags: Record<string, string>;

  @Column({ type: 'simple-json', default: '{}' })
  metadata: Record<string, any>;

  @Column({ type: 'simple-json', default: '{}' })
  extensions: Record<string, any>;

  @Column({ type: 'simple-json', nullable: true })
  deployment: {
    environment?: string;
    region?: string;
    pod_id?: string;
    container_id?: string;
    node_id?: string;
  };

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;

  // Optional hydrated installation metadata (kept non-relational to avoid pulling
  // legacy marketplace template entities into the execution engine schema).
  installation?: { template?: { name?: string }; [key: string]: any };
}