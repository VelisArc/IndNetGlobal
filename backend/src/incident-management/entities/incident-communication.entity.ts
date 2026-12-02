import {
  Entity,
  Column,
  PrimaryGeneratedColumn,
  CreateDateColumn,
  ManyToOne,
  JoinColumn,
  Index,
} from 'typeorm';
import { Incident } from './incident.entity';
import { Organization } from '../../iam/entities/organization.entity';
import { User } from '../../iam/entities/user.entity';

export enum CommunicationChannel {
  EMAIL = 'email',
  SMS = 'sms',
  SLACK = 'slack',
  TEAMS = 'teams',
  WEBHOOK = 'webhook',
  STATUS_PAGE = 'status_page',
  IN_APP = 'in_app',
  PAGERDUTY = 'pagerduty',
  CUSTOM = 'custom',
}

export enum CommunicationAudience {
  INTERNAL = 'internal',
  CUSTOMERS = 'customers',
  EXECUTIVES = 'executives',
  SUPPORT = 'support',
  ENGINEERING = 'engineering',
  EXTERNAL = 'external',
  ALL = 'all',
}

export enum CommunicationStatus {
  DRAFT = 'draft',
  PENDING = 'pending',
  SENT = 'sent',
  PARTIAL = 'partial',
  FAILED = 'failed',
  CANCELLED = 'cancelled',
}

@Entity('incident_communications')
@Index(['incidentId', 'createdAt'])
@Index(['organizationId', 'status'])
@Index(['channel', 'status'])
export class IncidentCommunication {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  incidentId: string;

  @ManyToOne(() => Incident, (i) => i.communications, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'incident_id' })
  incident: Incident;

  @Column({ type: 'uuid' })
  organizationId: string;

  @ManyToOne(() => Organization, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ type: 'uuid', nullable: true })
  authorId: string;

  @ManyToOne(() => User, { onDelete: 'SET NULL' })
  @JoinColumn({ name: 'author_id' })
  author: User;

  @Column({ type: 'simple-enum', enum: CommunicationChannel, default: CommunicationChannel.EMAIL })
  channel: CommunicationChannel;

  @Column({ type: 'simple-enum', enum: CommunicationAudience, default: CommunicationAudience.INTERNAL })
  audience: CommunicationAudience;

  @Column({ type: 'simple-enum', enum: CommunicationStatus, default: CommunicationStatus.DRAFT })
  status: CommunicationStatus;

  @Column({ length: 255 })
  subject: string;

  @Column({ type: 'text' })
  message: string;

  @Column({ type: 'simple-json', default: '{}' })
  recipients: Array<{
    type: 'user' | 'team' | 'email' | 'distribution_list';
    identifier: string;
    status: 'pending' | 'sent' | 'delivered' | 'failed' | 'bounced';
    sentAt: string | null;
    error: string | null;
  }>;

  @Column({ type: 'simple-json', default: '{}' })
  template: {
    templateId: string | null;
    variables: Record<string, unknown>;
    renderedContent: string | null;
    locale: string;
  };

  @Column({ type: 'simple-json', default: '{}' })
  delivery: {
    attempts: number;
    lastAttemptAt: string | null;
    deliveredAt: string | null;
    externalId: string | null;
    response: Record<string, unknown> | null;
    error: string | null;
  };

  @Column({ type: 'simple-json', default: '{}' })
  analytics: {
    opened: number;
    clicked: number;
    bounced: number;
    unsubscribed: number;
    lastOpenedAt: string | null;
  };

  @Column({ type: 'simple-json', default: '{}' })
  metadata: Record<string, unknown>;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;
}