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

export enum BillingPlanType {
  FLAT_RATE = 'flat_rate',
  TIERED = 'tiered',
  VOLUME = 'volume',
  PER_UNIT = 'per_unit',
  TIERED_WITH_OVERAGE = 'tiered_with_overage',
  SUBSCRIPTION = 'subscription',
  USAGE_BASED = 'usage_based',
  HYBRID = 'hybrid',
}

export enum BillingPlanStatus {
  ACTIVE = 'active',
  INACTIVE = 'inactive',
  DRAFT = 'draft',
  ARCHIVED = 'archived',
}

export enum BillingInterval {
  DAILY = 'daily',
  WEEKLY = 'weekly',
  MONTHLY = 'monthly',
  QUARTERLY = 'quarterly',
  YEARLY = 'yearly',
}

@Entity('billing_plans')
@Index(['organization_id', 'status'])
@Index(['plan_type'])
@Index(['billing_interval'])
@Index(['created_at'])
export class BillingPlan {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organization_id: string;

  @Column({ type: 'uuid', nullable: true })
  created_by_id: string;

  @Column({ type: 'varchar' })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ type: 'enum', enum: BillingPlanType })
  plan_type: BillingPlanType;

  @Column({ type: 'enum', enum: BillingPlanStatus, default: BillingPlanStatus.DRAFT })
  status: BillingPlanStatus;

  @Column({ type: 'enum', enum: BillingInterval })
  billing_interval: BillingInterval;

  @Column({ type: 'decimal', precision: 12, scale: 2 })
  base_price: number;

  @Column({ type: 'decimal', precision: 12, scale: 2, default: 0 })
  setup_fee: number;

  @Column({ type: 'decimal', precision: 12, scale: 2, default: 0 })
  trial_price: number;

  @Column({ type: 'integer', default: 0 })
  trial_period_days: number;

  @Column({ type: 'jsonb', default: [] })
  tiers: any[];

  @Column({ type: 'jsonb', default: [] })
  features: string[];

  @Column({ type: 'jsonb', default: {} })
  overage_rules: any;

  @Column({ type: 'jsonb', default: {} })
  discount_rules: any;

  @Column({ type: 'jsonb', default: [] })
  tax_config: any[];

  @Column({ type: 'jsonb', default: [] })
  supported_currencies: string[];

  @Column({ type: 'boolean', default: true })
  is_enabled: boolean;

  @Column({ type: 'integer', default: 0 })
  subscriber_count: number;

  @Column({ type: 'decimal', precision: 18, scale: 2, default: 0 })
  total_revenue: number;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'created_by_id' })
  created_by: User;
}

@Entity('customer_subscriptions')
@Index(['organization_id', 'plan_id'])
@Index(['status'])
@Index(['current_period_end'])
export class CustomerSubscription {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organization_id: string;

  @Column({ type: 'uuid' })
  plan_id: string;

  @Column({ type: 'varchar' })
  customer_id: string;

  @Column({ type: 'varchar', default: 'active' })
  status: string;

  @Column({ type: 'decimal', precision: 12, scale: 2 })
  current_price: number;

  @Column({ type: 'varchar', default: 'USD' })
  currency: string;

  @Column({ type: 'enum', enum: BillingInterval })
  billing_interval: BillingInterval;

  @Column({ type: 'date' })
  current_period_start: Date;

  @Column({ type: 'date' })
  current_period_end: Date;

  @Column({ type: 'date', nullable: true })
  trial_start: Date;

  @Column({ type: 'date', nullable: true })
  trial_end: Date;

  @Column({ type: 'date', nullable: true })
  canceled_at: Date;

  @Column({ type: 'boolean', default: false })
  cancel_at_period_end: boolean;

  @Column({ type: 'jsonb', default: {} })
  metadata: any;

  @Column({ type: 'integer', default: 0 })
  usage_quantity: number;

  @Column({ type: 'decimal', precision: 12, scale: 2, default: 0 })
  overage_amount: number;

  @Column({ type: 'timestamp with time zone', nullable: true })
  last_billing_date: Date;

  @Column({ type: 'timestamp with time zone', nullable: true })
  next_billing_date: Date;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;
}
