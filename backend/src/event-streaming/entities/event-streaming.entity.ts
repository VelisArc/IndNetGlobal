import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  ManyToOne,
  JoinColumn,
  Index,
  OneToMany,
} from 'typeorm';
import { Organization } from '../../iam/entities/organization.entity';
import { User } from '../../iam/entities/user.entity';

export enum TopicType {
  EVENT = 'event',
  COMMAND = 'command',
  QUERY = 'query',
  DOCUMENT = 'document',
  SNAPSHOT = 'snapshot',
  LOG = 'log',
  METRIC = 'metric',
  ALERT = 'alert',
}

export enum TopicStatus {
  ACTIVE = 'active',
  INACTIVE = 'inactive',
  DEPRECATED = 'deprecated',
  ARCHIVED = 'archived',
}

export enum PartitionStrategy {
  KEY_HASH = 'key_hash',
  ROUND_ROBIN = 'round_robin',
  STICKY = 'sticky',
  CUSTOM = 'custom',
}

export enum CompressionType {
  NONE = 'none',
  GZIP = 'gzip',
  SNAPPY = 'snappy',
  LZ4 = 'lz4',
  ZSTD = 'zstd',
}

export enum SerializationFormat {
  JSON = 'json',
  AVRO = 'avro',
  PROTOBUF = 'protobuf',
  AVRO_BINARY = 'avro_binary',
  PROTOBUF_BINARY = 'protobuf_binary',
  MESSAGEPACK = 'messagepack',
  CBOR = 'cbor',
}

export enum ConsumerGroupStatus {
  ACTIVE = 'active',
  REBALANCING = 'rebalancing',
  INACTIVE = 'inactive',
  ERROR = 'error',
}

export enum ProcessingGuarantee {
  AT_MOST_ONCE = 'at_most_once',
  AT_LEAST_ONCE = 'at_least_once',
  EXACTLY_ONCE = 'exactly_once',
}

@Entity('es_topics')
@Index(['organization_id', 'topic_type', 'status'])
@Index(['topic_name', 'organization_id'], { unique: true })
export class Topic {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', length: 255 })
  @Index()
  topic_name: string;

  @Column({ type: 'enum', enum: TopicType })
  topic_type: TopicType;

  @Column({ type: 'enum', enum: TopicStatus, default: TopicStatus.ACTIVE })
  status: TopicStatus;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ type: 'int', default: 1 })
  partitions: number;

  @Column({ type: 'int', default: 3 })
  replication_factor: number;

  @Column({ type: 'enum', enum: PartitionStrategy, default: PartitionStrategy.KEY_HASH })
  partition_strategy: PartitionStrategy;

  @Column({ type: 'enum', enum: CompressionType, default: CompressionType.NONE })
  compression: CompressionType;

  @Column({ type: 'enum', enum: SerializationFormat, default: SerializationFormat.JSON })
  serialization: SerializationFormat;

  @Column({ type: 'jsonb', nullable: true })
  schema: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  schema_registry: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  retention_config: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  cleanup_policy: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  metadata: Record<string, any>;

  @Column({ type: 'uuid', nullable: true })
  @Index()
  owner_id: string;

  @ManyToOne(() => User, { nullable: true })
  @JoinColumn({ name: 'owner_id' })
  owner: User;

  @Column({ type: 'uuid' })
  @Index()
  organization_id: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;

  @OneToMany(() => ConsumerGroup, (cg) => cg.topic)
  consumer_groups: ConsumerGroup[];

  @OneToMany(() => TopicMessage, (m) => m.topic)
  messages: TopicMessage[];
}

@Entity('es_consumer_groups')
@Index(['organization_id', 'topic_id', 'status'])
@Index(['group_id', 'organization_id'], { unique: true })
export class ConsumerGroup {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', length: 255 })
  @Index()
  group_id: string;

  @Column({ type: 'uuid' })
  @Index()
  topic_id: string;

  @ManyToOne(() => Topic, (t) => t.consumer_groups)
  @JoinColumn({ name: 'topic_id' })
  topic: Topic;

  @Column({ type: 'enum', enum: ConsumerGroupStatus, default: ConsumerGroupStatus.ACTIVE })
  status: ConsumerGroupStatus;

  @Column({ type: 'enum', enum: ProcessingGuarantee, default: ProcessingGuarantee.AT_LEAST_ONCE })
  processing_guarantee: ProcessingGuarantee;

  @Column({ type: 'int', default: 1 })
  max_poll_records: number;

  @Column({ type: 'int', default: 300000 })
  session_timeout_ms: number;

  @Column({ type: 'int', default: 10000 })
  heartbeat_interval_ms: number;

  @Column({ type: 'jsonb', nullable: true })
  offset_commit_config: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  metadata: Record<string, any>;

  @Column({ type: 'uuid' })
  @Index()
  organization_id: string;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;

  @OneToMany(() => Consumer, (c) => c.consumer_group)
  consumers: Consumer[];
}

@Entity('es_consumers')
@Index(['organization_id', 'consumer_group_id', 'status'])
@Index(['consumer_id', 'organization_id'], { unique: true })
export class Consumer {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', length: 255 })
  @Index()
  consumer_id: string;

  @Column({ type: 'uuid' })
  @Index()
  consumer_group_id: string;

