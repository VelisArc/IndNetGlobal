// =============================================================================
// Event Streaming Platform Types - Industry-Grade Event Streaming & Processing
// =============================================================================

// ==================== Event Stream Types ====================

export enum EventStreamType {
  KAFKA = 'kafka',
  PULSAR = 'pulsar',
  REDIS_STREAMS = 'redis_streams',
  AWS_KINESIS = 'aws_kinesis',
  AZURE_EVENT_HUBS = 'azure_eventhubs',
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
  JSON = 'json',
  AVRO = 'avro',
  PROTOBUF = 'protobuf',
  MESSAGE_PACK = 'messagepack',
  PARQUET = 'parquet',
  CUSTOM = 'custom',
}

// ==================== Event Stream ====================

export interface EventStream {
  id: string;
  organizationId: string;
  name: string;
  description?: string;
  streamType: EventStreamType;
  status: EventStreamStatus;
  partitionCount: number;
  replicationFactor: number;
  connectionConfig?: Record<string, any>;
  clusterConfig?: Record<string, any>;
  topicConfig?: Record<string, any>;
  defaultSerialization?: EventSerializationFormat;
  schemaRegistryConfig?: Record<string, any>;
  retentionConfig?: Record<string, any>;
  compressionConfig?: Record<string, any>;
  securityConfig?: Record<string, any>;
  messagesProduced?: number;
  messagesConsumed?: number;
  bytesProduced?: number;
  bytesConsumed?: number;
  produceLatencyP50Ms?: number;
  produceLatencyP99Ms?: number;
  consumeLatencyP50Ms?: number;
  consumeLatencyP99Ms?: number;
  lastProducedAt?: Date;
  lastConsumedAt?: Date;
  createdById?: string;
  tags?: string[];
  metadata?: Record<string, any>;
  createdAt: Date;
  updatedAt: Date;
  deletedAt?: Date;
}

// ==================== Event Topic ====================

export interface EventStreamTopic {
  id: string;
  streamId: string;
  name: string;
  description?: string;
  partitionCount: number;
  replicationFactor: number;
  status: string;
  topicConfig?: Record<string, any>;
  serializationFormat?: EventSerializationFormat;
  schemaId?: string;
  schema?: Record<string, any>;
  retentionConfig?: Record<string, any>;
  messageCount?: number;
  sizeBytes?: number;
  lastMessageAt?: Date;
  tags?: string[];
  metadata?: Record<string, any>;
  createdAt: Date;
  updatedAt: Date;
}

// ==================== Event Schema ====================

export interface EventStreamSchema {
  id: string;
  topicId: string;
  format: EventSerializationFormat;
  schemaDefinition: string;
  version: number;
  isLatest: boolean;
  parsedSchema?: Record<string, any>;
  compatibility?: Record<string, any>;
  metadata?: Record<string, any>;
  createdAt: Date;
  updatedAt: Date;
}

// ==================== Consumer Group ====================

export interface EventStreamConsumerGroup {
  id: string;
  streamId: string;
  name: string;
  description?: string;
  config?: Record<string, any>;
  subscribedTopics?: string[];
  status: string;
  memberCount?: number;
  lag?: number;
  consumeRatePerSec?: number;
  lastOffsetCommitAt?: Date;
  tags?: string[];
  metadata?: Record<string, any>;
  createdAt: Date;
  updatedAt: Date;
}

// ==================== Connector ====================

export enum EventStreamConnectorType {
  SOURCE = 'source',
  SINK = 'sink',
}

export enum EventStreamConnectorStatus {
  CREATING = 'creating',
  RUNNING = 'running',
  PAUSED = 'paused',
  FAILED = 'failed',
  DELETED = 'deleted',
}

