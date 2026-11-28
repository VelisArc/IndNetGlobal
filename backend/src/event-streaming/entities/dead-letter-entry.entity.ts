import {
  Entity,
  PrimaryColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
} from 'typeorm';

export enum DeadLetterStatus {
  PENDING = 'pending',
  RETRYING = 'retrying',
  RESOLVED = 'resolved',
  ARCHIVED = 'archived',
  DISCARDED = 'discarded',
}

@Entity('dead_letter_entries')
@Index(['originalTopic', 'status'])
@Index(['subscriptionId', 'status'])
@Index(['organizationId', 'status'])
@Index(['createdAt'])
export class DeadLetterEntry {
  @PrimaryColumn('uuid')
  id: string;

  @Column('uuid')
  organizationId: string;

  @Column('uuid')
  originalTopicId: string;

  @Column('varchar', { length: 255 })
  originalTopic: string;

  @Column('uuid', { nullable: true })
  subscriptionId: string;

  @Column('uuid', { nullable: true })
  originalMessageId: string;

  @Column('int', { nullable: true })
  originalPartition: number;

  @Column('bigint', { nullable: true })
  originalOffset: string;

  @Column('varchar', { length: 255, nullable: true })
  originalKey: string;

  @Column('jsonb')
  originalHeaders: Record<string, string>;

  @Column('jsonb')
  originalPayload: any;

  @Column('jsonb')
  error: ErrorDetails;

  @Column('jsonb', { nullable: true })
  retryHistory: RetryAttempt[];

  @Column('int', { default: 0 })
  retryCount: number;

  @Column('int', { default: 3 })
  maxRetries: number;

  @Column({ type: 'enum', enum: DeadLetterStatus, default: DeadLetterStatus.PENDING })
  status: DeadLetterStatus;

  @Column('jsonb', { nullable: true })
  resolution: ResolutionDetails;

  @Column('uuid', { nullable: true })
  resolvedBy: string;

  @Column('timestamp', { nullable: true })
  resolvedAt: Date;

  @Column('timestamp', { nullable: true })
  nextRetryAt: Date;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}

export interface ErrorDetails {
  type: string;
  message: string;
  code?: string;
  stack?: string;
  cause?: string;
  context?: Record<string, any>;
}

export interface RetryAttempt {
  attempt: number;
  timestamp: Date;
  error?: ErrorDetails;
  success: boolean;
  latencyMs?: number;
}

export interface ResolutionDetails {
  action: 'retry' | 'skip' | 'modify_payload' | 'redirect' | 'manual';
  modifiedPayload?: any;
  redirectTopic?: string;
  notes?: string;
}
