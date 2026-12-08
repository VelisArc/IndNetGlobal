import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
  ManyToOne,
  JoinColumn,
  OneToMany,
} from 'typeorm';
import { Organization } from '../../iam/entities/organization.entity';

export enum JourneyStatus {
  DRAFT = 'draft',
  ACTIVE = 'active',
  PAUSED = 'paused',
  COMPLETED = 'completed',
  ARCHIVED = 'archived',
}

export enum JourneyStepType {
  TRIGGER = 'trigger',
  ACTION = 'action',
  CONDITION = 'condition',
  WAIT = 'wait',
  SPLIT = 'split',
  MERGE = 'merge',
  END = 'end',
}

export enum ChannelType {
  EMAIL = 'email',
  SMS = 'sms',
  PUSH = 'push',
  IN_APP = 'in_app',
  WEBHOOK = 'webhook',
  API = 'api',
  DIRECT_MAIL = 'direct_mail',
  VOICE = 'voice',
  WHATSAPP = 'whatsapp',
  SLACK = 'slack',
  TEAMS = 'teams',
}

export enum TriggerType {
  EVENT = 'event',
  SCHEDULE = 'schedule',
  API = 'api',
  MANUAL = 'manual',
  WEBHOOK = 'webhook',
  DATA_CHANGE = 'data_change',
  SEGMENT_ENTRY = 'segment_entry',
  SEGMENT_EXIT = 'segment_exit',
}

export enum ActionType {
  SEND_MESSAGE = 'send_message',
  UPDATE_PROFILE = 'update_profile',
  ADD_TO_SEGMENT = 'add_to_segment',
  REMOVE_FROM_SEGMENT = 'remove_from_segment',
  CALL_API = 'call_api',
  WAIT = 'wait',
  BRANCH = 'branch',
  SET_PROPERTY = 'set_property',
  TRACK_EVENT = 'track_event',
  ASSIGN_TASK = 'assign_task',
  CREATE_RECORD = 'create_record',
  UPDATE_RECORD = 'update_record',
}

export enum ConditionOperator {
  EQUALS = 'equals',
  NOT_EQUALS = 'not_equals',
  CONTAINS = 'contains',
  NOT_CONTAINS = 'not_contains',
  GREATER_THAN = 'greater_than',
  LESS_THAN = 'less_than',
  GREATER_THAN_OR_EQUAL = 'greater_than_or_equal',
  LESS_THAN_OR_EQUAL = 'less_than_or_equal',
  IN = 'in',
  NOT_IN = 'not_in',
  EXISTS = 'exists',
  NOT_EXISTS = 'not_exists',
  REGEX = 'regex',
}

export enum ParticipantStatus {
  ACTIVE = 'active',
  COMPLETED = 'completed',
  EXITED = 'exited',
  ERROR = 'error',
  PAUSED = 'paused',
}

@Entity('customer_journeys')
@Index(['organizationId', 'status'])
@Index(['organizationId', 'name'])
export class CustomerJourney {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', length: 255 })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({
    type: 'enum',
    enum: JourneyStatus,
    default: JourneyStatus.DRAFT,
  })
  status: JourneyStatus;

  @Column({ type: 'jsonb', nullable: true })
  trigger: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  settings: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  entryCriteria: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  exitCriteria: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  goals: Record<string, any>[];

  @Column({ type: 'jsonb', nullable: true })
  tags: string[];

  @Column({ type: 'int', default: 0 })
  version: number;

  @Column({ type: 'uuid', nullable: true })
  parentJourneyId: string;

  @Column({ type: 'boolean', default: false })
  isTemplate: boolean;

  @Column({ type: 'uuid', nullable: true })
  templateId: string;

  @Column({ type: 'uuid' })
  organizationId: string;

  @ManyToOne(() => Organization, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ type: 'uuid' })
  createdBy: string;

  @Column({ type: 'uuid', nullable: true })
  updatedBy: string;

  @Column({ type: 'timestamp', nullable: true })
  activatedAt: Date;

  @Column({ type: 'timestamp', nullable: true })
  pausedAt: Date;

  @Column({ type: 'timestamp', nullable: true })
  completedAt: Date;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;

  @OneToMany(() => JourneyStep, (step) => step.journey)
  steps: JourneyStep[];

  @OneToMany(() => JourneyParticipant, (participant) => participant.journey)
  participants: JourneyParticipant[];

  @OneToMany(() => JourneyAnalytics, (analytics) => analytics.journey)
  analytics: JourneyAnalytics[];
}

