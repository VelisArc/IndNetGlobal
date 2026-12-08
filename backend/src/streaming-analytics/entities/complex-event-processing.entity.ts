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
import { Organization } from '../../iam/entities/organization.entity';
import { StreamProcessor } from './stream-processor.entity';

export enum CepPatternType {
  SEQUENCE = 'sequence',
  CONJUNCTION = 'conjunction',
  DISJUNCTION = 'disjunction',
  NEGATION = 'negation',
  ITERATION = 'iteration',
  WINDOWED = 'windowed',
}

export enum CepActionType {
  ALERT = 'alert',
  TRANSFORM = 'transform',
  ENRICH = 'enrich',
  ROUTE = 'route',
  AGGREGATE = 'aggregate',
  CALL_WEBHOOK = 'call_webhook',
  TRIGGER_WORKFLOW = 'trigger_workflow',
  STORE = 'store',
}

export enum CepWindowType {
  TUMBLING = 'tumbling',
  SLIDING = 'sliding',
  SESSION = 'session',
  COUNT = 'count',
  CUSTOM = 'custom',
}

export enum CepStatus {
  DRAFT = 'draft',
  ACTIVE = 'active',
  PAUSED = 'paused',
  ERROR = 'error',
}

@Entity('cep_patterns')
@Index(['organization_id', 'status'])
@Index(['processor_id'])
export class CepPattern {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid', nullable: true, name: 'processor_id' })
  processorId: string;

  @ManyToOne(() => StreamProcessor)
  @JoinColumn({ name: 'processor_id' })
  processor: StreamProcessor;

  @Column({ type: 'varchar', length: 255 })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({
    type: 'enum',
    enum: CepPatternType,
  })
  patternType: CepPatternType;

  @Column({ type: 'jsonb' })
  patternDefinition: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  conditions: Record<string, any>[];

  @Column({ type: 'jsonb', nullable: true })
  windowConfig: Record<string, any>;

  @Column({
    type: 'enum',
    enum: CepWindowType,
    nullable: true,
  })
  windowType: CepWindowType;

  @Column({ type: 'int', nullable: true })
  windowSizeMs: number;

  @Column({ type: 'int', nullable: true })
  windowSlideMs: number;

  @Column({ type: 'jsonb' })
  actions: Record<string, any>[];

  @Column({ type: 'jsonb', nullable: true })
  actionConfig: Record<string, any>;

  @Column({
    type: 'enum',
    enum: CepStatus,
    default: CepStatus.DRAFT,
  })
  status: CepStatus;

  @Column({ type: 'jsonb', nullable: true })
  compilationResult: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  runtimeConfig: Record<string, any>;

  @Column({ type: 'int', default: 0 })
  matchCount: number;

  @Column({ type: 'int', default: 0 })
  alertCount: number;

  @Column({ type: 'int', default: 0 })
  errorCount: number;

  @Column({ type: 'timestamp', nullable: true })
  lastMatchAt: Date;

  @Column({ type: 'timestamp', nullable: true })
  lastErrorAt: Date;

  @Column({ type: 'text', nullable: true })
  lastError: string;

  @Column({ type: 'uuid', name: 'organization_id' })
  organizationId: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ type: 'uuid', nullable: true })
  createdBy: string;

  @Column({ type: 'uuid', nullable: true })
  updatedBy: string;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}

@Entity('cep_matches')
@Index(['pattern_id', 'matched_at'])
@Index(['pattern_id', 'event_id'])
export class CepMatch {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid', name: 'pattern_id' })
  patternId: string;

  @Column({ type: 'varchar', length: 255, name: 'event_id' })
  eventId: string;

  @Column({ type: 'jsonb' })
  matchedEvents: Record<string, any>[];

  @Column({ type: 'jsonb', nullable: true })
  extractedData: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  actionResults: Record<string, any>[];

  @Column({ type: 'timestamp', name: 'matched_at' })
  matchedAt: Date;

  @Column({ type: 'int', nullable: true })
  processingTimeMs: number;

  @Column({ type: 'jsonb', nullable: true })
  metadata: Record<string, any>;
}

@Entity('cep_alerts')
@Index(['pattern_id', 'status'])
@Index(['organization_id', 'severity'])
@Index(['created_at'])
export class CepAlert {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid', name: 'pattern_id' })
  patternId: string;

  @Column({ type: 'uuid', name: 'match_id' })
  matchId: string;

  @Column({ type: 'varchar', length: 255 })
  title: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ type: 'varchar', length: 50 })
  severity: 'info' | 'warning' | 'critical' | 'emergency';

  @Column({ type: 'varchar', length: 50, default: 'open' })
  status: 'open' | 'acknowledged' | 'resolved' | 'suppressed';

  @Column({ type: 'jsonb', nullable: true })
  context: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  matchedEvents: Record<string, any>[];

  @Column({ type: 'jsonb', nullable: true })
  suggestedActions: Record<string, any>[];

  @Column({ type: 'uuid', nullable: true })
  acknowledgedBy: string;

  @Column({ type: 'timestamp', nullable: true })
  acknowledgedAt: Date;

  @Column({ type: 'uuid', nullable: true })
  resolvedBy: string;

  @Column({ type: 'timestamp', nullable: true })
  resolvedAt: Date;

  @Column({ type: 'uuid', name: 'organization_id' })
  organizationId: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}