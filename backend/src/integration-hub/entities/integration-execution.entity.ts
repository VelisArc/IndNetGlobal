import {
  Entity,
  Column,
  PrimaryGeneratedColumn,
  CreateDateColumn,
  UpdateDateColumn,
  ManyToOne,
  JoinColumn,
  Index,
} from 'typeorm';
import { IntegrationFlow } from './integration-flow.entity';
import { IntegrationHub } from './integration.entity';
import { Organization } from '../../iam/entities/organization.entity';

export enum ExecutionStatus {
  PENDING = 'pending',
  QUEUED = 'queued',
  RUNNING = 'running',
  COMPLETED = 'completed',
  FAILED = 'failed',
  PARTIAL = 'partial',
  CANCELLED = 'cancelled',
  TIMEOUT = 'timeout',
  RETRYING = 'retrying',
}

export enum ExecutionTrigger {
  MANUAL = 'manual',
  SCHEDULE = 'schedule',
  WEBHOOK = 'webhook',
  EVENT = 'event',
  POLLING = 'polling',
  CDC = 'cdc',
  MESSAGE = 'message',
  FILE = 'file',
  API_CALL = 'api_call',
  RETRY = 'retry',
  CUSTOM = 'custom',
}

@Entity('integration_executions')
@Index(['flowId', 'status'])
@Index(['hubId', 'status'])
@Index(['organizationId', 'status'])
@Index(['triggeredAt'])
@Index(['correlationId'])
export class IntegrationExecution {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  flowId: string;

  @ManyToOne(() => IntegrationFlow, (f) => f.executions, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'flow_id' })
  flow: IntegrationFlow;

  @Column({ type: 'uuid' })
  hubId: string;

  @ManyToOne(() => IntegrationHub, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'hub_id' })
  hub: IntegrationHub;

  @Column({ type: 'uuid' })
  organizationId: string;

  @ManyToOne(() => Organization, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({
    type: 'simple-enum',
    enum: ExecutionStatus,
    default: ExecutionStatus.PENDING,
  })
  status: ExecutionStatus;

  @Column({
    type: 'simple-enum',
    enum: ExecutionTrigger,
    default: ExecutionTrigger.MANUAL,
  })
  trigger: ExecutionTrigger;

  @Column({ type: 'simple-json', default: '{}' })
  input: {
    payload: Record<string, unknown>;
    headers: Record<string, string>;
    query: Record<string, string>;
    files: Array<{ name: string; size: number; type: string; url: string }>;
    metadata: Record<string, unknown>;
  };

  @Column({ type: 'simple-json', nullable: true })
  output: {
    payload: Record<string, unknown>;
    recordsProcessed: number;
    recordsSuccessful: number;
    recordsFailed: number;
    filesGenerated: Array<{ name: string; size: number; url: string }>;
    metadata: Record<string, unknown>;
  };

  @Column({ type: 'simple-json', default: '{}' })
  steps: Array<{
    id: string;
    name: string;
    type: string;
    status: 'pending' | 'running' | 'completed' | 'failed' | 'skipped';
    startedAt: string;
    completedAt: string | null;
    durationMs: number;
    input: Record<string, unknown>;
    output: Record<string, unknown> | null;
    error: string | null;
    metrics: Record<string, unknown>;
    retries: number;
  }>;

  @Column({ type: 'simple-json', default: '{}' })
  metrics: {
    totalDurationMs: number;
    queueTimeMs: number;
    executionTimeMs: number;
    recordsRead: number;
    recordsWritten: number;
    bytesRead: number;
    bytesWritten: number;
    apiCalls: number;
    errors: number;
    warnings: number;
    retries: number;
  };

  @Column({ type: 'text', nullable: true })
  error: string;

  @Column({ type: 'simple-json', nullable: true })
  errorDetails: {
    code: string;
    message: string;
    stepId: string | null;
    recoverable: boolean;
    retryCount: number;
    stack: string | null;
  };

  @Column({ type: 'int', default: 0 })
  retryCount: number;

  @Column({ type: 'uuid', nullable: true })
  parentExecutionId: string;

  @Column({ type: 'uuid', nullable: true })
  correlationId: string;

  @Column({ type: 'simple-json', default: '[]' })
  tags: string[];

  @Column({ type: 'simple-json', default: '{}' })
  metadata: Record<string, unknown>;

  @Column({ type: Date, nullable: true })
  triggeredAt: Date;

  @Column({ type: Date, nullable: true })
  startedAt: Date;

  @Column({ type: Date, nullable: true })
  completedAt: Date;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}