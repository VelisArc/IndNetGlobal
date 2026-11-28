import {
  Entity,
  PrimaryColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
} from 'typeorm';

export enum MessageType {
  TEXT = 'text',
  STRUCTURED = 'structured',
  COMMAND = 'command',
  QUERY = 'query',
  RESPONSE = 'response',
  EVENT = 'event',
  NOTIFICATION = 'notification',
  ALERT = 'alert',
  REQUEST = 'request',
  RESPONSE_ACK = 'response_ack',
  HEARTBEAT = 'heartbeat',
  SYNC = 'sync',
  CUSTOM = 'custom',
}

export enum MessagePriority {
  LOW = 'low',
  NORMAL = 'normal',
  HIGH = 'high',
  CRITICAL = 'critical',
  EMERGENCY = 'emergency',
}

@Entity('agent_messages')
@Index(['fromAgentId', 'toAgentId'])
@Index(['conversationId'])
@Index(['timestamp'])
@Index(['priority'])
export class AgentMessage {
  @PrimaryColumn('uuid')
  id: string;

  @Column('uuid')
  fromAgentId: string;

  @Column('uuid')
  toAgentId: string;

  @Column('uuid', { nullable: true })
  conversationId: string;

  @Column({ type: 'enum', enum: MessageType })
  type: MessageType;

  @Column({ type: 'enum', enum: MessagePriority, default: MessagePriority.NORMAL })
  priority: MessagePriority;

  @Column('jsonb')
  payload: any;

  @Column('jsonb', { nullable: true })
  headers: Record<string, string>;

  @Column('jsonb', { nullable: true })
  metadata: MessageMetadata;

  @Column('jsonb', { nullable: true })
  attachments: Attachment[];

  @Column('jsonb', { nullable: true })
  references: MessageReference[];

  @Column('jsonb', { nullable: true })
  routing: RoutingInfo;

  @Column('jsonb', { nullable: true })
  security: SecurityInfo;

  @Column('jsonb', { nullable: true })
  tracing: TracingInfo;

  @Column('timestamp')
  timestamp: Date;

  @Column('timestamp', { nullable: true })
  deliveredAt: Date;

  @Column('timestamp', { nullable: true })
  readAt: Date;

  @Column('timestamp', { nullable: true })
  acknowledgedAt: Date;

  @Column('boolean', { default: false })
  requiresAck: boolean;

  @Column('boolean', { default: false })
  persistent: boolean;

  @Column('int', { default: 0 })
  ttl: number;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}

export interface MessageMetadata {
  schema: string;
  version: string;
  encoding: 'json' | 'protobuf' | 'msgpack' | 'avro' | 'custom';
  compression: 'none' | 'gzip' | 'lz4' | 'zstd' | 'snappy';
  checksum?: string;
  tags: string[];
  labels: Record<string, string>;
}

export interface Attachment {
  id: string;
  name: string;
  type: 'file' | 'image' | 'audio' | 'video' | 'document' | 'data' | 'model' | 'code' | 'custom';
  mimeType: string;
  size: number;
  hash: string;
  url: string;
  thumbnailUrl?: string;
  metadata?: Record<string, any>;
}

export interface MessageReference {
  messageId: string;
  type: 'reply' | 'forward' | 'reference' | 'mention' | 'attachment' | 'continuation' | 'correction' | 'cancellation';
  relationship: 'parent' | 'child' | 'sibling' | 'related';
}

export interface RoutingInfo {
  route: string[];
  currentHop: number;
  maxHops: number;
  deliveryMode: 'direct' | 'broadcast' | 'multicast' | 'anycast' | 'geocast';
  fallbackRoutes: string[];
  timeout: number;
  retryPolicy: RetryPolicy;
}

export interface RetryPolicy {
  maxAttempts: number;
  backoffMs: number;
  backoffMultiplier: number;
  maxBackoffMs: number;
  retryableErrors: string[];
}

export interface SecurityInfo {
  encrypted: boolean;
  encryptionAlgorithm?: string;
  keyId?: string;
  signature?: string;
  signatureAlgorithm?: string;
  integrityCheck?: string;
  accessControl: AccessControl;
}

export interface AccessControl {
  readableBy: string[];
  writableBy: string[];
  adminOnly: boolean;
  classification: 'public' | 'internal' | 'confidential' | 'restricted' | 'top_secret';
  compartments: string[];
}

export interface TracingInfo {
  traceId: string;
  spanId: string;
  parentSpanId?: string;
  baggage: Record<string, string>;
  sampled: boolean;
  debug: boolean;
}