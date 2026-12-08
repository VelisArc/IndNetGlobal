import {
  Entity,
  Column,
  PrimaryGeneratedColumn,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
  ManyToOne,
  JoinColumn,
  OneToMany,
} from 'typeorm';
import { WorkflowDefinition } from '../../workflow-engine/entities/workflow-definition.entity';

export enum ScheduleType {
  CRON = 'cron',
  INTERVAL = 'interval',
  ONE_TIME = 'one_time',
  EVENT_DRIVEN = 'event_driven',
  WEBHOOK = 'webhook',
  MANUAL = 'manual',
}

export enum ScheduleStatus {
  ACTIVE = 'active',
  PAUSED = 'paused',
  DISABLED = 'disabled',
  COMPLETED = 'completed',
  ERROR = 'error',
}

export enum ScheduleTimezone {
  UTC = 'UTC',
  LOCAL = 'LOCAL',
}

@Entity('workflow_schedules_advanced')
@Index(['workflowDefinitionId', 'status'])
@Index(['scheduleType', 'status'])
@Index(['nextRunAt', 'status'])
@Index(['triggerEvent', 'status'])
export class WorkflowScheduleAdvanced {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  workflowDefinitionId: string;

  @ManyToOne(() => WorkflowDefinition, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'workflow_definition_id' })
  workflowDefinition: WorkflowDefinition;

  @Column({ length: 255 })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({
    type: 'enum',
    enum: ScheduleType,
    default: ScheduleType.CRON,
  })
  scheduleType: ScheduleType;

  @Column({
    type: 'enum',
    enum: ScheduleStatus,
    default: ScheduleStatus.ACTIVE,
  })
  status: ScheduleStatus;

  @Column({ type: 'varchar', length: 100, nullable: true })
  cronExpression: string;

  @Column({ type: 'int', nullable: true })
  intervalMs: number;

  @Column({ type: 'timestamp', nullable: true })
  oneTimeRunAt: Date;

  @Column({ type: 'varchar', length: 50, default: 'UTC' })
  timezone: string;

  @Column({ type: 'jsonb', nullable: true })
  triggerEvent: {
    eventType: string;
    source: string;
    filter?: Record<string, any>;
    correlationId?: string;
  };

  @Column({ type: 'jsonb', nullable: true })
  webhookConfig: {
    path: string;
    method: 'POST' | 'PUT' | 'PATCH';
    secret?: string;
    headers?: Record<string, string>;
    payloadMapping?: Record<string, string>;
    responseMapping?: Record<string, string>;
  };

  @Column({ type: 'jsonb', nullable: true })
  defaultInput: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  inputTemplate: {
    template: string;
    variables: Record<string, { type: string; default?: any; required?: boolean }>;
  };

  @Column({ type: 'jsonb', nullable: true })
  retryPolicy: {
    maxRetries: number;
    initialDelayMs: number;
    maxDelayMs: number;
    backoffMultiplier: number;
    retryableErrors?: string[];
    nonRetryableErrors?: string[];
  };

  @Column({ type: 'jsonb', nullable: true })
  executionWindow: {
    startTime: string;
    endTime: string;
    timezone: string;
    daysOfWeek?: number[];
    excludedDates?: string[];
  };

  @Column({ type: 'jsonb', nullable: true })
  concurrencyControl: {
    maxConcurrentExecutions: number;
    queueLimit: number;
    queueTimeoutMs: number;
    skipIfRunning: boolean;
  };

  @Column({ type: 'jsonb', nullable: true })
  notifications: {
    onSuccess?: Array<{ type: string; config: Record<string, any> }>;
    onFailure?: Array<{ type: string; config: Record<string, any> }>;
    onTimeout?: Array<{ type: string; config: Record<string, any> }>;
    onSkipped?: Array<{ type: string; config: Record<string, any> }>;
  };

  @Column({ type: 'timestamp', nullable: true })
  nextRunAt: Date;

  @Column({ type: 'timestamp', nullable: true })
  lastRunAt: Date;

  @Column({ type: 'timestamp', nullable: true })
  lastSuccessfulRunAt: Date;

  @Column({ type: 'int', default: 0 })
  runCount: number;

  @Column({ type: 'int', default: 0 })
  successCount: number;

  @Column({ type: 'int', default: 0 })
  failureCount: number;

  @Column({ type: 'int', default: 0 })
  skipCount: number;

  @Column({ type: 'timestamp', nullable: true })
  pausedAt: Date;

  @Column({ type: 'uuid', nullable: true })
  pausedBy: string;

  @Column({ type: 'text', nullable: true })
  pauseReason: string;

  @Column({ type: 'timestamp', nullable: true })
  expiresAt: Date;

  @Column({ type: 'int', nullable: true })
  maxRuns: number;

  @Column({ type: 'uuid' })
  createdBy: string;

  @Column({ type: 'uuid', nullable: true })
  updatedBy: string;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;

  @OneToMany(() => ScheduleExecution, (exec) => exec.schedule)
  executions: ScheduleExecution[];
}

@Entity('schedule_executions')
@Index(['scheduleId', 'status'])
@Index(['workflowExecutionId'])
@Index(['startedAt'])
export class ScheduleExecution {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  scheduleId: string;

  @ManyToOne(() => WorkflowScheduleAdvanced, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'schedule_id' })
  schedule: WorkflowScheduleAdvanced;

  @Column({ type: 'uuid', nullable: true })
  workflowExecutionId: string;

  @Column({ type: 'varchar', length: 50 })
  status: 'pending' | 'running' | 'completed' | 'failed' | 'skipped' | 'timeout' | 'cancelled';

  @Column({ type: 'jsonb', nullable: true })
  input: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  output: Record<string, any>;

  @Column({ type: 'text', nullable: true })
  errorMessage: string;

  @Column({ type: 'jsonb', nullable: true })
  errorDetails: Record<string, any>;

  @Column({ type: 'int', default: 0 })
  retryCount: number;

  @Column({ type: 'timestamp' })
  startedAt: Date;

  @Column({ type: 'timestamp', nullable: true })
  completedAt: Date;

  @Column({ type: 'int', nullable: true })
  durationMs: number;

  @Column({ type: 'varchar', length: 50, nullable: true })
  triggerSource: 'scheduled' | 'webhook' | 'event' | 'manual' | 'retry';

  @Column({ type: 'jsonb', nullable: true })
  triggerContext: Record<string, any>;

  @CreateDateColumn()
  createdAt: Date;
}

@Entity('schedule_calendar_exceptions')
@Index(['scheduleId', 'date'])
export class ScheduleCalendarException {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  scheduleId: string;

  @ManyToOne(() => WorkflowScheduleAdvanced, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'schedule_id' })
  schedule: WorkflowScheduleAdvanced;

  @Column({ type: 'date' })
  date: Date;

  @Column({ type: 'varchar', length: 20 })
  type: 'skip' | 'run_at' | 'run_additional';

  @Column({ type: 'time', nullable: true })
  runAt: string;

  @Column({ type: 'jsonb', nullable: true })
  customInput: Record<string, any>;

  @Column({ type: 'text', nullable: true })
  reason: string;

  @CreateDateColumn()
  createdAt: Date;
}