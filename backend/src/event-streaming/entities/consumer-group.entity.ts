import {
  Entity,
  PrimaryColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
} from 'typeorm';

export enum ConsumerGroupState {
  EMPTY = 'empty',
  STABLE = 'stable',
  PREPARING_REBALANCE = 'preparing_rebalance',
  COMPLETING_REBALANCE = 'completing_rebalance',
  DEAD = 'dead',
}

export enum PartitionAssignor {
  RANGE = 'range',
  ROUND_ROBIN = 'round_robin',
  STICKY = 'sticky',
  COOPERATIVE_STICKY = 'cooperative_sticky',
}

@Entity('consumer_groups')
@Index(['groupId'], { unique: true })
@Index(['state'])
@Index(['organizationId'])
export class ConsumerGroup {
  @PrimaryColumn('uuid')
  id: string;

  @Column('uuid')
  organizationId: string;

  @Column('varchar', { length: 255, unique: true })
  groupId: string;

  @Column('varchar', { length: 100 })
  protocolType: string;

  @Column('varchar', { length: 100 })
  protocol: string;

  @Column({ type: 'enum', enum: PartitionAssignor, default: PartitionAssignor.STICKY })
  partitionAssignor: PartitionAssignor;

  @Column({ type: 'enum', enum: ConsumerGroupState, default: ConsumerGroupState.EMPTY })
  state: ConsumerGroupState;

  @Column('jsonb', { nullable: true })
  members: ConsumerGroupMember[];

  @Column('jsonb', { nullable: true })
  assignment: GroupAssignment;

  @Column('jsonb', { nullable: true })
  lagSummary: LagSummary;

  @Column('timestamp', { nullable: true })
  lastRebalanceAt: Date;

  @Column('int', { default: 0 })
  rebalanceCount: number;

  @Column('jsonb', { nullable: true })
  metadata: Record<string, any>;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}

export interface ConsumerGroupMember {
  memberId: string;
  clientId: string;
  host: string;
  assignment: MemberAssignment;
  metadata?: Record<string, any>;
  joinedAt: Date;
  lastHeartbeatAt: Date;
}

export interface MemberAssignment {
  topicPartitions: TopicPartition[];
  userData?: Record<string, any>;
}

export interface TopicPartition {
  topic: string;
  partitions: number[];
}

export interface GroupAssignment {
  [memberId: string]: MemberAssignment;
}

export interface LagSummary {
  totalLag: number;
  maxLag: number;
  averageLag: number;
  topicLags: TopicLag[];
}

export interface TopicLag {
  topic: string;
  totalLag: number;
  partitions: PartitionLag[];
}

export interface PartitionLag {
  partition: number;
  currentOffset: number;
  logEndOffset: number;
  lag: number;
  consumerId?: string;
}