import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
  ManyToOne,
  JoinColumn,
} from 'typeorm';
import { OrganizationEntity } from '../../iam/entities/organization.entity';

export enum PatternType {
  SEQUENCE = 'sequence',
  ABSENCE = 'absence',
  TEMPORAL = 'temporal',
  AGGREGATION = 'aggregation',
  THRESHOLD = 'threshold',
  CORRELATION = 'correlation',
  ANOMALY = 'anomaly',
  CUSTOM = 'custom',
}

export enum PatternStatus {
  DRAFT = 'draft',
  ACTIVE = 'active',
  PAUSED = 'paused',
  ARCHIVED = 'archived',
  ERROR = 'error',
}

export enum Quantifier {
  ONE = 'one',
  ONE_OR_MORE = 'one_or_more',
  ZERO_OR_MORE = 'zero_or_more',
  OPTIONAL = 'optional',
  EXACTLY = 'exactly',
  AT_LEAST = 'at_least',
  AT_MOST = 'at_most',
  BETWEEN = 'between',
}

export enum TemporalRelation {
  BEFORE = 'before',
  AFTER = 'after',
  MEETS = 'meets',
  OVERLAPS = 'overlaps',
  DURING = 'during',
  STARTS = 'starts',
  FINISHES = 'finishes',
  EQUALS = 'equals',
  WITHIN = 'within',
}

@Entity('event_patterns')
@Index(['organizationId', 'status'])
@Index(['organizationId', 'patternType'])
export class EventPattern {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organizationId: string;

  @ManyToOne(() => OrganizationEntity)
  @JoinColumn({ name: 'organization_id' })
  organization: OrganizationEntity;

  @Column({ type: 'varchar', length: 255 })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ type: 'varchar', length: 20 })
  patternType: PatternType;

  @Column({ type: 'varchar', length: 20, default: 'draft' })
  status: PatternStatus;

  @Column({ type: 'simple-json' })
  patternDefinition: PatternDefinition;

  @Column({ type: 'simple-json', nullable: true })
  conditions: PatternCondition[];

  @Column({ type: 'simple-json', nullable: true })
  actions: PatternAction[];

  @Column({ type: 'simple-json', nullable: true })
  windowConfig: PatternWindowConfig;

  @Column({ type: 'simple-json', nullable: true })
  outputConfig: PatternOutputConfig;

  @Column({ type: 'float', default: 0 })
  priority: number;

  @Column({ type: 'boolean', default: true })
  caseSensitive: boolean;

  @Column({ type: 'int', default: 0 })
  matchCount: number;

  @Column({ type: 'float', default: 0 })
  avgMatchLatencyMs: number;

  @Column({ type: 'float', default: 0 })
  falsePositiveRate: number;

  @Column({ type: 'simple-json', nullable: true })
  metrics: PatternMetrics;

  @Column({ type: 'simple-json', nullable: true })
  customFields: Record<string, any>;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;

  @Column({ type: Date, nullable: true })
  lastMatchedAt: Date;

  @Column({ type: 'uuid', nullable: true })
  createdBy: string;

  @Column({ type: 'uuid', nullable: true })
  updatedBy: string;
}

export interface PatternDefinition {
  type: 'regex' | 'sql' | 'dsl' | 'graph' | 'state_machine';
  expression: string;
  variables?: Record<string, any>;
  functions?: Record<string, string>;
}

export interface PatternCondition {
  id: string;
  field: string;
  operator: 'eq' | 'neq' | 'gt' | 'gte' | 'lt' | 'lte' | 'in' | 'nin' | 'contains' | 'regex' | 'exists';
  value: any;
  logicalOp?: 'and' | 'or';
  quantifier?: Quantifier;
  temporalRelation?: TemporalRelation;
  timeWindowMs?: number;
  relatedEventId?: string;
}

export interface PatternAction {
  id: string;
  type: 'alert' | 'enrich' | 'transform' | 'route' | 'aggregate' | 'suppress' | 'custom';
  config: Record<string, any>;
  condition?: string;
}

export interface PatternWindowConfig {
  type: 'sliding' | 'tumbling' | 'session' | 'landmark';
  sizeMs: number;
  slideMs?: number;
  gapMs?: number;
  allowedLatenessMs?: number;
  startEvent?: string;
  endEvent?: string;
}

export interface PatternOutputConfig {
  mode: 'first' | 'last' | 'all' | 'count' | 'custom';
  fields?: string[];
  template?: string;
  topic?: string;
  includeContext?: boolean;
}

export interface PatternMetrics {
  totalMatches: number;
  matchesPerSecond: number;
  avgLatencyMs: number;
  maxLatencyMs: number;
  falsePositives: number;
  truePositives: number;
  precision: number;
  recall: number;
}