export interface EventStreamConnector {
  id: string;
  organizationId: string;
  streamId?: string;
  name: string;
  description?: string;
  connectorType: EventStreamConnectorType;
  connectorClass: string;
  config?: Record<string, any>;
  transformationConfig?: Record<string, any>;
  errorConfig?: Record<string, any>;
  tasksMax?: number;
  status: EventStreamConnectorStatus;
  runningTasks?: number;
  messagesProcessed?: number;
  messagesFailed?: number;
  lastError?: string;
  lastErrorAt?: Date;
  tags?: string[];
  metadata?: Record<string, any>;
  createdAt: Date;
  updatedAt: Date;
}

// ==================== Processing Job ====================

export enum EventStreamProcessingJobStatus {
  CREATED = 'created',
  RUNNING = 'running',
  COMPLETED = 'completed',
  FAILED = 'failed',
  CANCELLED = 'cancelled',
}

export interface EventStreamProcessingJob {
  id: string;
  organizationId: string;
  streamId?: string;
  name: string;
  description?: string;
  processingEngine: string;
  status: EventStreamProcessingJobStatus;
  sqlQuery?: string;
  jobConfig?: Record<string, any>;
  inputTopics?: string[];
  outputTopics?: string[];
  processingLogic?: Record<string, any>;
  startedAt?: Date;
  completedAt?: Date;
  error?: string;
  tags?: string[];
  metadata?: Record<string, any>;
  createdAt: Date;
  updatedAt: Date;
}

// ==================== Event Message ====================

export interface EventStreamMessage {
  id: string;
  topicId: string;
  partition: number;
  offset: number;
  key?: string;
  value: Record<string, any>;
  headers?: Record<string, string>;
  timestamp: Date;
  serializedSize?: number;
  consumerGroupId?: string;
  consumedAt?: Date;
  status: string;
}

// ==================== Dashboard ====================

export interface EventStreamDashboard {
  totalStreams: number;
  activeStreams: number;
  pausedStreams: number;
  totalTopics: number;
  totalMessages: number;
  totalBytes: number;
  avgProduceLatencyMs: number;
  avgConsumeLatencyMs: number;
  connectors: {
    total: number;
    running: number;
    paused: number;
    failed: number;
  };
  processingJobs: {
    total: number;
    running: number;
    completed: number;
    failed: number;
  };
  generatedAt: Date;
}

// ==================== List Filters ====================

export interface EventStreamListFilters {
  status?: EventStreamStatus;
  streamType?: EventStreamType;
  search?: string;
  page?: number;
  limit?: number;
  sortBy?: string;
  sortOrder?: 'ASC' | 'DESC';
}

export interface EventTopicListFilters {
  status?: string;
  search?: string;
  page?: number;
  limit?: number;
}

export interface EventConnectorListFilters {
  status?: EventStreamConnectorStatus;
  connectorType?: EventStreamConnectorType;
  streamId?: string;
  search?: string;
  page?: number;
  limit?: number;
}

export interface EventProcessingJobListFilters {
  status?: EventStreamProcessingJobStatus;
  streamId?: string;
  search?: string;
  page?: number;
  limit?: number;
}

// ==================== Create DTOs ====================

export interface CreateEventStreamDto {
  name: string;
  description?: string;
  streamType: EventStreamType;
  partitionCount?: number;
  replicationFactor?: number;
  connectionConfig?: Record<string, any>;
  clusterConfig?: Record<string, any>;
  topicConfig?: Record<string, any>;
  defaultSerialization?: EventSerializationFormat;
  schemaRegistryConfig?: Record<string, any>;
  retentionConfig?: Record<string, any>;
  compressionConfig?: Record<string, any>;
  securityConfig?: Record<string, any>;
  tags?: string[];
  metadata?: Record<string, any>;
}

export interface CreateEventStreamTopicDto {
  name: string;
  description?: string;
  partitionCount?: number;
  replicationFactor?: number;
  topicConfig?: Record<string, any>;
  serializationFormat?: EventSerializationFormat;
  schemaId?: string;
  schema?: Record<string, any>;
  retentionConfig?: Record<string, any>;
  tags?: string[];
  metadata?: Record<string, any>;
}

