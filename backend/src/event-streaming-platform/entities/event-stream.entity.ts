import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  ManyToOne,
  JoinColumn,
  OneToMany,
  Index,
  Unique,
} from 'typeorm';
import { Organization } from '../../iam/entities/organization.entity';
import { User } from '../../iam/entities/user.entity';

export enum EventStreamType {
  KAFKA = 'kafka',
  PULSAR = 'pulsar',
  REDIS_STREAMS = 'redis_streams',
  AWS_KINESIS = 'aws_kinesis',
  AZURE_EVENT_HUBS = 'azure_event_hubs',
  GOOGLE_PUBSUB = 'google_pubsub',
  NATS = 'nats',
  RABBITMQ = 'rabbitmq',
  CUSTOM = 'custom',
}

export enum EventStreamStatus {
  CREATING = 'creating',
  ACTIVE = 'active',
  PAUSED = 'paused',
  DEGRADED = 'degraded',
  MAINTENANCE = 'maintenance',
  DELETING = 'deleting',
  DELETED = 'deleted',
  ERROR = 'error',
}

export enum EventSerializationFormat {
  AVRO = 'avro',
  PROTOBUF = 'protobuf',
  JSON = 'json',
  MESSAGEPACK = 'messagepack',
  PARQUET = 'parquet',
  CUSTOM = 'custom',
}

@Entity('event_streams')
@Index(['organizationId', 'name'], { unique: true })
@Index(['organizationId', 'status'])
@Index(['streamType', 'status'])
export class EventStream {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organizationId: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ length: 255 })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ type: 'enum', enum: EventStreamType })
  streamType: EventStreamType;

  @Column({ type: 'enum', enum: EventStreamStatus, default: EventStreamStatus.CREATING })
  status: EventStreamStatus;

  @Column({ type: 'jsonb', nullable: true })
  connectionConfig: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  clusterConfig: Record<string, any>;

  @Column({ type: 'int', default: 1 })
  partitionCount: number;

  @Column({ type: 'int', default: 1 })
  replicationFactor: number;

  @Column({ type: 'jsonb', nullable: true })
  topicConfig: Record<string, any>;

  @Column({ type: 'enum', enum: EventSerializationFormat, default: EventSerializationFormat.JSON })
  defaultSerialization: EventSerializationFormat;

  @Column({ type: 'jsonb', nullable: true })
  schemaRegistryConfig: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  retentionConfig: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  compressionConfig: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  securityConfig: Record<string, any>;

  @Column({ type: 'bigint', default: 0 })
  messagesProduced: number;

  @Column({ type: 'bigint', default: 0 })
  messagesConsumed: number;

  @Column({ type: 'bigint', default: 0 })
  bytesProduced: number;

  @Column({ type: 'bigint', default: 0 })
  bytesConsumed: number;

  @Column({ type: 'float', default: 0 })
  produceLatencyP50Ms: number;

  @Column({ type: 'float', default: 0 })
  produceLatencyP99Ms: number;

  @Column({ type: 'float', default: 0 })
  consumeLatencyP50Ms: number;

  @Column({ type: 'float', default: 0 })
  consumeLatencyP99Ms: number;

  @Column({ type: 'timestamp with time zone', nullable: true })
  lastProducedAt: Date;

  @Column({ type: 'timestamp with time zone', nullable: true })
  lastConsumedAt: Date;

  @Column({ type: 'uuid', nullable: true })
  createdById: string;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'created_by_id' })
  createdBy: User;

  @Column({ type: 'jsonb', nullable: true })
  tags: string[];

  @Column({ type: 'jsonb', nullable: true })
  metadata: Record<string, any>;

  @OneToMany(() => EventStreamTopic, (topic) => topic.stream)
  topics: EventStreamTopic[];

  @OneToMany(() => EventStreamConsumerGroup, (cg) => cg.stream)
  consumerGroups: EventStreamConsumerGroup[];

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;

  @Column({ type: 'timestamp with time zone', nullable: true })
  deletedAt: Date;
}

@Entity('event_stream_topics')
@Index(['streamId', 'name'], { unique: true })
@Index(['streamId', 'status'])
export class EventStreamTopic {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  streamId: string;

