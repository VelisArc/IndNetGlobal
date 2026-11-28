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

export enum DiscountType {
  VOLUME = 'volume',
  EARLY_PAYMENT = 'early_payment',
  LOYALTY = 'loyalty',
  PROMOTIONAL = 'promotional',
  CLEARANCE = 'clearance',
  COMPETITIVE = 'competitive',
  STRATEGIC = 'strategic',
  PARTNER = 'partner',
  EMPLOYEE = 'employee',
  CUSTOM = 'custom',
}

export enum DiscountStatus {
  ACTIVE = 'active',
  PENDING_APPROVAL = 'pending_approval',
  APPROVED = 'approved',
  REJECTED = 'rejected',
  EXPIRED = 'expired',
  ARCHIVED = 'archived',
}

export enum DiscountScope {
  GLOBAL = 'global',
  CUSTOMER = 'customer',
  CUSTOMER_GROUP = 'customer_group',
  PRODUCT = 'product',
  PRODUCT_CATEGORY = 'product_category',
  REGION = 'region',
  CHANNEL = 'channel',
  QUOTE = 'quote',
  ORDER = 'order',
}

@Entity('cpq_discounts')
@Index(['organization_id', 'status'])
@Index(['organization_id', 'type'])
@Index(['organization_id', 'valid_from', 'valid_until'])
@Index(['discount_code'], { unique: true })
export class CpqDiscount {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'organization_id' })
  organization_id: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ name: 'discount_code', length: 50 })
  discount_code: string;

  @Column({ name: 'name', length: 255 })
  name: string;

  @Column({ name: 'description', type: 'text', nullable: true })
  description: string;

  @Column({ type: 'enum', enum: DiscountType })
  type: DiscountType;

  @Column({ type: 'enum', enum: DiscountScope, default: DiscountScope.GLOBAL })
  scope: DiscountScope;

  @Column({ name: 'scope_value', length: 255, nullable: true })
  scope_value: string;

  @Column({ type: 'enum', enum: DiscountStatus, default: DiscountStatus.PENDING_APPROVAL })
  status: DiscountStatus;

  @Column({ name: 'discount_percentage', type: 'decimal', precision: 5, scale: 2, nullable: true })
  discount_percentage: number;

  @Column({ name: 'discount_amount', type: 'decimal', precision: 15, scale: 2, nullable: true })
  discount_amount: number;

  @Column({ name: 'discount_type', length: 20, default: 'percentage' })
  discount_type: string;

  @Column({ name: 'minimum_order_value', type: 'decimal', precision: 15, scale: 2, nullable: true })
  minimum_order_value: number;

  @Column({ name: 'maximum_discount_amount', type: 'decimal', precision: 15, scale: 2, nullable: true })
  maximum_discount_amount: number;

  @Column({ name: 'maximum_discount_percentage', type: 'decimal', precision: 5, scale: 2, nullable: true })
  maximum_discount_percentage: number;

  @Column({ name: 'valid_from', type: 'date' })
  valid_from: Date;

  @Column({ name: 'valid_until', type: 'date', nullable: true })
  valid_until: Date;

  @Column({ name: 'applicable_days', type: 'simple-array', nullable: true })
  applicable_days: string[];

  @Column({ name: 'usage_limit', nullable: true })
  usage_limit: number;

  @Column({ name: 'usage_count', default: 0 })
  usage_count: number;

  @Column({ name: 'per_customer_limit', nullable: true })
  per_customer_limit: number;

  @Column({ name: 'requires_approval', default: false })
  requires_approval: boolean;

  @Column({ name: 'approval_workflow_id', nullable: true })
  approval_workflow_id: string;

  @Column({ name: 'approved_by_id', nullable: true })
  approved_by_id: string;

  @ManyToOne(() => User, { nullable: true })
  @JoinColumn({ name: 'approved_by_id' })
  approved_by: User;

  @Column({ name: 'approved_at', nullable: true })
  approved_at: Date;

  @Column({ name: 'customer_segments', type: 'simple-array', nullable: true })
  customer_segments: string[];

  @Column({ name: 'product_categories', type: 'simple-array', nullable: true })
  product_categories: string[];

  @Column({ name: 'product_ids', type: 'simple-array', nullable: true })
  product_ids: string[];

  @Column({ name: 'excluded_product_ids', type: 'simple-array', nullable: true })
  excluded_product_ids: string[];

  @Column({ name: 'stackable_with', type: 'simple-array', nullable: true })
  stackable_with: string[];

  @Column({ name: 'auto_apply', default: false })
  auto_apply: boolean;

  @Column({ name: 'priority', default: 100 })
  priority: number;

  @Column({ name: 'created_by_id' })
  created_by_id: string;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'created_by_id' })
  created_by: User;

  @Column({ name: 'metadata', type: 'jsonb', nullable: true })
  metadata: Record<string, any>;

  @CreateDateColumn({ name: 'created_at' })
  created_at: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updated_at: Date;
}