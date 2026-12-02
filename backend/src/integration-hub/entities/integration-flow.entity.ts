import {
  Entity,
  Column,
  PrimaryGeneratedColumn,
  CreateDateColumn,
  UpdateDateColumn,
  ManyToOne,
  JoinColumn,
  Index,
  OneToMany,
} from 'typeorm';
import { IntegrationHub } from './integration.entity';
import { IntegrationConnection } from './integration-connection.entity';
import { Organization } from '../../iam/entities/organization.entity';
import { User } from '../../iam/entities/user.entity';
import { IntegrationExecution } from './integration-execution.entity';

export enum FlowType {
  SYNC = 'sync',
  ASYNC = 'async',
  EVENT_DRIVEN = 'event_driven',
  SCHEDULED = 'scheduled',
  STREAMING = 'streaming',
  BATCH = 'batch',
  REALTIME = 'realtime',
  WEBHOOK = 'webhook',
  API = 'api',
  CUSTOM = 'custom',
}

export enum FlowStatus {
  DRAFT = 'draft',
  DEPLOYING = 'deploying',
  ACTIVE = 'active',
  PAUSED = 'paused',
  ERROR = 'error',
  STOPPED = 'stopped',
  DEPRECATED = 'deprecated',
  ARCHIVED = 'archived',
}

export enum FlowTriggerType {
  MANUAL = 'manual',
  SCHEDULE = 'schedule',
  WEBHOOK = 'webhook',
  EVENT = 'event',
  POLLING = 'polling',
  CDC = 'cdc',
  MESSAGE = 'message',
  FILE = 'file',
  API_CALL = 'api_call',
  CUSTOM = 'custom',
}

@Entity('integration_flows')
@Index(['hubId', 'status'])
@Index(['organizationId', 'type'])
@Index(['triggerType'])
export class IntegrationFlow {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  hubId: string;

  @ManyToOne(() => IntegrationHub, (h) => h.flows, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'hub_id' })
  hub: IntegrationHub;

  @Column({ type: 'uuid' })
  organizationId: string;

  @ManyToOne(() => Organization, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ type: 'uuid', nullable: true })
  createdById: string;

  @ManyToOne(() => User, { onDelete: 'SET NULL' })
  @JoinColumn({ name: 'created_by_id' })
  createdBy: User;

  @Column({ length: 255 })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({
    type: 'simple-enum',
    enum: FlowType,
    default: FlowType.SYNC,
  })
  type: FlowType;

  @Column({
    type: 'simple-enum',
    enum: FlowStatus,
    default: FlowStatus.DRAFT,
  })
  status: FlowStatus;

  @Column({
    type: 'simple-enum',
    enum: FlowTriggerType,
    default: FlowTriggerType.MANUAL,
  })
  triggerType: FlowTriggerType;

  @Column({ type: 'simple-json', default: '{}' })
  triggerConfig: {
    cron: string | null;
    timezone: string | null;
    webhookPath: string | null;
    webhookSecret: string | null;
    eventSource: string | null;
    eventTypes: string[];
    pollingIntervalMs: number | null;
    pollingQuery: string | null;
    filePattern: string | null;
    fileDirectory: string | null;
    cdcConfig: Record<string, unknown> | null;
    custom: Record<string, unknown>;
  };

  @Column({ type: 'simple-json', default: '{}' })
  source: {
    connectionId: string | null;
    connection: IntegrationConnection | null;
    operation: string;
    parameters: Record<string, unknown>;
    filters: Array<{ field: string; operator: string; value: unknown }>;
    transformations: Array<{ type: string; config: Record<string, unknown> }>;
    pagination: { enabled: boolean; pageSize: number; cursorField: string | null };
    batchSize: number;
  };

  @Column({ type: 'simple-json', default: '{}' })
  destination: {
    connectionId: string | null;
    connection: IntegrationConnection | null;
    operation: string;
    parameters: Record<string, unknown>;
    mapping: Array<{ source: string; target: string; transform: string | null }>;
    upsertKeys: string[];
    batchSize: number;
    errorHandling: 'stop' | 'skip' | 'retry' | 'dead_letter';
  };

  @Column({ type: 'simple-json', default: '{}' })
  transformations: Array<{
    id: string;
    name: string;
    type: 'map' | 'filter' | 'aggregate' | 'join' | 'split' | 'merge' | 'enrich' | 'validate' | 'custom';
    config: Record<string, unknown>;
    order: number;
    enabled: boolean;
    code: string | null;
    language: 'javascript' | 'python' | 'sql' | 'jsonata' | 'custom';
  }>;

  @Column({ type: 'simple-json', default: '{}' })
  errorHandling: {
    retryPolicy: { maxRetries: number; backoffMs: number; exponentialBackoff: boolean };
    deadLetterQueue: { enabled: boolean; connectionId: string | null; retentionDays: number };
    alerting: { enabled: boolean; channels: string[]; threshold: number };
    fallback: { enabled: boolean; action: string; config: Record<string, unknown> };
    compensation: { enabled: boolean; steps: Array<{ action: string; config: Record<string, unknown> }> };
  };

  @Column({ type: 'simple-json', default: '{}' })
  scheduling: {
    enabled: boolean;
    timezone: string;
    schedule: string | null; // cron
    startDate: string | null;
    endDate: string | null;
    timezoneAware: boolean;
    skipHolidays: boolean;
    holidayCalendar: string | null;
    concurrency: number;
    maxCatchUpRuns: number;
  };

  @Column({ type: 'simple-json', default: '{}' })
  monitoring: {
    enabled: boolean;
    logLevel: 'debug' | 'info' | 'warn' | 'error';
    sampleRate: number;
    metrics: { enabled: boolean; intervalSeconds: number };
    tracing: { enabled: boolean; samplingRate: number };
    alerting: {
      enabled: boolean;
      rules: Array<{ metric: string; condition: string; threshold: number; severity: string; channels: string[] }>;
    };
  };

  @Column({ type: 'simple-json', default: '{}' })
  versioning: {
    currentVersion: string;
    versions: Array<{
      version: string;
      changelog: string;
      definition: Record<string, unknown>;
      deployedAt: string;
      deployedBy: string;
      isActive: boolean;
    }>;
    rollbackVersion: string | null;
  };

  @Column({ type: 'simple-json', default: '{}' })
  performance: {
    totalExecutions: number;
    successfulExecutions: number;
    failedExecutions: number;
    averageExecutionTimeMs: number;
    p50ExecutionTimeMs: number;
    p95ExecutionTimeMs: number;
    p99ExecutionTimeMs: number;
    throughputPerHour: number;
    errorRate: number;
    lastExecutionAt: string | null;
    lastSuccessAt: string | null;
    lastFailureAt: string | null;
  };

  @Column({ type: 'simple-json', default: '{}' })
  usage: {
    currentMonthExecutions: number;
    currentMonthRecords: number;
    quotaExecutions: number;
    quotaRecords: number;
  };

  @OneToMany(() => IntegrationExecution, (e) => e.flow)
  executions: IntegrationExecution[];

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}