import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  Index,
  ManyToOne,
  JoinColumn,
  UpdateDateColumn,
} from 'typeorm';
import { IntegrationConnection } from './integration-connection.entity';
import { IntegrationEndpoint } from './integration-endpoint.entity';

export enum EventStatus {
  RECEIVED = 'RECEIVED',
  PROCESSING = 'PROCESSING',
  PROCESSED = 'PROCESSED',
  FAILED = 'FAILED',
  RETRIED = 'RETRIED',
  DISCARDED = 'DISCARDED',
  ACKNOWLEDGED = 'ACKNOWLEDGED',
}

@Entity('integration_events')
@Index(['organization_id', 'status'])
@Index(['organization_id', 'event_type'])
@Index(['organization_id', 'received_at'])
@Index(['correlation_id'])
@Index(['source_connection_id'])
@Index(['batch_id'])
export class IntegrationEvent {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  @Index()
  organization_id: string;

  @Column({ type: 'uuid' })
  @Index()
  endpoint_id: string;

  @Column({ type: 'uuid', nullable: true })
  @Index()
  source_connection_id?: string;

  @Column({ length: 200 })
  @Index()
  event_type: string;

  @Column({ length: 100 })
  source_system: string;

  @Column({ type: 'enum', enum: EventStatus })
  @Index()
  status: EventStatus;

  @Column({ type: 'timestamp' })
  @Index()
  received_at: Date;

  @Column({ type: 'timestamp', nullable: true })
  processed_at?: Date;

  @Column({ type: 'decimal', precision: 15, scale: 3, nullable: true })
  processing_time_ms?: number;

  @Column({ type: 'uuid', nullable: true })
  @Index()
  correlation_id?: string;

  @Column({ length: 200, nullable: true })
  @Index()
  batch_id?: string;

  @Column({ type: 'decimal', precision: 5, scale: 2, nullable: true })
  retry_count?: number;

  @Column({ type: 'text', nullable: true })
  error_message?: string;

  @Column({ type: 'jsonb', nullable: true })
  context?: Record<string, any>;

  @Column({ type: 'simple-array', nullable: true })
  @Index()
  tags?: string[];

  @Column({ type: 'jsonb', nullable: true })
  metadata?: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  payload?: Record<string, any>;

  @CreateDateColumn()
  @Index()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;

  // Relations
  @ManyToOne(() => IntegrationEndpoint)
  @JoinColumn({ name: 'endpoint_id' })
  endpoint: IntegrationEndpoint;

  @ManyToOne(() => IntegrationConnection, { nullable: true })
  @JoinColumn({ name: 'source_connection_id' })
  sourceConnection: IntegrationConnection;
}