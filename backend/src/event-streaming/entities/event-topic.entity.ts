import {
  Entity,
  PrimaryColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
  OneToMany,
} from 'typeorm';
import { EventSubscription } from './event-subscription.entity';
import { EventMessage } from './event-message.entity';

export enum TopicStatus {
  ACTIVE = 'active',
  INACTIVE = 'inactive',
  MAINTENANCE = 'maintenance',
  DEPRECATED = 'deprecated',
}

export enum CleanupPolicy {
  DELETE = 'delete',
  COMPACT = 'compact',
  COMPACT_DELETE = 'compact,delete',
}

export enum CompressionType {
  NONE = 'none',
  GZIP = 'gzip',
  SNAPPY = 'snappy',
  LZ4 = 'lz4',
  ZSTD = 'zstd',
}

@Entity('event_topics')
@Index(['name'], { unique: true })
@Index(['status'])
@Index(['category'])
@Index(['organizationId'])
export class EventTopic {
  @PrimaryColumn('uuid')
  id: string;

  @Column('uuid', { name: 'organization_id', nullable: true })
  organizationId: string;

  @Column('varchar', { length: 255 })
  name: string;

  @Column('varchar', { length: 100 })
  category: string;

  @Column('text', { nullable: true })
  description: string;

  @Column({ type: 'enum', enum: TopicStatus, default: TopicStatus.ACTIVE })
  status: TopicStatus;

  @Column('int', { default: 1 })
  partitions: number;

  @Column('int', { default: 3 })
  replicationFactor: number;

  @Column({ type: 'enum', enum: CleanupPolicy, default: CleanupPolicy.DELETE })
  cleanupPolicy: CleanupPolicy;

  @Column({ type: 'enum', enum: CompressionType, default: CompressionType.SNAPPY })
  compressionType: CompressionType;

  @Column('bigint', { default: 1073741824 }) // 1GB
  maxMessageBytes: string;

  @Column('bigint', { default: -1 }) // -1 = unlimited
  retentionBytes: string;

  @Column('bigint', { default: 604800000 }) // 7 days in ms
  retentionMs: string;

  @Column('jsonb', { nullable: true })
  config: TopicConfig;

  @Column('jsonb', { nullable: true })
  metadata: Record<string, any>;

  @Column('jsonb', { nullable: true })
  tags: string[];

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;

  @OneToMany(() => EventSubscription, sub => sub.topic)
  subscriptions: EventSubscription[];

  @OneToMany(() => EventMessage, msg => msg.topic)
  messages: EventMessage[];
}

export interface TopicConfig {
  minInsyncReplicas?: number;
  segmentBytes?: number;
  segmentMs?: number;
  flushMessages?: number;
  flushMs?: number;
  preallocate?: boolean;
  indexIntervalBytes?: number;
  minCleanableDirtyRatio?: number;
  deleteRetentionMs?: number;
  fileDeleteDelayMs?: number;
}
