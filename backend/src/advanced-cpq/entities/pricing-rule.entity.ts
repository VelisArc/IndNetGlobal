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

export enum PricingRuleType {
  VOLUME_DISCOUNT = 'volume_discount',
  TIERED_PRICING = 'tiered_pricing',
  CUSTOMER_SPECIFIC = 'customer_specific',
  CONTRACT_PRICING = 'contract_pricing',
  PROMOTIONAL = 'promotional',
  BUNDLE_DISCOUNT = 'bundle_discount',
  LOYALTY = 'loyalty',
  SEASONAL = 'seasonal',
  CLEARANCE = 'clearance',
  CUSTOM = 'custom',
}

export enum PricingRuleScope {
  GLOBAL = 'global',
  CATEGORY = 'category',
  PRODUCT = 'product',
  CUSTOMER = 'customer',
  CUSTOMER_GROUP = 'customer_group',
  REGION = 'region',
  CHANNEL = 'channel',
}

export enum PricingOperator {
  EQUALS = 'equals',
  NOT_EQUALS = 'not_equals',
  GREATER_THAN = 'greater_than',
  GREATER_THAN_OR_EQUAL = 'greater_than_or_equal',
  LESS_THAN = 'less_than',
  LESS_THAN_OR_EQUAL = 'less_than_or_equal',
  IN = 'in',
  NOT_IN = 'not_in',
  CONTAINS = 'contains',
  BETWEEN = 'between',
}

@Entity('cpq_pricing_rules')
@Index(['organization_id', 'is_active', 'priority'])
@Index(['organization_id', 'type'])
@Index(['organization_id', 'valid_from', 'valid_until'])
export class PricingRule {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'organization_id' })
  organization_id: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ name: 'name', length: 255 })
  name: string;

  @Column({ name: 'description', type: 'text', nullable: true })
  description: string;

  @Column({ type: 'enum', enum: PricingRuleType })
  type: PricingRuleType;

  @Column({ type: 'enum', enum: PricingRuleScope, default: PricingRuleScope.GLOBAL })
  scope: PricingRuleScope;

  @Column({ name: 'scope_value', length: 255, nullable: true })
  scope_value: string;

  @Column({ name: 'priority', default: 100 })
  priority: number;

  @Column({ name: 'is_active', default: true })
  is_active: boolean;

  @Column({ name: 'is_stackable', default: false })
  is_stackable: boolean;

  @Column({ name: 'max_applications', nullable: true })
  max_applications: number;

  @Column({ name: 'conditions', type: 'jsonb' })
  conditions: {
    field: string;
    operator: PricingOperator;
    value: any;
    logical_operator?: 'AND' | 'OR';
  }[];

  @Column({ name: 'actions', type: 'jsonb' })
  actions: {
    type: 'percentage_discount' | 'fixed_discount' | 'set_price' | 'markup' | 'margin' | 'free_quantity';
    value: number;
    target_field?: string;
    parameters?: Record<string, any>;
  }[];

  @Column({ name: 'valid_from', type: 'date' })
  valid_from: Date;

  @Column({ name: 'valid_until', type: 'date', nullable: true })
  valid_until: Date;

  @Column({ name: 'applicable_days', type: 'simple-array', nullable: true })
  applicable_days: string[];

  @Column({ name: 'applicable_hours', type: 'jsonb', nullable: true })
  applicable_hours: { start: string; end: string; timezone: string };

  @Column({ name: 'customer_segments', type: 'simple-array', nullable: true })
  customer_segments: string[];

  @Column({ name: 'product_categories', type: 'simple-array', nullable: true })
  product_categories: string[];

  @Column({ name: 'product_ids', type: 'simple-array', nullable: true })
  product_ids: string[];

  @Column({ name: 'excluded_product_ids', type: 'simple-array', nullable: true })
  excluded_product_ids: string[];

  @Column({ name: 'minimum_quantity', type: 'decimal', precision: 10, scale: 3, nullable: true })
  minimum_quantity: number;

  @Column({ name: 'maximum_quantity', type: 'decimal', precision: 10, scale: 3, nullable: true })
  maximum_quantity: number;

  @Column({ name: 'minimum_order_value', type: 'decimal', precision: 15, scale: 2, nullable: true })
  minimum_order_value: number;

  @Column({ name: 'maximum_discount_percentage', type: 'decimal', precision: 5, scale: 2, nullable: true })
  maximum_discount_percentage: number;

  @Column({ name: 'maximum_discount_amount', type: 'decimal', precision: 15, scale: 2, nullable: true })
  maximum_discount_amount: number;

  @Column({ name: 'requires_approval', default: false })
  requires_approval: boolean;

  @Column({ name: 'approval_workflow_id', nullable: true })
  approval_workflow_id: string;

  @Column({ name: 'usage_count', default: 0 })
  usage_count: number;

  @Column({ name: 'total_discount_given', type: 'decimal', precision: 15, scale: 2, default: 0 })
  total_discount_given: number;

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