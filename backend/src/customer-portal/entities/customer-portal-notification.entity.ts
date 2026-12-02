import {
  Entity,
  Column,
  PrimaryGeneratedColumn,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
  ManyToOne,
  JoinColumn,
} from 'typeorm';
import { CustomerPortalEntity } from './customer-portal.entity';

export enum CustomerPortalNotificationType {
  ORDER_CONFIRMED = 'order_confirmed',
  ORDER_SHIPPED = 'order_shipped',
  ORDER_DELIVERED = 'order_delivered',
  ORDER_CANCELLED = 'order_cancelled',
  INVOICE_GENERATED = 'invoice_generated',
  PAYMENT_RECEIVED = 'payment_received',
  PAYMENT_FAILED = 'payment_failed',
  PAYMENT_REMINDER = 'payment_reminder',
  CREDIT_LIMIT_WARNING = 'credit_limit_warning',
  CREDIT_LIMIT_EXCEEDED = 'credit_limit_exceeded',
  ACCOUNT_APPROVED = 'account_approved',
  ACCOUNT_REJECTED = 'account_rejected',
  ACCOUNT_SUSPENDED = 'account_suspended',
  WELCOME = 'welcome',
  PROMOTIONAL = 'promotional',
  SYSTEM_MAINTENANCE = 'system_maintenance',
  QUOTE_RECEIVED = 'quote_received',
  QUOTE_ACCEPTED = 'quote_accepted',
  QUOTE_REJECTED = 'quote_rejected',
  RETURN_INITIATED = 'return_initiated',
  RETURN_APPROVED = 'return_approved',
  RETURN_REJECTED = 'return_rejected',
  BACK_IN_STOCK = 'back_in_stock',
  PRICE_DROP = 'price_drop',
}

export enum CustomerPortalNotificationChannel {
  EMAIL = 'email',
  SMS = 'sms',
  WHATSAPP = 'whatsapp',
  IN_APP = 'in_app',
  PUSH = 'push',
}

export enum CustomerPortalNotificationStatus {
  PENDING = 'pending',
  SENT = 'sent',
  DELIVERED = 'delivered',
  FAILED = 'failed',
  READ = 'read',
}

@Entity('customer_portal_notifications')
@Index(['organization_id', 'customer_id'])
@Index(['organization_id', 'status'])
@Index(['customer_id', 'read_at'])
@Index(['type', 'created_at'])
export class CustomerPortalNotificationEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organization_id: string;

  @Column({ type: 'uuid' })
  customer_id: string;

  @ManyToOne(() => CustomerPortalEntity, (customer) => customer.notifications)
  @JoinColumn({ name: 'customer_id' })
  customer: CustomerPortalEntity;

  @Column({
    type: 'simple-enum',
    enum: CustomerPortalNotificationType,
  })
  type: CustomerPortalNotificationType;

  @Column({
    type: 'simple-enum',
    enum: CustomerPortalNotificationChannel,
  })
  channel: CustomerPortalNotificationChannel;

  @Column({
    type: 'simple-enum',
    enum: CustomerPortalNotificationStatus,
    default: CustomerPortalNotificationStatus.PENDING,
  })
  status: CustomerPortalNotificationStatus;

  @Column({ type: 'varchar', length: 255 })
  subject: string;

  @Column({ type: 'text' })
  message: string;

  @Column({ type: 'simple-json', nullable: true })
  data: Record<string, any>;

  @Column({ type: 'uuid', nullable: true })
  related_entity_id: string;

  @Column({ type: 'varchar', length: 100, nullable: true })
  related_entity_type: string;

  @Column({ type: Date, nullable: true })
  sent_at: Date;

  @Column({ type: Date, nullable: true })
  delivered_at: Date;

  @Column({ type: Date, nullable: true })
  read_at: Date;

  @Column({ type: 'text', nullable: true })
  error_message: string;

  @Column({ type: 'int', default: 0 })
  retry_count: number;

  @Column({ type: Date, nullable: true })
  next_retry_at: Date;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}