  @ManyToOne(() => ConsumerGroup, (cg) => cg.consumers, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'consumer_group_id' })
  consumer_group: ConsumerGroup;

  @Column({ type: 'enum', enum: ['ACTIVE', 'INACTIVE', 'REBALANCING', 'ERROR'], default: 'ACTIVE' })
  status: string;

  @Column({ type: 'jsonb', nullable: true })
  assigned_partitions: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  lag_info: Record<string, any>;

  @Column({ type: 'timestamp', nullable: true })
  last_poll: Date;

  @Column({ type: 'jsonb', nullable: true })
  metadata: Record<string, any>;

  @Column({ type: 'uuid' })
  @Index()
  organization_id: string;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}

@Entity('es_topic_messages')
@Index(['topic_id', 'partition', 'offset'])
@Index(['topic_id', 'timestamp'])
@Index(['key'])
export class TopicMessage {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  @Index()
  topic_id: string;

  @ManyToOne(() => Topic, (t) => t.messages, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'topic_id' })
  topic: Topic;

  @Column({ type: 'int' })
  partition: number;

  @Column({ type: 'bigint' })
  offset: number;

  @Column({ type: 'varchar', length: 500, nullable: true })
  key: string;

  @Column({ type: 'jsonb' })
  value: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  headers: Record<string, any>;

  @Column({ type: 'timestamp' })
  timestamp: Date;

  @Column({ type: 'bigint' })
  timestamp_ms: number;

  @Column({ type: 'int', default: 0 })
  leader_epoch: number;

  @Column({ type: 'uuid' })
  @Index()
  organization_id: string;

  @CreateDateColumn()
  created_at: Date;
}

export enum SchemaType {
  AVRO = 'avro',
  PROTOBUF = 'protobuf',
  JSON_SCHEMA = 'json_schema',
}

export enum SchemaStatus {
  ACTIVE = 'active',
  DEPRECATED = 'deprecated',
  DELETED = 'deleted',
}

@Entity('es_schemas')
@Index(['organization_id', 'schema_type', 'status'])
@Index(['subject', 'version', 'organization_id'], { unique: true })
export class Schema {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', length: 255 })
  @Index()
  subject: string;

  @Column({ type: 'int' })
  version: number;

  @Column({ type: 'enum', enum: SchemaType })
  schema_type: SchemaType;

  @Column({ type: 'enum', enum: SchemaStatus, default: SchemaStatus.ACTIVE })
  status: SchemaStatus;

  @Column({ type: 'text' })
  schema_definition: string;

  @Column({ type: 'jsonb', nullable: true })
  schema_metadata: Record<string, any>;

  @Column({ type: 'uuid', nullable: true })
  @Index()
  created_by_id: string;

  @ManyToOne(() => User, { nullable: true })
  @JoinColumn({ name: 'created_by_id' })
  created_by: User;

  @Column({ type: 'uuid', nullable: true })
  @Index()
  referenced_schema_id: string;

  @ManyToOne(() => Schema, { nullable: true })
  @JoinColumn({ name: 'referenced_schema_id' })
  referenced_schema: Schema;

  @Column({ type: 'jsonb', nullable: true })
  compatibility: Record<string, any>;

  @Column({ type: 'uuid' })
  @Index()
  organization_id: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}

export enum ConnectorType {
  SOURCE = 'source',
  SINK = 'sink',
}

export enum ConnectorStatus {
  RUNNING = 'running',
  PAUSED = 'paused',
  FAILED = 'failed',
  STOPPED = 'stopped',
  DEGRADED = 'degraded',
}

@Entity('es_connectors')
@Index(['organization_id', 'connector_type', 'status'])
@Index(['connector_name', 'organization_id'], { unique: true })
export class Connector {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', length: 255 })
  @Index()
  connector_name: string;

  @Column({ type: 'enum', enum: ConnectorType })
  connector_type: ConnectorType;

  @Column({ type: 'enum', enum: ConnectorStatus, default: ConnectorStatus.STOPPED })
  status: ConnectorStatus;

  @Column({ type: 'varchar', length: 255 })
  connector_class: string;

  @Column({ type: 'jsonb', nullable: true })
  config: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  tasks_config: Record<string, any>;

  @Column({ type: 'int', default: 1 })
  tasks_max: number;

  @Column({ type: 'jsonb', nullable: true })
  topics: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  transforms: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  metadata: Record<string, any>;

  @Column({ type: 'uuid' })
  @Index()
  organization_id: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}

export enum StreamProcessingType {
  FILTER = 'filter',
  MAP = 'map',
  FLATMAP = 'flatmap',
  AGGREGATE = 'aggregate',
  JOIN = 'join',
  WINDOW = 'window',
  ENRICH = 'enrich',
  TRANSFORM = 'transform',
  CUSTOM = 'custom',
}

export enum StreamProcessingStatus {
  RUNNING = 'running',
  PAUSED = 'paused',
  FAILED = 'failed',
  STOPPED = 'stopped',
}

@Entity('es_stream_processors')
@Index(['organization_id', 'status'])
@Index(['processor_name', 'organization_id'], { unique: true })
export class StreamProcessor {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', length: 255 })
  @Index()
  processor_name: string;

  @Column({ type: 'enum', enum: StreamProcessingType })
  processing_type: StreamProcessingType;

  @Column({ type: 'enum', enum: StreamProcessingStatus, default: StreamProcessingStatus.STOPPED })
  status: StreamProcessingStatus;

  @Column({ type: 'jsonb', nullable: true })
  topology: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  source_topics: string[];

  @Column({ type: 'jsonb', nullable: true })
  sink_topics: string[];

  @Column({ type: 'jsonb', nullable: true })
  processing_logic: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  window_config: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  state_store_config: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  metadata: Record<string, any>;

  @Column({ type: 'uuid' })
  @Index()
  organization_id: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}