import {
  Entity,
  Column,
  PrimaryGeneratedColumn,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
  OneToMany,
  ManyToOne,
  JoinColumn,
  Unique,
} from 'typeorm';

export enum ExperimentType {
  AB_TEST = 'ab_test',
  MULTIVARIATE = 'multivariate',
  FEATURE_FLAG = 'feature_flag',
  BANDIT = 'bandit',
  HOLDOUT = 'holdout',
}

export enum ExperimentStatus {
  DRAFT = 'draft',
  RUNNING = 'running',
  PAUSED = 'paused',
  COMPLETED = 'completed',
  ARCHIVED = 'archived',
}

export enum ExperimentTrafficType {
  PERCENTAGE = 'percentage',
  ABSOLUTE = 'absolute',
}

export enum AssignmentAlgorithm {
  RANDOM = 'random',
  DETERMINISTIC = 'deterministic',
  STICKY = 'sticky',
  CONTEXTUAL = 'contextual',
}

export enum GoalType {
  CONVERSION = 'conversion',
  REVENUE = 'revenue',
  ENGAGEMENT = 'engagement',
  RETENTION = 'retention',
  CUSTOM = 'custom',
}

export enum SignificanceLevel {
  LOW = 'low',
  MEDIUM = 'medium',
  HIGH = 'high',
}

@Entity('experiments')
@Index(['organizationId', 'key'], { unique: true })
export class ExperimentEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organizationId: string;

  @Column({ length: 100 })
  key: string;

  @Column({ length: 255 })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({
    type: 'simple-enum',
    enum: ExperimentType,
    default: ExperimentType.AB_TEST,
  })
  type: ExperimentType;

  @Column({
    type: 'simple-enum',
    enum: ExperimentStatus,
    default: ExperimentStatus.DRAFT,
  })
  status: ExperimentStatus;

  @Column({ type: 'simple-json', default: '{}' })
  hypothesis: Record<string, any>;

  @Column({ type: 'simple-json', default: '{}' })
  targeting: Record<string, any>;

  @Column({
    type: 'simple-enum',
    enum: ExperimentTrafficType,
    default: ExperimentTrafficType.PERCENTAGE,
  })
  trafficType: ExperimentTrafficType;

  @Column({ type: 'decimal', precision: 5, scale: 2, default: 100 })
  trafficAllocation: number;

  @Column({
    type: 'simple-enum',
    enum: AssignmentAlgorithm,
    default: AssignmentAlgorithm.DETERMINISTIC,
  })
  assignmentAlgorithm: AssignmentAlgorithm;

  @Column({ type: 'simple-json', default: '{}' })
  assignmentConfig: Record<string, any>;

  @Column({ type: 'simple-json', default: '{}' })
  scheduling: Record<string, any>;

  @Column({ type: Date, nullable: true })
  startedAt: Date;

  @Column({ type: Date, nullable: true })
  endedAt: Date;

  @Column({ type: 'simple-json', default: '{}' })
  metadata: Record<string, any>;

  @Column({ type: 'simple-json', default: '[]' })
  tags: string[];

  @Column({ default: 0 })
  participantCount: number;

  @Column({ default: 0 })
  conversionCount: number;

  @Column({ type: 'decimal', precision: 10, scale: 4, default: 0 })
  conversionRate: number;

  @Column({ type: 'simple-json', default: '{}' })
  results: Record<string, any>;

  @Column({ type: 'simple-json', default: '{}' })
  statisticalSignificance: Record<string, any>;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;

  @Column({ type: Date, nullable: true })
  deletedAt: Date;

  @OneToMany(() => ExperimentVariantEntity, (variant) => variant.experiment)
  variants: ExperimentVariantEntity[];

  @OneToMany(() => ExperimentAssignmentEntity, (assignment) => assignment.experiment)
  assignments: ExperimentAssignmentEntity[];

  @OneToMany(() => ExperimentEventEntity, (event) => event.experiment)
  events: ExperimentEventEntity[];

  @OneToMany(() => ExperimentSegmentEntity, (segment) => segment.experiment)
  segments: ExperimentSegmentEntity[];

  @OneToMany(() => ExperimentGoalEntity, (goal) => goal.experiment)
  goals: ExperimentGoalEntity[];

  @OneToMany(() => ExperimentAnalyticsEntity, (analytics) => analytics.experiment)
  analytics: ExperimentAnalyticsEntity[];
}

