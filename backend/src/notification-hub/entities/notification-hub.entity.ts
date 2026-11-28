import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
  ManyToOne,
  OneToMany,
  JoinColumn,
  OneToOne,
} from 'typeorm';
import { Organization } from '../../iam/entities/organization.entity';
import { User } from '../../iam/entities/user.entity';

export enum NotificationChannel {
  EMAIL = 'email',
  SMS = 'sms',
  PUSH = 'push',
  IN_APP = 'in_app',
  WEBHOOK = 'webhook',
  SLACK = 'slack',
  TEAMS = 'teams',
  WHATSAPP = 'whatsapp',
  VOICE = 'voice',
}

export enum NotificationStatus {
  DRAFT = 'draft',
  SCHEDULED = 'scheduled',
  SENDING = 'sending',
  SENT = 'sent',
  DELIVERED = 'delivered',
  FAILED = 'failed',
  BOUNCED = 'bounced',
  COMPLAINED = 'complained',
  UNSUBSCRIBED = 'unsubscribed',
  CANCELLED = 'cancelled',
}

export enum CampaignStatus {
  DRAFT = 'draft',
  SCHEDULED = 'scheduled',
  RUNNING = 'running',
  PAUSED = 'paused',
  COMPLETED = 'completed',
  FAILED = 'failed',
  CANCELLED = 'cancelled',
  ARCHIVED = 'archived',
}

export enum TemplateType {
  TRANSACTIONAL = 'transactional',
  MARKETING = 'marketing',
  SYSTEM = 'system',
  WORKFLOW = 'workflow',
  ALERT = 'alert',
  REMINDER = 'reminder',
  DIGEST = 'digest',
}

export enum TemplateEngine {
  HANDLEBARS = 'handlebars',
  MJML = 'mjml',
  REACT_EMAIL = 'react_email',
  PLAIN_TEXT = 'plain_text',
}

export enum ABTestStatus {
  DRAFT = 'draft',
  RUNNING = 'running',
  COMPLETED = 'completed',
  PAUSED = 'paused',
}

export enum SegmentType {
  STATIC = 'static',
  DYNAMIC = 'dynamic',
  BEHAVIORAL = 'behavioral',
  PREDICTIVE = 'predictive',
}

@Entity('notification_templates')
@Index(['organizationId', 'key'])
@Index(['channel', 'type'])
export class NotificationTemplateEntity {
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

  @Column({ type: 'enum', enum: NotificationChannel })
  channel: NotificationChannel;

  @Column({ type: 'enum', enum: TemplateType, default: TemplateType.TRANSACTIONAL })
  type: TemplateType;

  @Column({ type: 'enum', enum: TemplateEngine, default: TemplateEngine.HANDLEBARS })
  engine: TemplateEngine;

  @Column({ type: 'text', nullable: true })
  subject: string;

  @Column({ type: 'text' })
  content: string;

  @Column({ type: 'text', nullable: true })
  textContent: string;

  @Column({ type: 'jsonb', nullable: true })
  variablesSchema: {
    properties: Record<string, any>;
    required: string[];
  };

  @Column({ type: 'jsonb', nullable: true })
  sampleData: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  metadata: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  channelConfig: {
    fromEmail?: string;
    fromName?: string;
    replyTo?: string;
    headers?: Record<string, string>;
    attachments?: Array<{ filename: string; path: string; contentType: string }>;
    senderId?: string;
    unicode?: boolean;
    titleTemplate?: string;
    bodyTemplate?: string;
    icon?: string;
    image?: string;
    actions?: Array<{ action: string; title: string; icon: string }>;
    data?: Record<string, any>;
    url?: string;
    method?: string;
    webhookHeaders?: Record<string, string>;
    payloadTemplate?: string;
    webhookUrl?: string;
    slackChannel?: string;
    username?: string;
    iconEmoji?: string;
  };

  @Column({ default: 1 })
  version: number;

  @Column({ default: false })
  isActive: boolean;

  @Column({ default: false })
  isSystem: boolean;

  @Column({ type: 'uuid', nullable: true })
  createdById: string;

  @Column({ type: 'uuid', nullable: true })
  updatedById: string;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'created_by' })
  createdBy: User;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'updated_by' })
  updatedBy: User;

  @OneToMany(() => NotificationTemplateVersionEntity, v => v.template)
  versions: NotificationTemplateVersionEntity[];
}

