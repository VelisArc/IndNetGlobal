import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  ManyToOne,
  JoinColumn,
  Index,
} from 'typeorm';
import { SwarmEntity } from './swarm.entity';
import { SwarmAgentEntity } from './swarm-agent.entity';
import { Organization } from '../../iam/entities/organization.entity';

export enum CommunicationType {
  DIRECT = 'direct',
  BROADCAST = 'broadcast',
  MULTICAST = 'multicast',
  REQUEST = 'request',
  RESPONSE = 'response',
  NOTIFICATION = 'notification',
  HEARTBEAT = 'heartbeat',
  SYNC = 'sync',
  CONSENSUS = 'consensus',
  DELEGATION = 'delegation',
  RESULT = 'result',
  ERROR = 'error',
  QUERY = 'query',
  SUBSCRIPTION = 'subscription',
  UNSUBSCRIPTION = 'unsubscription',
}

export enum CommunicationPattern {
  ONE_TO_ONE = 'one_to_one',
  ONE_TO_MANY = 'one_to_many',
  MANY_TO_ONE = 'many_to_one',
  MANY_TO_MANY = 'many_to_many',
  PUB_SUB = 'pub_sub',
  REQ_REP = 'req_rep',
  PIPELINE = 'pipeline',
  SCATTER_GATHER = 'scatter_gather',
  BROADCAST = 'broadcast',
}

@Entity('ai_agent_swarm_communications')
@Index(['swarmId', 'createdAt'])
@Index(['fromAgentId', 'createdAt'])
@Index(['toAgentId', 'createdAt'])
@Index(['type', 'status'])
export class SwarmCommunicationEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', length: 50 })
  @Index()
  swarmId: string;

  @ManyToOne(() => SwarmEntity, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'swarmId' })
  swarm: SwarmEntity;

  @Column({ type: 'varchar', length: 50, nullable: true })
  fromAgentId: string;

  @ManyToOne(() => SwarmAgentEntity, agent => agent.sentMessages, { onDelete: 'SET NULL' })
  @JoinColumn({ name: 'fromAgentId' })
  fromAgent: SwarmAgentEntity;

  @Column({ type: 'varchar', length: 50, nullable: true })
  toAgentId: string;

  @ManyToOne(() => SwarmAgentEntity, agent => agent.receivedMessages, { onDelete: 'SET NULL' })
  @JoinColumn({ name: 'toAgentId' })
  toAgent: SwarmAgentEntity;

  @Column({ type: 'varchar', length: 50 })
  @Index()
  organizationId: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organizationId' })
  organization: Organization;

  @Column({
    type: 'enum',
    enum: CommunicationType,
    default: CommunicationType.DIRECT,
  })
  type: CommunicationType;

  @Column({
    type: 'enum',
    enum: CommunicationPattern,
    default: CommunicationPattern.ONE_TO_ONE,
  })
  pattern: CommunicationPattern;

  @Column({ type: 'varchar', length: 255, nullable: true })
  subject: string;

  @Column({ type: 'jsonb', nullable: true })
  payload: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  metadata: {
    correlationId: string;
    conversationId: string;
    replyToId: string;
    priority: number;
    ttlMs: number;
    requiresAck: boolean;
    ackReceived: boolean;
    ackAt: Date | null;
    encryption: boolean;
    compression: boolean;
    schemaVersion: string;
  };

  @Column({ type: 'jsonb', nullable: true })
  routing: {
    path: string[];
    hops: number;
    maxHops: number;
    delivered: boolean;
    deliveryAttempts: number;
    lastAttemptAt: Date | null;
    nextHopAgentId: string | null;
  };

  @Column({ type: 'jsonb', nullable: true })
  consensus: {
    roundId: string;
    proposalId: string;
    vote: 'approve' | 'reject' | 'abstain';
    weight: number;
  };

  @Column({ type: 'timestamp', nullable: true })
  sentAt: Date;

  @Column({ type: 'timestamp', nullable: true })
  deliveredAt: Date;

  @Column({ type: 'timestamp', nullable: true })
  processedAt: Date;

  @Column({ type: 'timestamp', nullable: true })
  acknowledgedAt: Date;

  @Column({ type: 'int', default: 1 })
  version: number;

  @CreateDateColumn({ type: 'timestamptz' })
  createdAt: Date;

  @UpdateDateColumn({ type: 'timestamptz' })
  updatedAt: Date;
}