@Entity('experiment_variants')
@Index(['experimentId', 'key'], { unique: true })
export class ExperimentVariantEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  experimentId: string;

  @Column({ type: 'uuid' })
  organizationId: string;

  @Column({ length: 100 })
  key: string;

  @Column({ length: 255 })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ type: 'decimal', precision: 5, scale: 2, default: 0 })
  weight: number;

  @Column({ type: 'simple-json', default: '{}' })
  configuration: Record<string, any>;

  @Column({ type: 'simple-json', default: '{}' })
  payload: Record<string, any>;

  @Column({ default: true })
  isControl: boolean;

  @Column({ default: 0 })
  participantCount: number;

  @Column({ default: 0 })
  conversionCount: number;

  @Column({ type: 'decimal', precision: 10, scale: 4, default: 0 })
  conversionRate: number;

  @Column({ type: 'decimal', precision: 20, scale: 2, default: 0 })
  totalRevenue: number;

  @Column({ type: 'decimal', precision: 10, scale: 4, default: 0 })
  avgRevenuePerUser: number;

  @Column({ type: 'simple-json', default: '{}' })
  metrics: Record<string, any>;

  @Column({ type: 'simple-json', default: '{}' })
  statisticalResults: Record<string, any>;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;

  @Column({ type: Date, nullable: true })
  deletedAt: Date;

  @ManyToOne(() => ExperimentEntity, (experiment) => experiment.variants)
  @JoinColumn({ name: 'experimentId' })
  experiment: ExperimentEntity;

  @OneToMany(() => ExperimentAssignmentEntity, (assignment) => assignment.variant)
  assignments: ExperimentAssignmentEntity[];
}

@Entity('experiment_assignments')
@Index(['experimentId', 'userId'], { unique: true })
@Index(['variantId', 'userId'])
export class ExperimentAssignmentEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  experimentId: string;

  @Column({ type: 'uuid' })
  variantId: string;

  @Column({ type: 'uuid' })
  organizationId: string;

  @Column({ length: 255 })
  userId: string;

  @Column({ length: 255, nullable: true })
  sessionId: string;

  @Column({ type: 'simple-json', default: '{}' })
  context: Record<string, any>;

  @Column({ type: 'simple-json', default: '{}' })
  attributes: Record<string, any>;

  @Column({ type: Date })
  assignedAt: Date;

  @Column({ type: Date, nullable: true })
  convertedAt: Date;

  @Column({ type: 'simple-json', default: '{}' })
  conversionData: Record<string, any>;

  @Column({ type: 'decimal', precision: 20, scale: 2, default: 0 })
  revenue: number;

  @Column({ type: 'simple-json', default: '{}' })
  metadata: Record<string, any>;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;

  @ManyToOne(() => ExperimentEntity, (experiment) => experiment.assignments)
  @JoinColumn({ name: 'experimentId' })
  experiment: ExperimentEntity;

  @ManyToOne(() => ExperimentVariantEntity, (variant) => variant.assignments)
  @JoinColumn({ name: 'variantId' })
  variant: ExperimentVariantEntity;
}

@Entity('experiment_events')
@Index(['experimentId', 'userId', 'eventType'])
@Index(['experimentId', 'timestamp'])
export class ExperimentEventEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  experimentId: string;

  @Column({ type: 'uuid', nullable: true })
  variantId: string;

  @Column({ type: 'uuid' })
  organizationId: string;

  @Column({ length: 255 })
  userId: string;

  @Column({ length: 255, nullable: true })
  sessionId: string;

  @Column({ length: 100 })
  eventType: string;

  @Column({ type: 'simple-json', default: '{}' })
  eventData: Record<string, any>;

  @Column({ type: 'decimal', precision: 20, scale: 2, default: 0 })
  value: number;

  @Column({ type: 'simple-json', default: '{}' })
  context: Record<string, any>;

  @Column({ type: Date })
  timestamp: Date;

  @Column({ type: 'simple-json', default: '{}' })
  metadata: Record<string, any>;

  @CreateDateColumn()
  createdAt: Date;

  @ManyToOne(() => ExperimentEntity, (experiment) => experiment.events)
  @JoinColumn({ name: 'experimentId' })
  experiment: ExperimentEntity;
}