  @ManyToOne(() => EventStream, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'stream_id' })
  stream: EventStream;

  @Column({ length: 255 })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ type: 'int', default: 1 })
  partitionCount: number;

  @Column({ type: 'int', default: 1 })
  replicationFactor: number;

  @Column({ type: 'enum', enum: ['active', 'paused', 'deleting', 'deleted'], default: 'active' })
  status: string;

  @Column({ type: 'jsonb', nullable: true })
  topicConfig: Record<string, any>;

  @Column({ type: 'enum', enum: EventSerializationFormat, nullable: true })
  serializationFormat: EventSerializationFormat;

  @Column({ type: 'text', nullable: true })
  schemaId: string;

  @Column({ type: 'jsonb', nullable: true })
  schema: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  retentionConfig: Record<string, any>;

  @Column({ type: 'bigint', default: 0 })
  messageCount: number;

  @Column({ type: 'bigint', default: 0 })
  sizeBytes: number;

  @Column({ type: 'timestamp with time zone', nullable: true })
  lastMessageAt: Date;

  @Column({ type: 'jsonb', nullable: true })
  tags: string[];

  @Column({ type: 'jsonb', nullable: true })
  metadata: Record<string, any>;

  @OneToMany(() => EventStreamSchema, (schema) => schema.topic)
  schemas: EventStreamSchema[];

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}

@Entity('event_stream_schemas')
@Index(['topicId', 'version'], { unique: true })
@Index(['topicId', 'isLatest'])
export class EventStreamSchema {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  topicId: string;

  @ManyToOne(() => EventStreamTopic, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'topic_id' })
  topic: EventStreamTopic;

  @Column({ type: 'int' })
  version: number;

  @Column({ type: 'enum', enum: EventSerializationFormat })
  format: EventSerializationFormat;

  @Column({ type: 'text' })
  schemaDefinition: string;

  @Column({ type: 'jsonb', nullable: true })
  parsedSchema: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  compatibility: Record<string, any>;

  @Column({ type: 'boolean', default: false })
  isLatest: boolean;

  @Column({ type: 'uuid', nullable: true })
  createdById: string;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'created_by_id' })
  createdBy: User;

  @Column({ type: 'jsonb', nullable: true })
  metadata: Record<string, any>;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;
}

@Entity('event_stream_consumer_groups')
@Index(['streamId', 'name'], { unique: true })
@Index(['streamId', 'status'])
export class EventStreamConsumerGroup {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  streamId: string;

  @ManyToOne(() => EventStream, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'stream_id' })
  stream: EventStream;

  @Column({ length: 255 })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ type: 'enum', enum: ['active', 'inactive', 'rebalancing', 'error'], default: 'inactive' })
  status: string;

  @Column({ type: 'jsonb', nullable: true })
  config: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  subscribedTopics: string[];

  @Column({ type: 'int', default: 0 })
  memberCount: number;

  @Column({ type: 'bigint', default: 0 })
  lag: number;

  @Column({ type: 'float', default: 0 })
  consumeRatePerSec: number;

  @Column({ type: 'timestamp with time zone', nullable: true })
  lastOffsetCommitAt: Date;

  @Column({ type: 'jsonb', nullable: true })
  memberAssignments: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  tags: string[];

  @Column({ type: 'jsonb', nullable: true })
  metadata: Record<string, any>;

  @OneToMany(() => EventStreamConsumer, (consumer) => consumer.consumerGroup)
  consumers: EventStreamConsumer[];

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}

@Entity('event_stream_consumers')
@Index(['consumerGroupId', 'consumerId'], { unique: true })
export class EventStreamConsumer {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  consumerGroupId: string;

  @ManyToOne(() => EventStreamConsumerGroup, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'consumer_group_id' })
  consumerGroup: EventStreamConsumerGroup;

  @Column({ length: 255 })
  consumerId: string;

  @Column({ type: 'text', nullable: true })
  clientId: string;

  @Column({ type: 'text', nullable: true })
  host: string;

  @Column({ type: 'jsonb', nullable: true })
  assignedPartitions: Record<string, any>;

  @Column({ type: 'bigint', default: 0 })
  lag: number;

  @Column({ type: 'timestamp with time zone', nullable: true })
  lastHeartbeatAt: Date;

  @Column({ type: 'jsonb', nullable: true })
  metadata: Record<string, any>;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}

