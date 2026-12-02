import {
  Entity,
  Column,
  PrimaryGeneratedColumn,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
  OneToMany,
} from 'typeorm';
import { CustomerPortalAccessLogEntity } from './customer-portal-access-log.entity';
import { CustomerPortalNotificationEntity } from './customer-portal-notification.entity';

export enum CustomerPortalStatus {
  ACTIVE = 'active',
  PENDING = 'pending',
  SUSPENDED = 'suspended',
  REJECTED = 'rejected',
}

export enum CustomerPortalTier {
  STANDARD = 'standard',
  PREMIUM = 'premium',
  ENTERPRISE = 'enterprise',
}

@Entity('customer_portal_customers')
@Index(['organization_id', 'email'], { unique: true })
@Index(['organization_id', 'status'])
@Index(['organization_id', 'tier'])
export class CustomerPortalEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organization_id: string;

  @Column({ type: 'varchar', length: 255 })
  name: string;

  @Column({ type: 'varchar', length: 255 })
  email: string;

  @Column({ type: 'varchar', length: 255, nullable: true })
  phone: string;

  @Column({ type: 'varchar', length: 255 })
  company: string;

  @Column({ type: 'text', nullable: true })
  address: string;

  @Column({ type: 'varchar', length: 100, nullable: true })
  gstin: string;

  @Column({ type: 'varchar', length: 100, nullable: true })
  pan: string;

  @Column({
    type: 'simple-enum',
    enum: CustomerPortalStatus,
    default: CustomerPortalStatus.PENDING,
  })
  status: CustomerPortalStatus;

  @Column({
    type: 'simple-enum',
    enum: CustomerPortalTier,
    default: CustomerPortalTier.STANDARD,
  })
  tier: CustomerPortalTier;

  @Column({ type: 'decimal', precision: 15, scale: 2, default: 0 })
  credit_limit: number;

  @Column({ type: 'decimal', precision: 15, scale: 2, default: 0 })
  credit_used: number;

  @Column({ type: 'decimal', precision: 15, scale: 2, default: 0 })
  total_spent: number;

  @Column({ type: 'int', default: 0 })
  total_orders: number;

  @Column({ type: Date, nullable: true })
  last_login: Date;

  @Column({ type: Date, nullable: true })
  approved_at: Date;

  @Column({ type: 'uuid', nullable: true })
  approved_by: string;

  @Column({ type: Date, nullable: true })
  suspended_at: Date;

  @Column({ type: 'uuid', nullable: true })
  suspended_by: string;

  @Column({ type: 'text', nullable: true })
  suspension_reason: string;

  @Column({ type: 'simple-json', nullable: true })
  preferences: {
    email_notifications: boolean;
    sms_notifications: boolean;
    order_updates: boolean;
    invoice_notifications: boolean;
    marketing_emails: boolean;
    language: string;
    timezone: string;
  };

  @Column({ type: 'simple-json', nullable: true })
  metadata: Record<string, any>;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;

  @OneToMany(() => CustomerPortalAccessLogEntity, (log) => log.customer)
  access_logs: CustomerPortalAccessLogEntity[];

  @OneToMany(() => CustomerPortalNotificationEntity, (notif) => notif.customer)
  notifications: CustomerPortalNotificationEntity[];

  get available_credit(): number {
    return this.credit_limit - this.credit_used;
  }

  get credit_utilization_percent(): number {
    if (this.credit_limit === 0) return 0;
    return (this.credit_used / this.credit_limit) * 100;
  }
}