export interface CreateEventStreamSchemaDto {
  format: EventSerializationFormat;
  schemaDefinition: string;
  parsedSchema?: Record<string, any>;
  compatibility?: Record<string, any>;
  metadata?: Record<string, any>;
}

export interface CreateEventStreamConsumerGroupDto {
  name: string;
  description?: string;
  config?: Record<string, any>;
  subscribedTopics?: string[];
  tags?: string[];
  metadata?: Record<string, any>;
}

export interface CreateEventStreamConnectorDto {
  name: string;
  description?: string;
  streamId?: string;
  connectorType: 'source' | 'sink';
  connectorClass: string;
  config?: Record<string, any>;
  transformationConfig?: Record<string, any>;
  errorConfig?: Record<string, any>;
  tasksMax?: number;
  tags?: string[];
  metadata?: Record<string, any>;
}

export interface CreateEventStreamProcessingJobDto {
  name: string;
  description?: string;
  streamId?: string;
  processingEngine: 'flink' | 'ksql' | 'spark' | 'custom';
  sqlQuery?: string;
  jobConfig?: Record<string, any>;
  inputTopics?: string[];
  outputTopics?: string[];
  processingLogic?: Record<string, any>;
  tags?: string[];
  metadata?: Record<string, any>;
}

// =================/// Enums for UI ====================

export const getEventStreamTypes = (): { value: EventStreamType; label: string }[] => [
  { value: EventStreamType.KAFKA, label: 'Apache Kafka' },
  { value: EventStreamType.GOOGLE_PUBSUB, label: 'Google Pub/Sub' },
  { value: EventStreamType.NATS, label: 'NATS JetStream' },
  { value: EventStreamType.RABBITMQ, label: 'RabbitMQ' },
  { value: EventStreamType.REDIS_STREAMS, label: 'Redis Stream' },
  { value: EventStreamType.AWS_KINESIS, label: 'AWS Kinesis' },
  { value: EventStreamType.AZURE_EVENT_HUBS, label: 'Azure Event Hubs' },
  { value: EventStreamType.CUSTOM, label: 'Custom Connector' },
];

export const getEventStreamStatuses = (): { value: EventStreamStatus; label: string; color: string }[] => [
  { value: EventStreamStatus.CREATING, label: 'Creating', color: 'blue' },
  { value: EventStreamStatus.ACTIVE, label: 'Active', color: 'green' },
  { value: EventStreamStatus.PAUSED, label: 'Paused', color: 'orange' },
  { value: EventStreamStatus.ERROR, label: 'Failed', color: 'red' },
  { value: EventStreamStatus.DELETING, label: 'Deleting', color: 'gray' },
];

export const getEventSerializationFormats = (): { value: EventSerializationFormat; label: string }[] => [
  { value: EventSerializationFormat.JSON, label: 'JSON' },
  { value: EventSerializationFormat.AVRO, label: 'Avro' },
  { value: EventSerializationFormat.PROTOBUF, label: 'Protocol Buffers' },
  { value: EventSerializationFormat.MESSAGE_PACK, label: 'MessagePack' },
  { value: EventSerializationFormat.CUSTOM, label: 'Custom' },
];

export const getEventStreamConnectorTypes = (): { value: EventStreamConnectorType; label: string }[] => [
  { value: EventStreamConnectorType.SOURCE, label: 'Source (Ingest)' },
  { value: EventStreamConnectorType.SINK, label: 'Sink (Export)' },
];

export const getEventStreamConnectorStatuses = (): { value: EventStreamConnectorStatus; label: string; color: string }[] => [
  { value: EventStreamConnectorStatus.CREATING, label: 'Creating', color: 'blue' },
  { value: EventStreamConnectorStatus.RUNNING, label: 'Running', color: 'green' },
  { value: EventStreamConnectorStatus.PAUSED, label: 'Paused', color: 'orange' },
  { value: EventStreamConnectorStatus.FAILED, label: 'Failed', color: 'red' },
  { value: EventStreamConnectorStatus.DELETED, label: 'Deleted', color: 'gray' },
];