@Entity('journey_steps')
@Index(['journeyId', 'orderIndex'])
@Index(['journeyId', 'stepType'])
export class JourneyStep {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  journeyId: string;

  @ManyToOne(() => CustomerJourney, (journey) => journey.steps, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'journey_id' })
  journey: CustomerJourney;

  @Column({ type: 'varchar', length: 100 })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({
    type: 'enum',
    enum: JourneyStepType,
  })
  stepType: JourneyStepType;

  @Column({ type: 'int', default: 0 })
  orderIndex: number;

  @Column({ type: 'jsonb', nullable: true })
  config: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  actionConfig: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  conditionConfig: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  waitConfig: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  splitConfig: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  connections: Record<string, any>[];

  @Column({ type: 'jsonb', nullable: true })
  errorHandling: Record<string, any>;

  @Column({ type: 'boolean', default: true })
  isActive: boolean;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}

@Entity('journey_participants')
@Index(['journeyId', 'status'])
@Index(['journeyId', 'contactId'])
@Index(['contactId', 'status'])
@Index(['journeyId', 'currentStepId'])
export class JourneyParticipant {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  journeyId: string;

  @ManyToOne(() => CustomerJourney, (journey) => journey.participants, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'journey_id' })
  journey: CustomerJourney;

  @Column({ type: 'uuid' })
  contactId: string;

  @Column({ type: 'varchar', length: 255, nullable: true })
  contactEmail: string;

  @Column({ type: 'varchar', length: 100, nullable: true })
  contactPhone: string;

  @Column({ type: 'jsonb', nullable: true })
  contactAttributes: Record<string, any>;

  @Column({
    type: 'enum',
    enum: ParticipantStatus,
    default: ParticipantStatus.ACTIVE,
  })
  status: ParticipantStatus;

  @Column({ type: 'uuid', nullable: true })
  currentStepId: string;

  @ManyToOne(() => JourneyStep, { onDelete: 'SET NULL' })
  @JoinColumn({ name: 'current_step_id' })
  currentStep: JourneyStep;

  @Column({ type: 'jsonb', nullable: true })
  stepHistory: Record<string, any>[];

  @Column({ type: 'jsonb', nullable: true })
  variables: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  goalsAchieved: Record<string, any>[];

  @Column({ type: 'timestamp', nullable: true })
  enteredAt: Date;

  @Column({ type: 'timestamp', nullable: true })
  lastActivityAt: Date;

  @Column({ type: 'timestamp', nullable: true })
  completedAt: Date;

  @Column({ type: 'timestamp', nullable: true })
  exitedAt: Date;

  @Column({ type: 'text', nullable: true })
  exitReason: string;

  @Column({ type: 'jsonb', nullable: true })
  errorDetails: Record<string, any>;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}

@Entity('journey_templates')
@Index(['organizationId', 'category'])
@Index(['organizationId', 'isPublic'])
export class JourneyTemplate {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', length: 255 })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ type: 'varchar', length: 100, nullable: true })
  category: string;

  @Column({ type: 'jsonb' })
  journeyDefinition: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  previewData: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  parameters: Record<string, any>[];

  @Column({ type: 'boolean', default: false })
  isPublic: boolean;

  @Column({ type: 'boolean', default: true })
  isActive: boolean;

  @Column({ type: 'int', default: 0 })
  usageCount: number;

  @Column({ type: 'decimal', precision: 3, scale: 2, default: 0 })
  rating: number;

  @Column({ type: 'int', default: 0 })
  reviewCount: number;

  @Column({ type: 'uuid' })
  organizationId: string;

  @ManyToOne(() => Organization, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ type: 'uuid' })
  createdBy: string;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}

@Entity('journey_segments')
@Index(['organizationId', 'name'])
@Index(['organizationId', 'isDynamic'])
export class JourneySegment {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', length: 255 })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ type: 'jsonb' })
  criteria: Record<string, any>;

  @Column({ type: 'boolean', default: false })
  isDynamic: boolean;

  @Column({ type: 'int', default: 0 })
  estimatedSize: number;

  @Column({ type: 'timestamp', nullable: true })
  lastCalculatedAt: Date;

