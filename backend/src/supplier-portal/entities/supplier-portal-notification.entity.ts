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
import { SupplierPortalUser } from './supplier-portal-user.entity';
import { Organization } from '../../iam/entities/organization.entity';

export enum NotificationType {
  INFO = 'info',
  SUCCESS = 'success',
  WARNING = 'warning',
  ERROR = 'error',
  ACTION_REQUIRED = 'action_required',
  APPROVAL_REQUEST = 'approval_request',
  ORDER_UPDATE = 'order_update',
  SHIPMENT_UPDATE = 'shipment_update',
  INVOICE_UPDATE = 'invoice_update',
  PAYMENT_UPDATE = 'payment_update',
  DOCUMENT_REQUEST = 'document_request',
  COMPLIANCE_ALERT = 'compliance_alert',
  PERFORMANCE_REVIEW = 'performance_review',
  CONTRACT_EXPIRING = 'contract_expiring',
  NEW_OPPORTUNITY = 'new_opportunity',
  SYSTEM = 'system',
}

export enum NotificationChannel {
  EMAIL = 'email',
  PUSH = 'push',
  SMS = 'sms',
  IN_APP = 'in_app',
  WEBHOOK = 'webhook',
}

export enum NotificationStatus {
  PENDING = 'pending',
  SENT = 'sent',
  DELIVERED = 'delivered',
  READ = 'read',
  FAILED = 'failed',
  ARCHIVED = 'archived',
}

@Entity('supplier_portal_notifications')
@Index(['userId', 'status'])
@Index(['userId', 'type'])
@Index(['organizationId', 'type'])
@Index(['createdAt'])
export class SupplierPortalNotification {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'enum', enum: NotificationType })
  type: NotificationType;

  @Column({ type: 'varchar', length: 255 })
  title: string;

  @Column({ type: 'text', nullable: true })
  message: string;

  @Column({ type: 'jsonb', nullable: true })
  data: Record<string, any>;

  @Column({ type: 'enum', enum: NotificationChannel, default: NotificationChannel.IN_APP })
  channel: NotificationChannel;

  @Column({ type: 'enum', enum: NotificationStatus, default: NotificationStatus.PENDING })
  status: NotificationStatus;

  @Column({ type: 'jsonb', nullable: true })
  delivery: {
    sentAt?: Date;
    deliveredAt?: Date;
    readAt?: Date;
    failedAt?: Date;
    failureReason?: string;
    provider?: string;
    externalId?: string;
  };

  @Column({ type: 'jsonb', nullable: true })
  action: {
    label: string;
    url: string;
    type: 'link' | 'button' | 'modal';
    variant?: 'primary' | 'secondary' | 'danger';
  };

  @Column({ type: 'jsonb', nullable: true })
  metadata: {
    tags?: string[];
    priority?: 'low' | 'normal' | 'high' | 'urgent';
    category?: string;
    relatedEntityType?: string;
    relatedEntityId?: string;
    expiresAt?: Date;
    customFields?: Record<string, any>;
  };

  @ManyToOne(() => SupplierPortalUser, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'user_id' })
  user: SupplierPortalUser;

  @Column({ type: 'uuid' })
  userId: string;

  @ManyToOne(() => Organization, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ type: 'uuid' })
  organizationId: string;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}