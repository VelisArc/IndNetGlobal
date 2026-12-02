import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
  ManyToOne,
  OneToMany,
  JoinColumn,
} from 'typeorm';
import { IntegrationEndpoint } from './integration-endpoint.entity';

export enum ConnectionStatus {
  CONNECTED = 'CONNECTED',
  DISCONNECTED = 'DISCONNECTED',
  ERROR = 'ERROR',
  TESTING = 'TESTING',
  EXPIRED = 'EXPIRED',
}

export enum ConnectionType {
  STANDARD = 'STANDARD',
  BATCH = 'BATCH',
  STREAMING = 'STREAMING',
  WEBHOOK = 'WEBHOOK',
}

@Entity('integration_connections')
@Index(['organization_id', 'status'])
@Index(['organization_id', 'endpoint_id'])
@Index(['external_system_id'])
export class IntegrationConnection {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  @Index()
  organization_id: string;

  @Column({ type: 'uuid' })
  @Index()
  endpoint_id: string;

  @Column({ length: 200 })
  external_system_id: string;

  @Column({ length: 300 })
  external_system_name: string;

  @Column({ type: 'enum', enum: ConnectionType })
  type: ConnectionType;

  @Column({ type: 'enum', enum: ConnectionStatus })
  status: ConnectionStatus;

  @Column({ type: 'decimal', precision: 15, scale: 3, nullable: true })
  last_sync_position: number;

  @Column({ type: 'timestamp', nullable: true })
  last_sync_at: Date;

  @Column({ type: 'timestamp', nullable: true })
  expires_at: Date;

  @Column({ type: 'jsonb', nullable: true })
  connection_config: {
    polling_interval_ms: number;
    batch_size: number;
    parallel_fetches: number;
    dedup_enabled: boolean;
    dedup_fields: string[];
  };

  @Column({ type: 'jsonb', nullable: true })
  data_mapping: {
    source_field: string;
    target_field: string;
    transformation?: string;
    condition?: string;
  }[];

  @Column({ type: 'jsonb', nullable: true })
  filters: {
    enabled: boolean;
    rules: Record<string, any>;
  };

  @Column({ type: 'jsonb', nullable: true })
  validation_rules: Record<string, any>;

  @Column({ type: 'timestamp', nullable: true })
  last_error_at: Date;

  @Column({ type: 'text', nullable: true })
  last_error_message: string;

  @Column({ default: 0 })
  error_count: number;

  @Column({ type: 'simple-array', nullable: true })
  supported_events: string[];

  @Column({ type: 'jsonb', nullable: true })
  metadata: Record<string, any>;

  @Column({ default: false })
  supports_encryption: boolean;

  @Column({ default: false })
  requires_acknowledgment: boolean;

  @CreateDateColumn()
  @Index()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;

  // Relations
  @ManyToOne(() => IntegrationEndpoint, (endpoint) => endpoint.connections)
  @JoinColumn({ name: 'endpoint_id' })
  endpoint: IntegrationEndpoint;
}