@Entity('notification_template_versions')
@Index(['templateId', 'version'])
export class NotificationTemplateVersionEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  templateId: string;

  @Column({ default: 1 })
  version: number;

  @Column({ type: 'text' })
  subject: string;

  @Column({ type: 'text' })
  content: string;

  @Column({ type: 'text', nullable: true })
  textContent: string;

  @Column({ type: 'jsonb', nullable: true })
  variablesSchema: any;

  @Column({ type: 'text', nullable: true })
  changelog: string;

  @Column({ type: 'uuid', nullable: true })
  createdById: string;

  @CreateDateColumn()
  createdAt: Date;

  @ManyToOne(() => NotificationTemplateEntity, t => t.versions)
  @JoinColumn({ name: 'template_id' })
  template: NotificationTemplateEntity;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'created_by' })
  createdBy: User;
}

@Entity('notification_campaigns')
@Index(['organizationId', 'status'])
@Index(['segmentId'])
export class NotificationCampaignEntity {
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

  @Column({ type: 'enum', enum: CampaignStatus, default: CampaignStatus.DRAFT })
  status: CampaignStatus;

  @Column({ type: 'uuid' })
  templateId: string;

  @Column({ type: 'uuid', nullable: true })
  segmentId: string;

  @Column({ type: 'jsonb', nullable: true })
  audience: {
    type: 'all' | 'segment' | 'list' | 'query';
    segmentId?: string;
    userIds?: string[];
    query?: string;
    filters?: Record<string, any>;
    excludeSegments?: string[];
    excludeUsers?: string[];
  };

  @Column({ type: 'jsonb', nullable: true })
  schedule: {
    type: 'immediate' | 'scheduled' | 'recurring' | 'triggered';
    startAt?: string;
    endAt?: string;
    timezone?: string;
    cronExpression?: string;
    recurrenceRule?: string;
    triggerEvent?: string;
    triggerConditions?: Record<string, any>;
  };

  @Column({ type: 'jsonb', nullable: true })
  throttling: {
    maxPerMinute?: number;
    maxPerHour?: number;
    maxPerDay?: number;
    batchSize?: number;
    delayBetweenBatchesMs?: number;
  };

  @Column({ type: 'jsonb', nullable: true })
  abTest: {
    enabled: boolean;
    variants: Array<{
      id: string;
      name: string;
      weight: number;
      subject?: string;
      content?: string;
      channelConfig?: Record<string, any>;
    }>;
    winnerCriteria: 'open_rate' | 'click_rate' | 'conversion_rate' | 'revenue';
    minSampleSize: number;
    confidenceLevel: number;
    maxDurationHours: number;
  };

  @Column({ type: 'jsonb', nullable: true })
  tracking: {
    openTracking: boolean;
    clickTracking: boolean;
    unsubscribeTracking: boolean;
    customTrackingParams?: Record<string, string>;
  };

  @Column({ type: 'jsonb', nullable: true })
  metadata: Record<string, any>;

  @Column({ type: 'uuid', nullable: true })
  createdById: string;

  @Column({ type: 'uuid', nullable: true })
  updatedById: string;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;

  @Column({ nullable: true })
  startedAt: Date;

  @Column({ nullable: true })
  completedAt: Date;

  @Column({ nullable: true })
  cancelledAt: Date;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @ManyToOne(() => NotificationTemplateEntity)
  @JoinColumn({ name: 'template_id' })
  template: NotificationTemplateEntity;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'created_by' })
  createdBy: User;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'updated_by' })
  updatedBy: User;

  @OneToMany(() => NotificationDispatchEntity, d => d.campaign)
  dispatches: NotificationDispatchEntity[];

  @OneToMany(() => CampaignAnalyticsEntity, a => a.campaign)
  analytics: CampaignAnalyticsEntity[];
}

