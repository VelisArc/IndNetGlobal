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
import { IntegrationHub } from './integration.entity';
import { Organization } from '../../iam/entities/organization.entity';
import { User } from '../../iam/entities/user.entity';

export enum WebhookEventType {
  FLOW_STARTED = 'flow_started',
  FLOW_COMPLETED = 'flow_completed',
  FLOW_FAILED = 'flow_failed',
  FLOW_PAUSED = 'flow_paused',
  FLOW_RESUMED = 'flow_resumed',
  EXECUTION_STARTED = 'execution_started',
  EXECUTION_COMPLETED = 'execution_completed',
  EXECUTION_FAILED = 'execution_failed',
  EXECUTION_RETRYING = 'execution_retrying',
  CONNECTION_CONNECTED = 'connection_connected',
  CONNECTION_DISCONNECTED = 'connection_disconnected',
  CONNECTION_ERROR = 'connection_error',
  ALERT_TRIGGERED = 'alert_triggered',
  ALERT_RESOLVED = 'alert_resolved',
  QUOTA_WARNING = 'quota_warning',
  QUOTA_EXCEEDED = 'quota_exceeded',
  CUSTOM = 'custom',
}

export enum WebhookStatus {
  ACTIVE = 'active',
  INACTIVE = 'inactive',
  FAILING = 'failing',
  DISABLED = 'disabled',
}

@Entity('integration_hub_webhooks')
@Index(['hubId', 'status'])
@Index(['organizationId', 'status'])
@Index(['eventTypes'])
export class IntegrationWebhook {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  hubId: string;

  @ManyToOne(() => IntegrationHub, (h) => h.webhooks, { onDelete: 'CASCADE' })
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

  @Column({ type: 'text' })
  url: string;

  @Column({ type: 'simple-json', default: '[]' })
  eventTypes: WebhookEventType[];

  @Column({
    type: 'simple-enum',
    enum: WebhookStatus,
    default: WebhookStatus.ACTIVE,
  })
  status: WebhookStatus;

  @Column({ type: 'simple-json', default: '{}' })
  authentication: {
    type: 'none' | 'basic' | 'bearer' | 'hmac' | 'custom';
    config: Record<string, unknown>;
  };

  @Column({ type: 'simple-json', default: '{}' })
  headers: Record<string, string>;

  @Column({ type: 'simple-json', default: '{}' })
  retryPolicy: {
    enabled: boolean;
    maxRetries: number;
    backoffMs: number;
    backoffMultiplier: number;
    maxBackoffMs: number;
    retryableStatusCodes: number[];
  };

  @Column({ type: 'simple-json', default: '{}' })
  filter: {
    flowIds: string[];
    eventTypes: string[];
    severity: string[];
    customCondition: string | null;
  };

  @Column({ type: 'simple-json', default: '{}' })
  transformation: {
    enabled: boolean;
    template: string | null;
    script: string | null;
    language: 'javascript' | 'python' | 'jsonata' | null;
  };

  @Column({ type: 'simple-json', default: '{}' })
  performance: {
    totalDeliveries: number;
    successfulDeliveries: number;
    failedDeliveries: number;
    averageLatencyMs: number;
    lastDeliveryAt: string | null;
    lastSuccessAt: string | null;
    lastFailureAt: string | null;
    consecutiveFailures: number;
  };

  @Column({ type: 'simple-json', default: '{}' })
  usage: {
    currentMonthDeliveries: number;
    quotaDeliveries: number;
  };

  @Column({ type: 'text', nullable: true })
  lastError: string;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}