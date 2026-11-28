import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
  ManyToOne,
  JoinColumn,
} from 'typeorm';
import { DeviceEntity } from './device.entity';

export enum CommandType {
  DIRECT = 'direct',
  QUEUED = 'queued',
  SCHEDULED = 'scheduled',
  BROADCAST = 'broadcast',
  MULTICAST = 'multicast',
}

export enum CommandStatus {
  PENDING = 'pending',
  QUEUED = 'queued',
  SENT = 'sent',
  DELIVERED = 'delivered',
  ACKNOWLEDGED = 'acknowledged',
  EXECUTING = 'executing',
  COMPLETED = 'completed',
  FAILED = 'failed',
  TIMEOUT = 'timeout',
  CANCELLED = 'cancelled',
  REJECTED = 'rejected',
}

export enum CommandPriority {
  LOW = 0,
  NORMAL = 50,
  HIGH = 100,
  CRITICAL = 200,
}

export interface CommandPayload {
  method: string;
  params: Record<string, any>;
  schema?: Record<string, any>;
}

export interface CommandResponse {
  success: boolean;
  result?: any;
  error?: {
    code: string;
    message: string;
    details?: any;
  };
  executionTimeMs?: number;
  deviceTimestamp?: Date;
}

export interface CommandOptions {
  timeoutSeconds?: number;
  retryPolicy?: {
    maxRetries: number;
    backoffMs: number;
    backoffMultiplier: number;
  };
  requiresAck?: boolean;
  idempotencyKey?: string;
  scheduledAt?: Date;
  expiresAt?: Date;
}

@Entity('iot_device_commands')
@Index(['deviceId', 'status'])
@Index(['deviceId', 'createdAt'])
@Index(['idempotencyKey'], { unique: true, where: '"idempotency_key" IS NOT NULL' })
@Index(['correlationId'])
export class DeviceCommandEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'device_id' })
  deviceId: string;

  @Column({ name: 'correlation_id', nullable: true })
  correlationId: string;

  @Column({ name: 'idempotency_key', nullable: true })
  idempotencyKey: string;

  @Column({ type: 'enum', enum: CommandType, default: CommandType.DIRECT })
  type: CommandType;

  @Column({ type: 'enum', enum: CommandStatus, default: CommandStatus.PENDING })
  status: CommandStatus;

  @Column({ type: 'enum', enum: CommandPriority, default: CommandPriority.NORMAL })
  priority: CommandPriority;

  @Column({ type: 'jsonb' })
  payload: CommandPayload;

  @Column({ type: 'jsonb', nullable: true })
  options: CommandOptions;

  @Column({ type: 'jsonb', nullable: true })
  response: CommandResponse;

  @Column({ name: 'sent_at', type: 'timestamptz', nullable: true })
  sentAt: Date;

  @Column({ name: 'delivered_at', type: 'timestamptz', nullable: true })
  deliveredAt: Date;

  @Column({ name: 'acknowledged_at', type: 'timestamptz', nullable: true })
  acknowledgedAt: Date;

  @Column({ name: 'completed_at', type: 'timestamptz', nullable: true })
  completedAt: Date;

  @Column({ name: 'error_message', type: 'text', nullable: true })
  errorMessage: string;

  @Column({ name: 'retry_count', default: 0 })
  retryCount: number;

  @Column({ name: 'created_by' })
  createdBy: string;

  @Column({ name: 'updated_by', nullable: true })
  updatedBy: string;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;

  @ManyToOne(() => DeviceEntity, (device) => device.commands)
  @JoinColumn({ name: 'device_id' })
  device: DeviceEntity;
}