@Entity('experiment_segments')
@Index(['experimentId', 'key'], { unique: true })
export class ExperimentSegmentEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  experimentId: string;

  @Column({ type: 'uuid' })
  organizationId: string;

  @Column({ length: 100 })
  key: string;

  @Column({ length: 255 })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ type: 'simple-json', default: '{}' })
  conditions: Record<string, any>;

  @Column({ type: 'simple-json', default: '{}' })
  configuration: Record<string, any>;

  @Column({ default: 0 })
  participantCount: number;

  @Column({ default: 0 })
  conversionCount: number;

  @Column({ type: 'decimal', precision: 10, scale: 4, default: 0 })
  conversionRate: number;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;

  @Column({ type: Date, nullable: true })
  deletedAt: Date;

  @ManyToOne(() => ExperimentEntity, (experiment) => experiment.segments)
  @JoinColumn({ name: 'experimentId' })
  experiment: ExperimentEntity;
}

@Entity('experiment_goals')
@Index(['experimentId', 'key'], { unique: true })
export class ExperimentGoalEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  experimentId: string;

  @Column({ type: 'uuid' })
  organizationId: string;

  @Column({ length: 100 })
  key: string;

  @Column({ length: 255 })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({
    type: 'simple-enum',
    enum: GoalType,
    default: GoalType.CONVERSION,
  })
  type: GoalType;

  @Column({ type: 'simple-json', default: '{}' })
  definition: Record<string, any>;

  @Column({ default: true })
  isPrimary: boolean;

  @Column({ type: 'simple-json', default: '{}' })
  aggregation: Record<string, any>;

  @Column({ type: 'decimal', precision: 10, scale: 4, nullable: true })
  minimumDetectableEffect: number;

  @Column({ type: 'simple-json', default: '{}' })
  results: Record<string, any>;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;

  @Column({ type: Date, nullable: true })
  deletedAt: Date;

  @ManyToOne(() => ExperimentEntity, (experiment) => experiment.goals)
  @JoinColumn({ name: 'experimentId' })
  experiment: ExperimentEntity;
}

@Entity('experiment_analytics')
@Index(['experimentId', 'date'])
@Index(['variantId', 'date'])
export class ExperimentAnalyticsEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  experimentId: string;

  @Column({ type: 'uuid', nullable: true })
  variantId: string;

  @Column({ type: 'uuid' })
  organizationId: string;

  @Column({ type: Date })
  date: Date;

  @Column({ default: 0 })
  participants: number;

  @Column({ default: 0 })
  conversions: number;

  @Column({ type: 'decimal', precision: 10, scale: 4, default: 0 })
  conversionRate: number;

  @Column({ type: 'decimal', precision: 20, scale: 2, default: 0 })
  totalRevenue: number;

  @Column({ type: 'decimal', precision: 10, scale: 4, default: 0 })
  avgRevenuePerUser: number;

  @Column({ type: 'simple-json', default: '{}' })
  goalMetrics: Record<string, any>;

  @Column({ type: 'simple-json', default: '{}' })
  segmentMetrics: Record<string, any>;

  @Column({ type: 'simple-json', default: '{}' })
  statisticalResults: Record<string, any>;

  @Column({ type: 'simple-json', default: '{}' })
  metadata: Record<string, any>;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;

  @ManyToOne(() => ExperimentEntity, (experiment) => experiment.analytics)
  @JoinColumn({ name: 'experimentId' })
  experiment: ExperimentEntity;

  @ManyToOne(() => ExperimentVariantEntity)
  @JoinColumn({ name: 'variantId' })
  variant: ExperimentVariantEntity;
}