  @Column({ type: 'uuid' })
  organizationId: string;

  @ManyToOne(() => Organization, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ type: 'uuid' })
  createdBy: string;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}

@Entity('journey_analytics')
@Index(['journeyId', 'date'])
@Index(['organizationId', 'date'])
export class JourneyAnalytics {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'date' })
  date: Date;

  @Column({ type: 'uuid' })
  organizationId: string;

  @ManyToOne(() => Organization, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ type: 'uuid' })
  journeyId: string;

  @ManyToOne(() => CustomerJourney, (journey) => journey.analytics, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'journey_id' })
  journey: CustomerJourney;

  @Column({ type: 'int', default: 0 })
  entered: number;

  @Column({ type: 'int', default: 0 })
  active: number;

  @Column({ type: 'int', default: 0 })
  completed: number;

  @Column({ type: 'int', default: 0 })
  exited: number;

  @Column({ type: 'int', default: 0 })
  errors: number;

  @Column({ type: 'int', default: 0 })
  messagesSent: number;

  @Column({ type: 'int', default: 0 })
  messagesDelivered: number;

  @Column({ type: 'int', default: 0 })
  messagesOpened: number;

  @Column({ type: 'int', default: 0 })
  messagesClicked: number;

  @Column({ type: 'int', default: 0 })
  goalsAchieved: number;

  @Column({ type: 'decimal', precision: 5, scale: 2, nullable: true })
  completionRate: number;

  @Column({ type: 'decimal', precision: 5, scale: 2, nullable: true })
  conversionRate: number;

  @Column({ type: 'decimal', precision: 10, scale: 2, default: 0 })
  revenueAttributed: number;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}

@Entity('journey_step_analytics')
@Index(['journeyId', 'stepId', 'date'])
export class JourneyStepAnalytics {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'date' })
  date: Date;

  @Column({ type: 'uuid' })
  organizationId: string;

  @ManyToOne(() => Organization, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ type: 'uuid' })
  journeyId: string;

  @Column({ type: 'uuid' })
  stepId: string;

  @Column({ type: 'int', default: 0 })
  entered: number;

  @Column({ type: 'int', default: 0 })
  completed: number;

  @Column({ type: 'int', default: 0 })
  failed: number;

  @Column({ type: 'int', default: 0 })
  skipped: number;

  @Column({ type: 'decimal', precision: 5, scale: 2, nullable: true })
  avgTimeInStepMs: number;

  @Column({ type: 'decimal', precision: 5, scale: 2, nullable: true })
  completionRate: number;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}

@Entity('journey_ab_tests')
@Index(['organizationId', 'journeyId', 'status'])
export class JourneyABTest {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', length: 255 })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ type: 'uuid' })
  journeyId: string;

  @ManyToOne(() => CustomerJourney, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'journey_id' })
  journey: CustomerJourney;

  @Column({ type: 'jsonb' })
  variants: Record<string, any>[];

  @Column({ type: 'jsonb', nullable: true })
  trafficAllocation: Record<string, number>;

  @Column({ type: 'jsonb', nullable: true })
  goals: Record<string, any>[];

  @Column({ type: 'varchar', length: 20, default: 'draft' })
  status: string;

  @Column({ type: 'timestamp', nullable: true })
  startedAt: Date;

  @Column({ type: 'timestamp', nullable: true })
  endedAt: Date;

  @Column({ type: 'jsonb', nullable: true })
  results: Record<string, any>;

  @Column({ type: 'uuid' })
  organizationId: string;

  @ManyToOne(() => Organization, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ type: 'uuid' })
  createdBy: string;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}

@Entity('journey_personalization_rules')
@Index(['organizationId', 'journeyId', 'isActive'])
export class JourneyPersonalizationRule {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  journeyId: string;

  @ManyToOne(() => CustomerJourney, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'journey_id' })
  journey: CustomerJourney;

  @Column({ type: 'varchar', length: 100 })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ type: 'jsonb' })
  condition: Record<string, any>;

  @Column({ type: 'jsonb' })
  personalization: Record<string, any>;

  @Column({ type: 'int', default: 0 })
  priority: number;

  @Column({ type: 'boolean', default: true })
  isActive: boolean;

  @Column({ type: 'uuid' })
  organizationId: string;

  @ManyToOne(() => Organization, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}