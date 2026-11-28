import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
  ManyToOne,
  JoinColumn,
} from 'typeorm';
import { Organization } from '../../iam/entities/organization.entity';
import { User } from '../../iam/entities/user.entity';
import { ApiProduct } from './api-product.entity';
import { ApiKey } from './api-key.entity';

export enum ApiSubscriptionStatus {
  PENDING = 'pending',
  ACTIVE = 'active',
  SUSPENDED = 'suspended',
  CANCELLED = 'cancelled',
  EXPIRED = 'expired',
  TRIAL = 'trial',
  PAST_DUE = 'past_due',
}

export enum ApiSubscriptionPlan {
  FREE = 'free',
  STARTER = 'starter',
  PROFESSIONAL = 'professional',
  ENTERPRISE = 'enterprise',
  CUSTOM = 'custom',
}

@Entity('api_subscriptions')
@Index(['organization_id', 'api_product_id'])
@Index(['organization_id', 'status'])
@Index(['api_product_id', 'subscriber_id'])
@Index(['api_key_id'], { unique: true })
export class ApiSubscription {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column()
  api_product_id: string;

  @ManyToOne(() => ApiProduct)
  @JoinColumn({ name: 'api_product_id' })
  api_product: ApiProduct;

  @Column()
  subscriber_id: string; // User or organization ID

  @ManyToOne(() => User, { nullable: true })
  @JoinColumn({ name: 'subscriber_id' })
  subscriber: User;

  @Column({ length: 100, nullable: true })
  subscriber_name: string;

  @Column({ length: 255, nullable: true })
  subscriber_email: string;

  @Column({
    type: 'enum',
    enum: ApiSubscriptionStatus,
    default: ApiSubscriptionStatus.PENDING,
  })
  status: ApiSubscriptionStatus;

  @Column({
    type: 'enum',
    enum: ApiSubscriptionPlan,
    default: ApiSubscriptionPlan.FREE,
  })
  plan: ApiSubscriptionPlan;

  @Column({ nullable: true })
  api_key_id: string;

  @ManyToOne(() => ApiKey, { nullable: true })
  @JoinColumn({ name: 'api_key_id' })
  api_key: ApiKey;

  @Column({ nullable: true })
  trial_ends_at: Date;

  @Column({ nullable: true })
  current_period_start: Date;

  @Column({ nullable: true })
  current_period_end: Date;

  @Column({ nullable: true })
  cancelled_at: Date;

  @Column({ nullable: true })
  cancellation_reason: string;

  @Column({ type: 'decimal', precision: 10, scale: 2, default: 0 })
  monthly_price: number;

  @Column({ length: 10, default: 'USD' })
  currency: string;

  @Column({ type: 'decimal', precision: 10, scale: 2, default: 0 })
  usage_charges: number;

  @Column('simple-json', { nullable: true })
  quota_limits: Record<string, number>; // Override product defaults

  @Column('simple-json', { nullable: true })
  custom_rate_limits: Record<string, { requests: number; window_seconds: number }>;

  @Column('simple-json', { nullable: true })
  allowed_ips: string[];

  @Column('simple-json', { nullable: true })
  blocked_ips: string[];

  @Column('simple-json', { nullable: true })
  webhook_config: {
    url: string;
    events: string[];
    secret: string;
    retry_policy: { max_attempts: number; backoff_ms: number };
  };

  @Column('simple-json', { nullable: true })
  notification_preferences: {
    usage_alerts: boolean;
    quota_warnings: boolean;
    billing_notifications: boolean;
    security_alerts: boolean;
  };

  @Column('simple-json', { nullable: true })
  metadata: Record<string, any>;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}