@Entity('notification_dispatches')
@Index(['campaignId', 'status'])
@Index(['recipientId', 'status'])
@Index(['messageId'])
export class NotificationDispatchEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  campaignId: string;

  @Column({ type: 'uuid' })
  organizationId: string;

  @Column({ type: 'uuid' })
  templateId: string;

  @Column({ type: 'uuid' })
  recipientId: string;

  @Column({ type: 'enum', enum: NotificationChannel })
  channel: NotificationChannel;

  @Column({ type: 'enum', enum: NotificationStatus, default: NotificationStatus.DRAFT })
  status: NotificationStatus;

  @Column({ type: 'text', nullable: true })
  subject: string;

  @Column({ type: 'text' })
  content: string;

  @Column({ type: 'text', nullable: true })
  textContent: string;

  @Column({ type: 'jsonb', nullable: true })
  variables: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  channelConfig: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  abTestVariant: string;

  @Column({ length: 255, nullable: true })
  messageId: string;

  @Column({ length: 255, nullable: true })
  provider: string;

  @Column({ type: 'int', default: 0 })
  retryCount: number;

  @Column({ type: 'int', default: 3 })
  maxRetries: number;

  @Column({ type: 'text', nullable: true })
  errorMessage: string;

  @Column({ type: 'text', nullable: true })
  errorCode: string;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;

  @Column({ nullable: true })
  sentAt: Date;

  @Column({ nullable: true })
  deliveredAt: Date;

  @Column({ nullable: true })
  openedAt: Date;

  @Column({ nullable: true })
  clickedAt: Date;

  @Column({ nullable: true })
  bouncedAt: Date;

  @Column({ nullable: true })
  complainedAt: Date;

  @Column({ nullable: true })
  unsubscribedAt: Date;

  @ManyToOne(() => NotificationCampaignEntity, c => c.dispatches)
  @JoinColumn({ name: 'campaign_id' })
  campaign: NotificationCampaignEntity;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @ManyToOne(() => NotificationTemplateEntity)
  @JoinColumn({ name: 'template_id' })
  template: NotificationTemplateEntity;

  @OneToMany(() => NotificationEventEntity, e => e.dispatch)
  events: NotificationEventEntity[];
}

@Entity('notification_events')
@Index(['dispatchId', 'createdAt'])
@Index(['eventType', 'createdAt'])
export class NotificationEventEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  dispatchId: string;

  @Column({ length: 50 })
  eventType: string;

  @Column({ type: 'jsonb', nullable: true })
  data: Record<string, any>;

  @Column({ length: 255, nullable: true })
  ipAddress: string;

  @Column({ type: 'text', nullable: true })
  userAgent: string;

  @Column({ length: 100, nullable: true })
  linkUrl: string;

  @CreateDateColumn()
  createdAt: Date;

  @ManyToOne(() => NotificationDispatchEntity, d => d.events)
  @JoinColumn({ name: 'dispatch_id' })
  dispatch: NotificationDispatchEntity;
}

@Entity('notification_segments')
@Index(['organizationId', 'type'])
export class NotificationSegmentEntity {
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

  @Column({ type: 'enum', enum: SegmentType, default: SegmentType.DYNAMIC })
  type: SegmentType;

  @Column({ type: 'jsonb', nullable: true })
  definition: {
    query?: string;
    filters?: Array<{
      field: string;
      operator: 'equals' | 'not_equals' | 'contains' | 'not_contains' | 'greater_than' | 'less_than' | 'in' | 'not_in' | 'exists' | 'not_exists';
      value: any;
    }>;
    userIds?: string[];
    events?: Array<{
      eventName: string;
      timeframe: string;
      count?: number;
      properties?: Record<string, any>;
    }>;
    modelId?: string;
    scoreThreshold?: number;
  };

  @Column({ type: 'int', default: 0 })
  estimatedSize: number;

  @Column({ type: 'jsonb', nullable: true })
  metadata: Record<string, any>;

  @Column({ type: 'uuid', nullable: true })
  createdById: string;

  @Column({ type: 'uuid', nullable: true })
  updatedById: string;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;

  @Column({ nullable: true })
  lastCalculatedAt: Date;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'created_by' })
  createdBy: User;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'updated_by' })
  updatedBy: User;
}

@Entity('campaign_analytics')
@Index(['campaignId', 'date'])
export class CampaignAnalyticsEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  campaignId: string;

  @Column({ type: 'date' })
  date: Date;

  @Column({ type: 'bigint', default: 0 })
  sent: number;

  @Column({ type: 'bigint', default: 0 })
  delivered: number;

  @Column({ type: 'bigint', default: 0 })
  opened: number;

  @Column({ type: 'bigint', default: 0 })
  clicked: number;

  @Column({ type: 'bigint', default: 0 })
  bounced: number;

  @Column({ type: 'bigint', default: 0 })
  complained: number;

  @Column({ type: 'bigint', default: 0 })
  unsubscribed: number;

  @Column({ type: 'bigint', default: 0 })
  failed: number;

  @Column({ type: 'decimal', precision: 10, scale: 4, default: 0 })
  openRate: number;

  @Column({ type: 'decimal', precision: 10, scale: 4, default: 0 })
  clickRate: number;

  @Column({ type: 'decimal', precision: 10, scale: 4, default: 0 })
  bounceRate: number;

  @Column({ type: 'decimal', precision: 10, scale: 4, default: 0 })
  complaintRate: number;

  @Column({ type: 'decimal', precision: 10, scale: 4, default: 0 })
  unsubscribeRate: number;

  @Column({ type: 'decimal', precision: 10, scale: 4, default: 0 })
  deliveryRate: number;

  @Column({ type: 'jsonb', nullable: true })
  byChannel: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  byVariant: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  revenue: {
    total: number;
    currency: string;
    conversions: number;
    averageOrderValue: number;
  };

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;

  @ManyToOne(() => NotificationCampaignEntity, c => c.analytics)
  @JoinColumn({ name: 'campaign_id' })
  campaign: NotificationCampaignEntity;
}

