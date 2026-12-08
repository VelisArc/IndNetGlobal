import {
  Entity,
  Column,
  PrimaryGeneratedColumn,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
  ManyToOne,
  JoinColumn,
  OneToMany,
} from 'typeorm';
import { EventStream } from './event-stream.entity';

export enum ConsumerGroupStatus {
  ACTIVE = 'active',
  INACTIVE = 'inactive',
  REBALANCING = 'rebalancing',
  ERROR = 'error',
}

export enum OffsetCommitMode {
  AUTO = 'auto',
  MANUAL = 'manual',
  TRANSACTIONAL = 'transactional',
}

@Entity('consumer_groups')
@Index(['streamId', 'groupId'], { unique: true })
@Index(['streamId', 'status'])
@Index(['groupId'])
export class ConsumerGroup {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid', nullable: true })
  @Index()
  organizationId: string;

  @Column({ type: 'uuid' })
  streamId: string;

  @ManyToOne(() => EventStream, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'stream_id' })
  stream: EventStream;

  @Column({ length: 255 })
  groupId: string;

  @Column({ length: 255, nullable: true })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({
    type: 'enum',
    enum: ConsumerGroupStatus,
    default: ConsumerGroupStatus.ACTIVE,
  })
  status: ConsumerGroupStatus;

  @Column({
    type: 'enum',
    enum: OffsetCommitMode,
    default: OffsetCommitMode.AUTO,
  })
  offsetCommitMode: OffsetCommitMode;

  @Column({ type: 'int', default: 5000 })
  autoCommitIntervalMs: number;

  @Column({ type: 'int', default: 30000 })
  sessionTimeoutMs: number;

  @Column({ type: 'int', default: 10000 })
  heartbeatIntervalMs: number;

  @Column({ type: 'int', default: 500 })
  maxPollRecords: number;

  @Column({ type: 'int', default: 300000 })
  maxPollIntervalMs: number;

  @Column({ type: 'varchar', length: 20, default: 'earliest' })
  offsetResetPolicy: 'earliest' | 'latest' | 'none';

  @Column({ type: 'boolean', default: true })
  enableAutoOffsetReset: boolean;

  @Column({ type: 'jsonb', nullable: true })
  subscription: {
    topics: string[];
    pattern?: string;
    partitionAssignmentStrategy?: 'RANGE' | 'ROUND_ROBIN' | 'STICKY' | 'COOPERATIVE_STICKY';
  };

  @Column({ type: 'jsonb', nullable: true })
  lagMonitoring: {
    enabled: boolean;
    alertThresholdMs: number;
    checkIntervalMs: number;
    notificationChannels?: Array<{ type: string; config: any }>;
  };

  @Column({ type: 'bigint', default: 0 })
  totalLag: number;

  @Column({ type: 'bigint', default: 0 })
  maxLag: number;

  @Column({ type: 'int', default: 0 })
  activeMembers: number;

  @Column({ type: 'timestamp', nullable: true })
  lastRebalanceAt: Date;

  @Column({ type: 'timestamp', nullable: true })
  lastHeartbeatAt: Date;

  @Column({ type: 'uuid' })
  createdBy: string;

  @Column({ type: 'uuid', nullable: true })
  updatedBy: string;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;

  @OneToMany(() => ConsumerGroupMember, (member) => member.consumerGroup)
  members: ConsumerGroupMember[];

  @OneToMany(() => ConsumerGroupOffset, (offset) => offset.consumerGroup)
  offsets: ConsumerGroupOffset[];
}

@Entity('consumer_group_members')
@Index(['consumerGroupId', 'memberId'], { unique: true })
@Index(['consumerGroupId', 'status'])
export class ConsumerGroupMember {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  consumerGroupId: string;

  @ManyToOne(() => ConsumerGroup, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'consumer_group_id' })
  consumerGroup: ConsumerGroup;

  @Column({ length: 255 })
  memberId: string;

  @Column({ length: 255 })
  clientId: string;

  @Column({ length: 255, nullable: true })
  host: string;

  @Column({ type: 'int', nullable: true })
  pid: number;

  @Column({ type: 'varchar', length: 20, default: 'JOINING' })
  status: 'JOINING' | 'SYNCING' | 'STABLE' | 'LEAVING' | 'LEFT' | 'ERROR';

  @Column({ type: 'jsonb', nullable: true })
  assignedPartitions: Array<{
    topic: string;
    partition: number;
    currentOffset: number;
    lag: number;
  }>;

  @Column({ type: 'jsonb', nullable: true })
  subscription: {
    topics: string[];
    userData?: Record<string, any>;
  };

  @Column({ type: 'timestamp', nullable: true })
  joinedAt: Date;

  @Column({ type: 'timestamp', nullable: true })
  lastHeartbeatAt: Date;

  @Column({ type: 'text', nullable: true })
  errorMessage: string;

  @CreateDateColumn()
  createdAt: Date;
}

@Entity('consumer_group_offsets')
@Index(['consumerGroupId', 'topic', 'partition'], { unique: true })
export class ConsumerGroupOffset {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  consumerGroupId: string;

  @ManyToOne(() => ConsumerGroup, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'consumer_group_id' })
  consumerGroup: ConsumerGroup;

  @Column({ length: 255 })
  topic: string;

  @Column({ type: 'int' })
  partition: number;

  @Column({ type: 'bigint' })
  offset: number;

  @Column({ type: 'bigint', default: 0 })
  lag: number;

  @Column({ type: 'timestamp', nullable: true })
  timestamp: Date;

  @Column({ type: 'varchar', length: 20, default: 'COMMITTED' })
  status: 'COMMITTED' | 'PENDING' | 'FAILED';

  @Column({ type: 'timestamp', nullable: true })
  committedAt: Date;

  @Column({ type: 'text', nullable: true })
  errorMessage: string;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}