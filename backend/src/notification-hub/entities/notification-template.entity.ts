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

export enum TemplateChannel {
  EMAIL = 'email',
  SMS = 'sms',
  PUSH = 'push',
  IN_APP = 'in_app',
  WEBHOOK = 'webhook',
  SLACK = 'slack',
  TEAMS = 'teams',
  WHATSAPP = 'whatsapp',
}

export enum TemplateCategory {
  TRANSACTIONAL = 'transactional',
  MARKETING = 'marketing',
  SYSTEM = 'system',
  ALERT = 'alert',
  WORKFLOW = 'workflow',
  REMINDER = 'reminder',
  DIGEST = 'digest',
  CUSTOM = 'custom',
}

export enum TemplateStatus {
  DRAFT = 'draft',
  ACTIVE = 'active',
  ARCHIVED = 'archived',
  DEPRECATED = 'deprecated',
}

@Entity('notification_templates')
@Index(['organizationId', 'channel'])
@Index(['organizationId', 'category'])
@Index(['organizationId', 'status'])
@Index(['organizationId', 'name'], { unique: true })
export class NotificationTemplate {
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
    enum: TemplateChannel,
  })
  channel: TemplateChannel;

  @Column({
    type: 'enum',
    enum: TemplateCategory,
    default: TemplateCategory.TRANSACTIONAL,
  })
  category: TemplateCategory;

  @Column({
    type: 'enum',
    enum: TemplateStatus,
    default: TemplateStatus.DRAFT,
  })
  status: TemplateStatus;

  @Column({ type: 'int', default: 1 })
  version: number;

  @Column({ type: 'varchar', length: 255, nullable: true })
  subject: string;

  @Column({ type: 'text', nullable: true })
  preheader: string;

  @Column({ type: 'text' })
  content: string;

  @Column({ type: 'jsonb', nullable: true })
  htmlContent: string;

  @Column({ type: 'jsonb', nullable: true })
  textContent: string;

  @Column({ type: 'jsonb', nullable: true })
  variables: Array<{
    name: string;
    type: 'string' | 'number' | 'boolean' | 'date' | 'object' | 'array';
    required: boolean;
    default?: any;
    description: string;
    example?: any;
  }>;

  @Column({ type: 'jsonb', nullable: true })
  layout: {
    header?: string;
    footer?: string;
    styles?: Record<string, string>;
    responsive?: boolean;
  };

  @Column({ type: 'jsonb', nullable: true })
  channelConfig: {
    // Email specific
    fromName?: string;
    fromEmail?: string;
    replyTo?: string;
    attachments?: Array<{ name: string; url: string }>;
    // SMS specific
    senderId?: string;
    // Push specific
    icon?: string;
    badge?: string;
    sound?: string;
    // Webhook specific
    url?: string;
    method?: string;
    headers?: Record<string, string>;
    // Slack/Teams specific
    channelId?: string;
    blocks?: any[];
  };

  @Column({ type: 'jsonb', nullable: true })
  abTestConfig: {
    enabled: boolean;
    variants: Array<{
      id: string;
      name: string;
      weight: number;
      subject?: string;
      content?: string;
    }>;
    winnerCriteria?: 'open_rate' | 'click_rate' | 'conversion_rate';
    minSampleSize?: number;
  };

  @Column({ type: 'jsonb', nullable: true })
  localization: Record<string, {
    subject: string;
    content: string;
    htmlContent?: string;
  }>;

  @Column({ type: 'jsonb', nullable: true })
  metadata: {
    tags?: string[];
    author?: string;
    reviewedBy?: string;
    approvedAt?: Date;
    relatedTemplates?: string[];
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
}