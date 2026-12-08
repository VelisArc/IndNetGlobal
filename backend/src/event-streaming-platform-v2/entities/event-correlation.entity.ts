import {
  Entity,
  Column,
  PrimaryGeneratedColumn,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
  ManyToOne,
  JoinColumn,
} from 'typeorm';
import { EventStream } from './event-stream.entity';

export enum CorrelationType {
  CAUSAL = 'causal',
  TEMPORAL = 'temporal',
  ENTITY_BASED = 'entity_based',
  TRANSACTION = 'transaction',
  WORKFLOW = 'workflow',
  USER_JOURNEY = 'user_journey',
  CUSTOM = 'custom',
}

export enum CorrelationStatus {
  ACTIVE = 'active',
  COMPLETED = 'completed',
  EXPIRED = 'expired',
  ERROR = 'error',
}

@Entity('event_correlations')
@Index(['correlationId'], { unique: true })
@Index(['type', 'status'])
@Index(['rootEventId'])
@Index(['entityType', 'entityId'])
@Index(['startedAt', 'status'])
export class EventCorrelation {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ length: 255, unique: true })
  correlationId: string;

  @Column({
    type: 'enum',
    enum: CorrelationType,
  })
  type: CorrelationType;

  @Column({
    type: 'enum',
    enum: CorrelationStatus,
    default: CorrelationStatus.ACTIVE,
  })
  status: CorrelationStatus;

  @Column({ type: 'uuid', nullable: true })
  rootEventStreamId: string;

  @ManyToOne(() => EventStream, { nullable: true, onDelete: 'SET NULL' })
  @JoinColumn({ name: 'root_event_stream_id' })
  rootEventStream: EventStream;

  @Column({ length: 255 })
  rootEventId: string;

  @Column({ type: 'jsonb' })
  rootEvent: {
    streamId: string;
    eventId: string;
    eventType: string;
    timestamp: Date;
    payload: any;
    headers: Record<string, string>;
  };

  @Column({ type: 'jsonb', nullable: true })
  entityContext: {
    entityType: string;
    entityId: string;
    additionalKeys?: Record<string, string>;
  };

  @Column({ type: 'jsonb', nullable: true })
  transactionContext: {
    transactionId: string;
    transactionType: string;
    step: number;
    totalSteps?: number;
  };

  @Column({ type: 'jsonb', nullable: true })
  workflowContext: {
    workflowId: string;
    workflowExecutionId: string;
    stepId: string;
    stepName: string;
  };

  @Column({ type: 'jsonb', nullable: true })
  userJourneyContext: {
    userId: string;
    sessionId: string;
    journeyStep: number;
    journeyName?: string;
  };

  @Column({ type: 'jsonb', default: [] })
  correlatedEvents: Array<{
    streamId: string;
    eventId: string;
    eventType: string;
    timestamp: Date;
    payload: any;
    headers: Record<string, string>;
    correlationReason: string;
    confidence: number;
  }>;

  @Column({ type: 'jsonb', nullable: true })
  correlationRules: Array<{
    id: string;
    name: string;
    condition: string;
    conditionLanguage: 'SQL' | 'JAVASCRIPT' | 'JMESPATH';
    extractKeys: string[];
    weight: number;
  }>;

  @Column({ type: 'int', default: 0 })
  eventCount: number;

  @Column({ type: 'timestamp' })
  startedAt: Date;

  @Column({ type: 'timestamp', nullable: true })
  lastEventAt: Date;

  @Column({ type: 'timestamp', nullable: true })
  completedAt: Date;

  @Column({ type: 'timestamp', nullable: true })
  expiresAt: Date;

  @Column({ type: 'jsonb', nullable: true })
  analytics: {
    totalDurationMs: number;
    avgEventIntervalMs: number;
    eventTypeDistribution: Record<string, number>;
    streamDistribution: Record<string, number>;
    errorEvents: number;
    warningEvents: number;
  };

  @Column({ type: 'jsonb', nullable: true })
  metadata: Record<string, any>;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}

@Entity('correlation_rules')
@Index(['streamId', 'isActive'])
@Index(['entityType', 'isActive'])
export class CorrelationRule {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid', nullable: true })
  streamId: string;

  @ManyToOne(() => EventStream, { nullable: true, onDelete: 'CASCADE' })
  @JoinColumn({ name: 'stream_id' })
  stream: EventStream;

  @Column({ length: 255 })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({
    type: 'enum',
    enum: CorrelationType,
  })
  type: CorrelationType;

  @Column({ type: 'jsonb' })
  config: {
    // Entity-based correlation
    entityType?: string;
    entityIdField?: string;
    additionalKeyFields?: string[];

    // Transaction correlation
    transactionIdField?: string;
    transactionTypeField?: string;
    stepField?: string;

    // Workflow correlation
    workflowIdField?: string;
    workflowExecutionIdField?: string;
    stepIdField?: string;

    // User journey correlation
    userIdField?: string;
    sessionIdField?: string;
    journeyStepField?: string;

    // Temporal correlation
    timeWindowMs?: number;
    maxEventsPerCorrelation?: number;

    // Custom correlation
    customCondition?: string;
    customLanguage?: 'SQL' | 'JAVASCRIPT' | 'JMESPATH';
    extractKeys?: string[];
  };

  @Column({ type: 'jsonb', nullable: true })
  enrichment: {
    lookupStreams?: string[];
    joinKeys?: string[];
    enrichFields?: string[];
  };

  @Column({ type: 'boolean', default: true })
  isActive: boolean;

  @Column({ type: 'int', default: 86400000 })
  correlationTtlMs: number;

  @Column({ type: 'int', default: 1000 })
  maxCorrelatedEvents: number;

  @Column({ type: 'decimal', precision: 3, scale: 2, default: 0.5 })
  minConfidence: number;

  @Column({ type: 'uuid' })
  createdBy: string;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}