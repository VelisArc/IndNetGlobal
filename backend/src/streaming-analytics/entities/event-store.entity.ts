import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
} from 'typeorm';

export enum EventStoreStatus {
  ACTIVE = 'active',
  INACTIVE = 'inactive',
  DEGRADED = 'degraded',
  MAINTENANCE = 'maintenance',
}

@Entity('event_stores')
@Index(['organization_id'])
@Index(['stream_name', 'partition'])
export class EventStore {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organization_id: string;

  @Column({ type: 'enum', enum: EventStoreStatus })
  status: EventStoreStatus;

  @Column()
  name: string;

  @Column({ nullable: true })
  description: string;

  @Column({ unique: true })
  stream_name: string;

  @Column({ default: 1 })
  partitions: number;

  @Column({ default: 3 })
  replication_factor: number;

  @Column({ default: 168 })
  retention_hours: number;

  @Column({ default: 67108864 })
  retention_bytes: number;

  @Column({ default: false })
  compaction_enabled: boolean;

  @Column({ default: 1024 })
  segment_size_bytes: number;

  @Column({ default: 8192 })
  max_message_size_bytes: number;

  @Column({ default: 10000 })
  max_messages_per_file: number;

  @Column({ default: 300000 })
  message_ttl_ms: number;

  @Column({ type: 'jsonb' })
  schema: {
    type: 'avro' | 'json' | 'protobuf';
    schema_definition?: string;
    schema_id?: string;
  };

  @Column({ type: 'jsonb' })
  producers: Array<{
    id: string;
    name: string;
    connected_at: Date;
    last_heartbeat: Date;
    message_rate: number;
    bytes_per_second: number;
    status: 'active' | 'inactive' | 'error';
  }>;

  @Column({ type: 'jsonb' })
  consumers: Array<{
    id: string;
    name: string;
    group_id: string;
    partitions_assigned: number;
    lag: number;
    last_commit_offset: number;
    status: 'active' | 'inactive' | 'rebalancing';
    connected_at: Date;
    last_heartbeat: Date;
  }>;

  @Column({ type: 'jsonb' })
  index_config: {
    enabled: boolean;
    fields: string[];
    type: 'btree' | 'hash' | 'gin' | 'gj';
  };

  @Column({ type: 'jsonb' })
  analytics: {
    total_events: number;
    total_bytes: number;
    daily_active_consumers: number;
    peak_throughput_bps: number;
    avg_lag_ms: number;
    retention_compliance: number;
  };

  @Column({ type: 'jsonb', nullable: true })
  query_history: Array<{
    query_id: string;
    executed_at: Date;
    duration_ms: number;
    result_count: number;
    query_text: string;
  }>;

  @Column({ type: 'jsonb' })
  access_control: {
    read_groups: string[];
    write_groups: string[];
    admin_groups: string[];
    audit_logging_enabled: boolean;
  };

  @Column({ type: 'jsonb', nullable: true })
  snapshot_config: {
    enabled: boolean;
    interval_minutes: number;
    retention_days: number;
  };

  @Column({ default: 0 })
  version: number;

  @Column({ nullable: true })
  created_version_offset: number;

  @Column({ nullable: true })
  latest_offset: number;

  @Column({ nullable: true })
  head_timestamp: Date;

  @Column({ nullable: true })
  last_error: string;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}