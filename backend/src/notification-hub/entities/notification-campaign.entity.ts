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
import { User } from '../../iam/entities/user.entity';
import { NotificationTemplate } from './notification-template.entity';

export enum CampaignType {
  ONE_TIME = 'one_time',
  RECURRING = 'recurring',
  TRIGGERED = 'triggered',
  DRIP = 'drip',
  A_B_TEST = 'ab_test',
}

export enum CampaignStatus {
  DRAFT = 'draft',
  SCHEDULED = 'scheduled',
  RUNNING = 'running',
  PAUSED = 'paused',
  COMPLETED = 'completed',
  FAILED = 'failed',
  CANCELLED = 'cancelled',
}

export enum CampaignPriority {
  LOW = 'low',
  NORMAL = 'normal',
  HIGH = 'high',
  URGENT = 'urgent',
}

export enum AudienceType {
  ALL_USERS = 'all_users',
  SEGMENT = 'segment',
  LIST = 'list',
  QUERY = 'query',
  BEHAVIORAL = 'behavioral',
}

@Entity('notification_campaigns')
@Index(['organizationId', 'status'])
@Index(['organizationId', 'type'])
@Index(['templateId'])
@Index(['organizationId', 'name'], { unique: true })
export class NotificationCampaign {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', length: 100, unique: true })
  name: string;

  @Column({ type: 'varchar', length: 255 })
  displayName: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({
    type: 'enum',
    enum: CampaignType,
  })
  type: CampaignType;

  @Column({
    type: 'enum',
    enum: CampaignStatus,
    default: CampaignStatus.DRAFT,
  })
  status: CampaignStatus;

  @Column({
    type: 'enum',
    enum: CampaignPriority,
    default: CampaignPriority.NORMAL,
  })
  priority: CampaignPriority;

  @ManyToOne(() => NotificationTemplate, { onDelete: 'SET NULL' })
  @JoinColumn({ name: 'template_id' })
  template: NotificationTemplate;

  @Column({ type: 'uuid' })
  templateId: string;

  @Column({ type: 'jsonb', nullable: true })
  audience: {
    type: AudienceType;
    segmentId?: string;
    listId?: string;
    query?: Record<string, any>;
    behavioralCriteria?: Record<string, any>;
    excludeSegments?: string[];
    excludeLists?: string[];
    maxRecipients?: number;
  };

  @Column({ type: 'jsonb', nullable: true })
  schedule: {
    startAt?: Date;
    endAt?: Date;
    timezone: string;
    recurrence?: {
      frequency: 'daily' | 'weekly' | 'monthly' | 'yearly';
      interval: number;
      daysOfWeek?: number[];
      dayOfMonth?: number;
      endAfterOccurrences?: number;
    };
    sendAtOptimalTime?: boolean;
    throttlePerMinute?: number;
  };

  @Column({ type: 'jsonb', nullable: true })
  abTest: {
    enabled: boolean;
    variants: Array<{
      id: string;
      name: string;
      weight: number;
      templateId: string;
      subject?: string;
    }>;
    winnerCriteria: 'open_rate' | 'click_rate' | 'conversion_rate';
    testDurationHours: number;
    minSampleSize: number;
    autoSelectWinner: boolean;
  };

  @Column({ type: 'jsonb', nullable: true })
  tracking: {
    openTracking: boolean;
    clickTracking: boolean;
    unsubscribeTracking: boolean;
    customDomain?: string;
    utmParameters?: Record<string, string>;
  };

  @Column({ type: 'jsonb', nullable: true })
  contentOverrides: {
    subject?: string;
    preheader?: string;
    content?: string;
    variables?: Record<string, any>;
  };

  @Column({ type: 'jsonb', nullable: true })
  delivery: {
    sentCount: number;
    deliveredCount: number;
    openCount: number;
    clickCount: number;
    bounceCount: number;
    unsubscribeCount: number;
    spamCount: number;
    failedCount: number;
  };

  @Column({ type: 'jsonb', nullable: true })
  performance: {
    deliveryRate: number;
    openRate: number;
    clickRate: number;
    bounceRate: number;
    unsubscribeRate: number;
    spamRate: number;
    conversionRate: number;
    revenue?: number;
  };

  @Column({ type: 'jsonb', nullable: true })
  metadata: {
    tags?: string[];
    category?: string;
    goal?: string;
    ownerId?: string;
    customFields?: Record<string, any>;
  };

  @ManyToOne(() => Organization, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ type: 'uuid' })
  organizationId: string;

  @ManyToOne(() => User, { onDelete: 'SET NULL' })
  @JoinColumn({ name: 'created_by_id' })
  createdBy: User;

  @Column({ type: 'uuid' })
  createdById: string;

  @ManyToOne(() => User, { onDelete: 'SET NULL' })
  @JoinColumn({ name: 'updated_by_id' })
  updatedBy: User;

  @Column({ type: 'uuid', nullable: true })
  updatedById: string;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;

  @Column({ type: 'timestamp', nullable: true })
  startedAt: Date;

  @Column({ type: 'timestamp', nullable: true })
  completedAt: Date;

  @Column({ type: 'timestamp', nullable: true })
  lastSentAt: Date;
}
