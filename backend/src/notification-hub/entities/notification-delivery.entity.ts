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
import { NotificationCampaign } from './notification-campaign.entity';
import { NotificationTemplate } from './notification-template.entity';

export enum DeliveryStatus {
  PENDING = 'pending',
  QUEUED = 'queued',
  SENDING = 'sending',
  SENT = 'sent',
  DELIVERED = 'delivered',
  OPENED = 'opened',
  CLICKED = 'clicked',
  BOUNCED = 'bounced',
  FAILED = 'failed',
  SPAM = 'spam',
  UNSUBSCRIBED = 'unsubscribed',
  DEFERRED = 'deferred',
}

export enum DeliveryChannel {
  EMAIL = 'email',
  SMS = 'sms',
  PUSH = 'push',
  IN_APP = 'in_app',
  WEBHOOK = 'webhook',
  SLACK = 'slack',
  TEAMS = 'teams',
  WHATSAPP = 'whatsapp',
}

@Entity('notification_deliveries')
@Index(['organizationId', 'status'])
@Index(['campaignId', 'status'])
@Index(['templateId'])
@Index(['messageId'])
@Index(['sentAt'])
export class NotificationDelivery {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', length: 100 })
  deliveryNumber: string;

  @Column({
    type: 'enum',
    enum: DeliveryStatus,
    default: DeliveryStatus.PENDING,
  })
  status: DeliveryStatus;

  @Column({
    type: 'enum',
    enum: DeliveryChannel,
  })
  channel: DeliveryChannel;

  @Column({ type: 'varchar', length: 255, nullable: true })
  subject: string;

  @Column({ type: 'text' })
  content: string;

  @Column({ type: 'jsonb', nullable: true })
  renderedContent: {
    html?: string;
    text?: string;
    headers?: Record<string, string>;
  };

  @Column({ type: 'jsonb', nullable: true })
  variables: Record<string, any>;

  @ManyToOne(() => NotificationCampaign, { onDelete: 'SET NULL' })
  @JoinColumn({ name: 'campaign_id' })
  campaign: NotificationCampaign;

  @Column({ type: 'uuid', nullable: true })
  campaignId: string;

  @ManyToOne(() => NotificationTemplate, { onDelete: 'SET NULL' })
  @JoinColumn({ name: 'template_id' })
  template: NotificationTemplate;

  @Column({ type: 'uuid' })
  templateId: string;

  @Column({ type: 'uuid', nullable: true })
  abTestVariantId: string;

  @Column({ type: 'jsonb', nullable: true })
  recipient: {
    id: string;
    email?: string;
    phone?: string;
    pushToken?: string;
    name?: string;
    locale?: string;
    timezone?: string;
    attributes?: Record<string, any>;
  };

  @Column({ type: 'jsonb', nullable: true })
  recipientContext: Record<string, any>;

  @Column({ type: 'varchar', length: 255, nullable: true })
  messageId: string;

  @Column({ type: 'varchar', length: 255, nullable: true })
  providerId: string;

  @Column({ type: 'varchar', length: 100, nullable: true })
  providerName: string;

  @Column({ type: 'timestamp', nullable: true })
  queuedAt: Date;

  @Column({ type: 'timestamp', nullable: true })
  sentAt: Date;

  @Column({ type: 'timestamp', nullable: true })
  deliveredAt: Date;

  @Column({ type: 'timestamp', nullable: true })
  openedAt: Date;

  @Column({ type: 'timestamp', nullable: true })
  clickedAt: Date;

  @Column({ type: 'timestamp', nullable: true })
  bouncedAt: Date;

  @Column({ type: 'timestamp', nullable: true })
  failedAt: Date;

  @Column({ type: 'jsonb', nullable: true })
  error: {
    code: string;
    message: string;
    details?: Record<string, any>;
    retryable: boolean;
  };

  @Column({ type: 'int', default: 0 })
  retryCount: number;

  @Column({ type: 'int', default: 3 })
  maxRetries: number;

  @Column({ type: 'timestamp', nullable: true })
  nextRetryAt: Date;

  @Column({ type: 'jsonb', nullable: true })
  tracking: {
    opens: Array<{
      timestamp: Date;
      ip?: string;
      userAgent?: string;
      location?: string;
    }>;
    clicks: Array<{
      timestamp: Date;
      url: string;
      ip?: string;
      userAgent?: string;
    }>;
    unsubscribes: Array<{
      timestamp: Date;
      reason?: string;
    }>;
  };

  @Column({ type: 'jsonb', nullable: true })
  providerResponse: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  metadata: {
    tags?: string[];
    priority?: 'low' | 'normal' | 'high' | 'urgent';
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

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}