@Entity('notification_preferences')
@Index(['userId', 'channel'])
@Index(['organizationId', 'userId'])
export class NotificationPreferenceEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organizationId: string;

  @Column({ type: 'uuid' })
  userId: string;

  @Column({ type: 'enum', enum: NotificationChannel })
  channel: NotificationChannel;

  @Column({ type: 'jsonb', nullable: true })
  preferences: {
    enabled: boolean;
    frequency?: 'immediate' | 'daily_digest' | 'weekly_digest' | 'monthly_digest';
    categories?: Record<string, boolean>;
    quietHours?: {
      enabled: boolean;
      start: string;
      end: string;
      timezone: string;
    };
    language?: string;
  };

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'user_id' })
  user: User;
}

@Entity('notification_suppressions')
@Index(['organizationId', 'email'])
@Index(['organizationId', 'phone'])
@Index(['channel', 'reason'])
export class NotificationSuppressionEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organizationId: string;

  @Column({ type: 'enum', enum: NotificationChannel })
  channel: NotificationChannel;

  @Column({ length: 255, nullable: true })
  email: string;

  @Column({ length: 50, nullable: true })
  phone: string;

  @Column({ length: 255, nullable: true })
  pushToken: string;

  @Column({ length: 50 })
  reason: 'bounce' | 'complaint' | 'unsubscribe' | 'manual' | 'invalid' | 'blocked';

  @Column({ type: 'text', nullable: true })
  details: string;

  @Column({ type: 'uuid', nullable: true })
  campaignId: string;

  @Column({ type: 'uuid', nullable: true })
  dispatchId: string;

  @CreateDateColumn()
  createdAt: Date;

  @Column({ nullable: true })
  expiresAt: Date;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @ManyToOne(() => NotificationCampaignEntity)
  @JoinColumn({ name: 'campaign_id' })
  campaign: NotificationCampaignEntity;

  @ManyToOne(() => NotificationDispatchEntity)
  @JoinColumn({ name: 'dispatch_id' })
  dispatch: NotificationDispatchEntity;
}

@Entity('notification_providers')
@Index(['organizationId', 'channel'])
export class NotificationProviderEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organizationId: string;

  @Column({ length: 100 })
  name: string;

  @Column({ type: 'enum', enum: NotificationChannel })
  channel: NotificationChannel;

  @Column({ length: 100 })
  provider: string;

  @Column({ type: 'jsonb' })
  configuration: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  capabilities: {
    maxBatchSize?: number;
    supportsAttachments?: boolean;
    supportsTemplates?: boolean;
    supportsTracking?: boolean;
    supportsScheduling?: boolean;
    rateLimits?: {
      perMinute?: number;
      perHour?: number;
      perDay?: number;
    };
  };

  @Column({ default: 1 })
  priority: number;

  @Column({ default: true })
  isActive: boolean;

  @Column({ default: false })
  isDefault: boolean;

  @Column({ type: 'jsonb', nullable: true })
  metadata: Record<string, any>;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;
}

@Entity('notification_webhooks')
@Index(['organizationId', 'isActive'])
export class NotificationWebhookEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organizationId: string;

  @Column({ length: 100 })
  name: string;

  @Column({ length: 500 })
  url: string;

  @Column({ type: 'jsonb' })
  events: string[];

  @Column({ type: 'jsonb', nullable: true })
  secret: string;

  @Column({ type: 'jsonb', nullable: true })
  headers: Record<string, string>;

  @Column({ default: true })
  isActive: boolean;

  @Column({ type: 'int', default: 3 })
  retryCount: number;

  @Column({ type: 'int', default: 30 })
  timeoutSeconds: number;

  @Column({ type: 'jsonb', nullable: true })
  metadata: Record<string, any>;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;
}