export enum EventStreamConnectorType {
  SOURCE = 'source',
  SINK = 'sink',
}

export enum EventStreamConnectorStatus {
  CREATING = 'creating',
  RUNNING = 'running',
  PAUSED = 'paused',
  FAILED = 'failed',
  DELETING = 'deleting',
  DELETED = 'deleted',
}

@Entity('event_stream_connectors')
@Index(['organizationId', 'name'], { unique: true })
@Index(['organizationId', 'status'])
@Index(['connectorType', 'status'])
export class EventStreamConnector {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organizationId: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ type: 'uuid', nullable: true })
  streamId: string;

  @ManyToOne(() => EventStream, { nullable: true })
  @JoinColumn({ name: 'stream_id' })
  stream: EventStream;

  @Column({ length: 255 })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ type: 'enum', enum: EventStreamConnectorType })
  connectorType: EventStreamConnectorType;

  @Column({ type: 'enum', enum: EventStreamConnectorStatus, default: EventStreamConnectorStatus.CREATING })
  status: EventStreamConnectorStatus;

  @Column({ length: 100 })
  connectorClass: string;

  @Column({ type: 'jsonb', nullable: true })
  config: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  transformationConfig: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  errorConfig: Record<string, any>;

  @Column({ type: 'int', default: 1 })
  tasksMax: number;

  @Column({ type: 'int', default: 0 })
  runningTasks: number;

  @Column({ type: 'bigint', default: 0 })
  messagesProcessed: number;

  @Column({ type: 'bigint', default: 0 })
  messagesFailed: number;

  @Column({ type: 'text', nullable: true })
  lastError: string;

  @Column({ type: 'timestamp with time zone', nullable: true })
  lastErrorAt: Date;

  @Column({ type: 'uuid', nullable: true })
  createdById: string;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'created_by_id' })
  createdBy: User;

  @Column({ type: 'jsonb', nullable: true })
  tags: string[];

  @Column({ type: 'jsonb', nullable: true })
  metadata: Record<string, any>;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}

@Entity('event_stream_processing_jobs')
@Index(['organizationId', 'name'], { unique: true })
@Index(['organizationId', 'status'])
export class EventStreamProcessingJob {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organizationId: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ type: 'uuid', nullable: true })
  streamId: string;

  @ManyToOne(() => EventStream, { nullable: true })
  @JoinColumn({ name: 'stream_id' })
  stream: EventStream;

  @Column({ length: 255 })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ type: 'enum', enum: ['flink', 'ksql', 'spark', 'custom'], default: 'flink' })
  processingEngine: string;

  @Column({ type: 'enum', enum: ['created', 'running', 'paused', 'failed', 'completed', 'cancelled'], default: 'created' })
  status: string;

  @Column({ type: 'text', nullable: true })
  sqlQuery: string;

  @Column({ type: 'jsonb', nullable: true })
  jobConfig: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  inputTopics: string[];

  @Column({ type: 'jsonb', nullable: true })
  outputTopics: string[];

  @Column({ type: 'jsonb', nullable: true })
  processingLogic: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  metrics: Record<string, any>;

  @Column({ type: 'text', nullable: true })
  jobId: string;

  @Column({ type: 'timestamp with time zone', nullable: true })
  startedAt: Date;

  @Column({ type: 'timestamp with time zone', nullable: true })
  completedAt: Date;

  @Column({ type: 'uuid', nullable: true })
  createdById: string;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'created_by_id' })
  createdBy: User;

  @Column({ type: 'jsonb', nullable: true })
  tags: string[];

  @Column({ type: 'jsonb', nullable: true })
  metadata: Record<string, any>;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}

@Entity('event_stream_messages')
@Index(['topicId', 'partition', 'offset'], { unique: true })
@Index(['organizationId', 'publishedAt'])
export class EventStreamMessage {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organizationId: string;

  @Column({ type: 'uuid' })
  streamId: string;

  @Column({ type: 'uuid' })
  topicId: string;

  @Column({ type: 'int' })
  partition: number;

  @Column({ type: 'bigint' })
  offset: number;

  @Column({ type: 'text', nullable: true })
  key: string;

  @Column({ type: 'jsonb' })
  value: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  headers: Record<string, string>;

  @Column({ type: 'timestamp with time zone' })
  publishedAt: Date;
}
