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

export enum WebhookEventType {
  WORKFLOW_STARTED = 'workflow.started',
  WORKFLOW_COMPLETED = 'workflow.completed',
  WORKFLOW_FAILED = 'workflow.failed',
  WORKFLOW_CANCELLED = 'workflow.cancelled',
  WORKFLOW_PAUSED = 'workflow.paused',
  WORKFLOW_RESUMED = 'workflow.resumed',
  NODE_STARTED = 'node.started',
  NODE_COMPLETED = 'node.completed',
  NODE_FAILED = 'node.failed',
  NODE_SKIPPED = 'node.skipped',
  APPROVAL_REQUESTED = 'approval.requested',
  APPROVAL_APPROVED = 'approval.approved',
  APPROVAL_REJECTED = 'approval.rejected',
  APPROVAL_ESCALATED = 'approval.escalated',
  SCHEDULE_TRIGGERED = 'schedule.triggered',
  SCHEDULE_MISSED = 'schedule.missed',
  ERROR_OCCURRED = 'error.occurred',
  RETRY_ATTEMPT = 'retry.attempt',
  VARIABLE_CHANGED = 'variable.changed',
  CUSTOM = 'custom',
}

export enum WebhookDeliveryStatus {
  PENDING = 'pending',
  DELIVERED = 'delivered',
  FAILED = 'failed',
  RETRYING = 'retrying',
  DEAD_LETTER = 'dead_letter',
}

export enum WebhookAuthType {
  NONE = 'none',
  BEARER_TOKEN = 'bearer_token',
  API_KEY = 'api_key',
  HMAC_SHA256 = 'hmac_sha256',
  BASIC_AUTH = 'basic_auth',
  OAUTH2 = 'oauth2',
  MUTUAL_TLS = 'mutual_tls',
}

@Entity('workflow_webhooks')
@Index(['workflowDefinitionId', 'isActive'])
@Index(['url', 'isActive'])
@Index(['eventTypes'])
export class WorkflowWebhook {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid', nullable: true })
  workflowDefinitionId: string;

  @ManyToOne(() => WorkflowDefinition, { nullable: true, onDelete: 'CASCADE' })
  @JoinColumn({ name: 'workflow_definition_id' })
  workflowDefinition: WorkflowDefinition;

  @Column({ length: 255 })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ type: 'varchar', length: 500 })
  url: string;

  @Column({
    type: 'enum',
    enum: WebhookAuthType,
    default: WebhookAuthType.NONE,
  })
  authType: WebhookAuthType;

  @Column({ type: 'jsonb', nullable: true })
  authConfig: {
    token?: string;
    apiKey?: string;
    apiKeyHeader?: string;
    hmacSecret?: string;
    username?: string;
    password?: string;
    oauth2ClientId?: string;
    oauth2ClientSecret?: string;
    oauth2TokenUrl?: string;
    oauth2Scopes?: string[];
    certPath?: string;
    keyPath?: string;
  };

  @Column({ type: 'jsonb', default: [] })
  eventTypes: WebhookEventType[];

  @Column({ type: 'jsonb', nullable: true })
  eventFilter: {
    workflowDefinitionIds?: string[];
    nodeTypes?: string[];
    nodeIds?: string[];
    tags?: string[];
    customConditions?: Array<{
      field: string;
      operator: 'eq' | 'neq' | 'contains' | 'gt' | 'lt' | 'gte' | 'lte' | 'in' | 'nin';
      value: any;
    }>;
  };

  @Column({ type: 'jsonb', nullable: true })
  payloadTemplate: {
    template: string;
    variables: Record<string, { type: string; path: string; default?: any }>;
    includeFullExecution?: boolean;
    includeNodeOutputs?: boolean;
    includeVariables?: boolean;
  };

  @Column({ type: 'jsonb', nullable: true })
  headers: Record<string, string>;

  @Column({ type: 'jsonb', nullable: true })
  queryParams: Record<string, string>;

  @Column({ type: 'int', default: 30000 })
  timeoutMs: number;

  @Column({ type: 'jsonb', nullable: true })
  retryPolicy: {
    maxRetries: number;
    initialDelayMs: number;
    maxDelayMs: number;
    backoffMultiplier: number;
    retryableStatusCodes?: number[];
    nonRetryableStatusCodes?: number[];
  };

  @Column({ type: 'boolean', default: true })
  isActive: boolean;

  @Column({ type: 'boolean', default: false })
  verifySsl: boolean;

  @Column({ type: 'int', default: 0 })
  deliveryCount: number;

  @Column({ type: 'int', default: 0 })
  successCount: number;

  @Column({ type: 'int', default: 0 })
  failureCount: number;

  @Column({ type: 'timestamp', nullable: true })
  lastDeliveryAt: Date;

  @Column({ type: 'timestamp', nullable: true })
  lastSuccessAt: Date;

  @Column({ type: 'timestamp', nullable: true })
  lastFailureAt: Date;

  @Column({ type: 'text', nullable: true })
  lastErrorMessage: string;

  @Column({ type: 'int', nullable: true })
  lastErrorStatusCode: number;

  @Column({ type: 'uuid' })
  createdBy: string;

  @Column({ type: 'uuid', nullable: true })
  updatedBy: string;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;

  @OneToMany(() => WebhookDelivery, (delivery) => delivery.webhook)
  deliveries: WebhookDelivery[];
}

