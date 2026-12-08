import {
  Entity,
  Column,
  PrimaryGeneratedColumn,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
  OneToMany,
} from 'typeorm';
import { EventSchema } from './event-schema.entity';
import { StreamProcessor } from './stream-processor.entity';
import { ConsumerGroup } from './consumer-group.entity';

export enum EventStreamStatus {
  ACTIVE = 'active',
  PAUSED = 'paused',
  DEPRECATED = 'deprecated',
  ARCHIVED = 'archived',
}

export enum EventStreamRetentionPolicy {
  TIME_BASED = 'time_based',
  SIZE_BASED = 'size_based',
  COUNT_BASED = 'count_based',
  COMPLIANCE = 'compliance',
}

@Entity('event_streams_v2')
@Index(['name'], { unique: true })
@Index(['status'])
@Index(['category'])
@Index(['tags'])
export class EventStream {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid', nullable: true })
  @Index()
  organizationId: string;

  @Column({ length: 255, unique: true })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ length: 100 })
  category: string;

  @Column({ type: 'jsonb', default: [] })
  tags: string[];

  @Column({
    type: 'enum',
    enum: EventStreamStatus,
    default: EventStreamStatus.ACTIVE,
  })
  status: EventStreamStatus;

  @Column({ type: 'int', default: 1 })
  partitions: number;

  @Column({ type: 'bigint', default: 0 })
  retentionMs: number;

  @Column({ type: 'bigint', default: 1073741824 })
  retentionBytes: number;

  @Column({
    type: 'enum',
    enum: EventStreamRetentionPolicy,
    default: EventStreamRetentionPolicy.TIME_BASED,
  })
  retentionPolicy: EventStreamRetentionPolicy;

  @Column({ type: 'jsonb', nullable: true })
  retentionConfig: {
    complianceRules?: Array<{
      regulation: string;
      retentionDays: number;
      regions?: string[];
    }>;
    tieredStorage?: {
      hotDays: number;
      warmDays: number;
      coldDays: number;
    };
  };

  @Column({ type: 'jsonb', nullable: true })
  schemaCompatibility: {
    level: 'NONE' | 'BACKWARD' | 'FORWARD' | 'FULL' | 'BACKWARD_TRANSITIVE' | 'FORWARD_TRANSITIVE' | 'FULL_TRANSITIVE';
    enforceOnProduce: boolean;
    enforceOnConsume: boolean;
  };

  @Column({ type: 'jsonb', nullable: true })
  encryption: {
    enabled: boolean;
    algorithm?: 'AES-256-GCM' | 'AES-128-GCM' | 'CHACHA20-POLY1305';
    keyRotationDays?: number;
  };

  @Column({ type: 'jsonb', nullable: true })
  compression: {
    enabled: boolean;
    algorithm?: 'gzip' | 'snappy' | 'lz4' | 'zstd';
    level?: number;
  };

  @Column({ type: 'jsonb', nullable: true })
  accessControl: {
    produceRoles?: string[];
    consumeRoles?: string[];
    adminRoles?: string[];
    ipWhitelist?: string[];
    ipBlacklist?: string[];
  };

  @Column({ type: 'jsonb', nullable: true })
  monitoring: {
    alertsEnabled: boolean;
    lagThresholdMs?: number;
    throughputThresholdPerSec?: number;
    errorRateThreshold?: number;
  };

  @Column({ type: 'bigint', default: 0 })
  totalEvents: number;

  @Column({ type: 'bigint', default: 0 })
  totalBytes: number;

  @Column({ type: 'timestamp', nullable: true })
  lastEventAt: Date;

  @Column({ type: 'decimal', precision: 10, scale: 2, default: 0 })
  currentThroughputPerSec: number;

  @Column({ type: 'decimal', precision: 10, scale: 2, default: 0 })
  currentLagMs: number;

  @Column({ type: 'uuid' })
  createdBy: string;

  @Column({ type: 'uuid', nullable: true })
  updatedBy: string;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;

  @OneToMany(() => EventSchema, (schema) => schema.stream)
  schemas: EventSchema[];

  @OneToMany(() => StreamProcessor, (processor) => processor.stream)
  processors: StreamProcessor[];

  @OneToMany(() => ConsumerGroup, (group) => group.stream)
  consumerGroups: ConsumerGroup[];
}