@Entity('webhook_deliveries')
@Index(['webhookId', 'status'])
@Index(['workflowExecutionId'])
@Index(['eventType', 'createdAt'])
@Index(['status', 'nextRetryAt'])
export class WebhookDelivery {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  webhookId: string;

  @ManyToOne(() => WorkflowWebhook, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'webhook_id' })
  webhook: WorkflowWebhook;

  @Column({ type: 'uuid', nullable: true })
  workflowExecutionId: string;

  @Column({ type: 'uuid', nullable: true })
  nodeExecutionId: string;

  @Column({
    type: 'enum',
    enum: WebhookEventType,
  })
  eventType: WebhookEventType;

  @Column({ type: 'jsonb' })
  payload: Record<string, any>;

  @Column({
    type: 'enum',
    enum: WebhookDeliveryStatus,
    default: WebhookDeliveryStatus.PENDING,
  })
  status: WebhookDeliveryStatus;

  @Column({ type: 'int', nullable: true })
  httpStatusCode: number;

  @Column({ type: 'jsonb', nullable: true })
  responseHeaders: Record<string, string>;

  @Column({ type: 'text', nullable: true })
  responseBody: string;

  @Column({ type: 'text', nullable: true })
  errorMessage: string;

  @Column({ type: 'int', default: 0 })
  attemptCount: number;

  @Column({ type: 'timestamp', nullable: true })
  nextRetryAt: Date;

  @Column({ type: 'timestamp' })
  attemptedAt: Date;

  @Column({ type: 'timestamp', nullable: true })
  deliveredAt: Date;

  @Column({ type: 'int', nullable: true })
  durationMs: number;

  @Column({ type: 'jsonb', nullable: true })
  metadata: Record<string, any>;

  @CreateDateColumn()
  createdAt: Date;
}

@Entity('webhook_dead_letters')
@Index(['webhookId', 'createdAt'])
@Index(['eventType', 'createdAt'])
export class WebhookDeadLetter {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  webhookId: string;

  @ManyToOne(() => WorkflowWebhook, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'webhook_id' })
  webhook: WorkflowWebhook;

  @Column({ type: 'uuid', nullable: true })
  originalDeliveryId: string;

  @Column({
    type: 'enum',
    enum: WebhookEventType,
  })
  eventType: WebhookEventType;

  @Column({ type: 'jsonb' })
  payload: Record<string, any>;

  @Column({ type: 'text', nullable: true })
  lastErrorMessage: string;

  @Column({ type: 'int', nullable: true })
  lastErrorStatusCode: number;

  @Column({ type: 'int', default: 0 })
  totalAttempts: number;

  @Column({ type: 'timestamp' })
  firstAttemptAt: Date;

  @Column({ type: 'timestamp' })
  lastAttemptAt: Date;

  @Column({ type: 'varchar', length: 50, default: 'unresolved' })
  resolutionStatus: 'unresolved' | 'resolved' | 'requeued' | 'discarded';

  @Column({ type: 'uuid', nullable: true })
  resolvedBy: string;

  @Column({ type: 'timestamp', nullable: true })
  resolvedAt: Date;

  @Column({ type: 'text', nullable: true })
  resolutionNotes: string;

  @CreateDateColumn()
  createdAt: Date;
}