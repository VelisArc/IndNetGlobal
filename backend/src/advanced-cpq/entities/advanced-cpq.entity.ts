import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  ManyToOne,
  JoinColumn,
  Index,
  OneToMany,
} from 'typeorm';
import { Organization } from '../../iam/entities/organization.entity';
import { User } from '../../iam/entities/user.entity';
import { Product } from '../../catalog/entities/product.entity';
import { SupplierProfile } from '../../public-profile/entities/supplier-profile.entity';

export enum QuoteStatus {
  DRAFT = 'draft',
  PENDING_APPROVAL = 'pending_approval',
  APPROVED = 'approved',
  SENT = 'sent',
  VIEWED = 'viewed',
  ACCEPTED = 'accepted',
  REJECTED = 'rejected',
  EXPIRED = 'expired',
  REVISED = 'revised',
}

export enum ConfigurationStatus {
  INCOMPLETE = 'incomplete',
  COMPLETE = 'complete',
  VALIDATED = 'validated',
  INVALID = 'invalid',
}

export enum PricingMethod {
  LIST = 'list',
  COST_PLUS = 'cost_plus',
  MARKET = 'market',
  CUSTOMER_SPECIFIC = 'customer_specific',
  VOLUME_BASED = 'volume_based',
  CONTRACT = 'contract',
  PROMOTIONAL = 'promotional',
  DYNAMIC = 'dynamic',
}

@Entity('cpq_product_configurations')
@Index(['organization_id', 'product_id', 'status'])
@Index(['configuration_number', 'organization_id'], { unique: true })
export class ProductConfiguration {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', length: 50 })
  @Index()
  configuration_number: string;

  @Column({ type: 'uuid' })
  @Index()
  product_id: string;

  @ManyToOne(() => Product)
  @JoinColumn({ name: 'product_id' })
  product: Product;

  @Column({ type: 'enum', enum: ConfigurationStatus, default: ConfigurationStatus.INCOMPLETE })
  status: ConfigurationStatus;

  @Column({ type: 'jsonb', nullable: true })
  selected_options: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  attributes: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  constraints: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  calculated_values: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  bom_explosion: Record<string, any>;

  @Column({ type: 'decimal', precision: 18, scale: 4, default: 0 })
  base_price: number;

  @Column({ type: 'decimal', precision: 18, scale: 4, default: 0 })
  options_price: number;

  @Column({ type: 'decimal', precision: 18, scale: 4, default: 0 })
  total_price: number;

  @Column({ type: 'varchar', length: 3, default: 'USD' })
  currency: string;

  @Column({ type: 'uuid', nullable: true })
  @Index()
  created_by_id: string;

  @ManyToOne(() => User, { nullable: true })
  @JoinColumn({ name: 'created_by_id' })
  created_by: User;

  @Column({ type: 'uuid', nullable: true })
  @Index()
  validated_by_id: string;

  @ManyToOne(() => User, { nullable: true })
  @JoinColumn({ name: 'validated_by_id' })
  validated_by: User;

  @Column({ type: 'timestamp', nullable: true })
  validated_at: Date;

  @Column({ type: 'jsonb', nullable: true })
  metadata: Record<string, any>;

  @Column({ type: 'uuid' })
  @Index()
  organization_id: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}

@Entity('cpq_quotes')
@Index(['organization_id', 'status'])
@Index(['organization_id', 'customer_id', 'status'])
@Index(['quote_number', 'organization_id'], { unique: true })
@Index(['valid_until', 'status'])
export class Quote {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', length: 50 })
  @Index()
  quote_number: string;

  @Column({ type: 'enum', enum: QuoteStatus, default: QuoteStatus.DRAFT })
  status: QuoteStatus;

  @Column({ type: 'uuid', nullable: true })
  @Index()
  customer_id: string;

  @ManyToOne(() => SupplierProfile, { nullable: true })
  @JoinColumn({ name: 'customer_id' })
  customer: SupplierProfile;

  @Column({ type: 'varchar', length: 255, nullable: true })
  customer_name: string;

  @Column({ type: 'text', nullable: true })
  customer_address: string;

  @Column({ type: 'uuid', nullable: true })
  @Index()
  opportunity_id: string;

  @Column({ type: 'date' })
  quote_date: Date;

  @Column({ type: 'date', nullable: true })
  valid_until: Date;

  @Column({ type: 'decimal', precision: 18, scale: 4, default: 0 })
  subtotal: number;

  @Column({ type: 'decimal', precision: 18, scale: 4, default: 0 })
  discount_amount: number;

  @Column({ type: 'decimal', precision: 5, scale: 2, default: 0 })
  discount_percentage: number;

  @Column({ type: 'decimal', precision: 18, scale: 4, default: 0 })
  tax_amount: number;

  @Column({ type: 'decimal', precision: 18, scale: 4, default: 0 })
  shipping_amount: number;

  @Column({ type: 'decimal', precision: 18, scale: 4, default: 0 })
  total_amount: number;

  @Column({ type: 'varchar', length: 3, default: 'USD' })
  currency: string;

  @Column({ type: 'decimal', precision: 18, scale: 6, default: 1 })
  exchange_rate: number;

  @Column({ type: 'jsonb', nullable: true })
  payment_terms: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  delivery_terms: Record<string, any>;

  @Column({ type: 'text', nullable: true })
  terms_conditions: string;

  @Column({ type: 'text', nullable: true })
  notes: string;

  @Column({ type: 'uuid', nullable: true })
  @Index()
  created_by_id: string;

  @ManyToOne(() => User, { nullable: true })
  @JoinColumn({ name: 'created_by_id' })
  created_by: User;

  @Column({ type: 'uuid', nullable: true })
  @Index()
  approved_by_id: string;

  @ManyToOne(() => User, { nullable: true })
  @JoinColumn({ name: 'approved_by_id' })
  approved_by: User;

  @Column({ type: 'timestamp', nullable: true })
  approved_at: Date;

  @Column({ type: 'timestamp', nullable: true })
  sent_at: Date;

  @Column({ type: 'timestamp', nullable: true })
  accepted_at: Date;

  @Column({ type: 'jsonb', nullable: true })
  metadata: Record<string, any>;

  @Column({ type: 'uuid' })
  @Index()
  organization_id: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;

  @OneToMany(() => QuoteLine, (l) => l.quote)
  lines: QuoteLine[];
}

@Entity('cpq_quote_lines')
@Index(['quote_id', 'line_number'])
@Index(['product_id'])
export class QuoteLine {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  @Index()
  quote_id: string;

  @ManyToOne(() => Quote, (q) => q.lines, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'quote_id' })
  quote: Quote;

  @Column({ type: 'int' })
  line_number: number;

  @Column({ type: 'uuid', nullable: true })
  @Index()
  product_id: string;

  @ManyToOne(() => Product, { nullable: true })
  @JoinColumn({ name: 'product_id' })
  product: Product;

  @Column({ type: 'uuid', nullable: true })
  @Index()
  configuration_id: string;

  @ManyToOne(() => ProductConfiguration, { nullable: true })
  @JoinColumn({ name: 'configuration_id' })
  configuration: ProductConfiguration;

  @Column({ type: 'varchar', length: 255 })
  description: string;

  @Column({ type: 'decimal', precision: 18, scale: 4, default: 1 })
  quantity: number;

  @Column({ type: 'varchar', length: 20, default: 'EA' })
  unit_of_measure: string;

  @Column({ type: 'decimal', precision: 18, scale: 4, default: 0 })
  unit_price: number;

  @Column({ type: 'enum', enum: PricingMethod, default: PricingMethod.LIST })
  pricing_method: PricingMethod;

  @Column({ type: 'decimal', precision: 18, scale: 4, default: 0 })
  discount_amount: number;

  @Column({ type: 'decimal', precision: 5, scale: 2, default: 0 })
  discount_percentage: number;

  @Column({ type: 'decimal', precision: 18, scale: 4, default: 0 })
  line_total: number;

  @Column({ type: 'jsonb', nullable: true })
  pricing_details: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  metadata: Record<string, any>;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}

export enum RuleType {
  CONSTRAINT = 'constraint',
  RECOMMENDATION = 'recommendation',
  PRICING = 'pricing',
  DISCOUNT = 'discount',
  VALIDATION = 'validation',
  COMPATIBILITY = 'compatibility',
  DEPENDENCY = 'dependency',
  EXCLUSION = 'exclusion',
  REQUIRED = 'required',
  DEFAULT = 'default',
}

export enum RuleOperator {
  EQUALS = 'equals',
  NOT_EQUALS = 'not_equals',
  GREATER_THAN = 'greater_than',
  LESS_THAN = 'less_than',
  GREATER_EQUAL = 'greater_equal',
  LESS_EQUAL = 'less_equal',
  CONTAINS = 'contains',
  NOT_CONTAINS = 'not_contains',
  IN = 'in',
  NOT_IN = 'not_in',
  REGEX = 'regex',
  CUSTOM = 'custom',
}

@Entity('cpq_rules')
@Index(['organization_id', 'rule_type', 'is_active'])
@Index(['product_id', 'rule_type'])
export class ConfigurationRule {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', length: 100 })
  @Index()
  code: string;

  @Column({ type: 'varchar', length: 255 })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ type: 'enum', enum: RuleType })
  rule_type: RuleType;

  @Column({ type: 'uuid', nullable: true })
  @Index()
  product_id: string;

  @ManyToOne(() => Product, { nullable: true })
  @JoinColumn({ name: 'product_id' })
  product: Product;

  @Column({ type: 'jsonb', nullable: true })
  condition: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  action: Record<string, any>;

  @Column({ type: 'int', default: 100 })
  priority: number;

  @Column({ type: 'boolean', default: true })
  is_active: boolean;

  @Column({ type: 'date', nullable: true })
  effective_date: Date;

  @Column({ type: 'date', nullable: true })
  expiration_date: Date;

  @Column({ type: 'uuid', nullable: true })
  @Index()
  created_by_id: string;

  @ManyToOne(() => User, { nullable: true })
  @JoinColumn({ name: 'created_by_id' })
  created_by: User;

  @Column({ type: 'jsonb', nullable: true })
  metadata: Record<string, any>;

  @Column({ type: 'uuid' })
  @Index()
  organization_id: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}

export enum DiscountType {
  PERCENTAGE = 'percentage',
  FIXED_AMOUNT = 'fixed_amount',
  VOLUME = 'volume',
  TIERED = 'tiered',
  CUSTOMER = 'customer',
  PROMOTIONAL = 'promotional',
  SEASONAL = 'seasonal',
  CLEARANCE = 'clearance',
}

export enum DiscountStatus {
  ACTIVE = 'active',
  INACTIVE = 'inactive',
  EXPIRED = 'expired',
  SCHEDULED = 'scheduled',
}

@Entity('cpq_discounts')
@Index(['organization_id', 'discount_type', 'status'])
@Index(['discount_code', 'organization_id'], { unique: true })
@Index(['valid_from', 'valid_until', 'status'])
export class Discount {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', length: 50 })
  @Index()
  discount_code: string;

  @Column({ type: 'varchar', length: 255 })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ type: 'enum', enum: DiscountType })
  discount_type: DiscountType;

  @Column({ type: 'enum', enum: DiscountStatus, default: DiscountStatus.ACTIVE })
  status: DiscountStatus;

  @Column({ type: 'decimal', precision: 18, scale: 4, default: 0 })
  value: number;

  @Column({ type: 'boolean', default: false })
  is_percentage: boolean;

  @Column({ type: 'uuid', nullable: true })
  @Index()
  product_id: string;

  @ManyToOne(() => Product, { nullable: true })
  @JoinColumn({ name: 'product_id' })
  product: Product;

  @Column({ type: 'uuid', nullable: true })
  @Index()
  customer_id: string;

  @ManyToOne(() => SupplierProfile, { nullable: true })
  @JoinColumn({ name: 'customer_id' })
  customer: SupplierProfile;

  @Column({ type: 'jsonb', nullable: true })
  conditions: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  tier_thresholds: Record<string, any>;

  @Column({ type: 'date', nullable: true })
  valid_from: Date;

  @Column({ type: 'date', nullable: true })
  valid_until: Date;

  @Column({ type: 'int', default: 0 })
  max_uses: number;

  @Column({ type: 'int', default: 0 })
  current_uses: number;

  @Column({ type: 'boolean', default: false })
  requires_approval: boolean;

  @Column({ type: 'uuid', nullable: true })
  @Index()
  approved_by_id: string;

  @ManyToOne(() => User, { nullable: true })
  @JoinColumn({ name: 'approved_by_id' })
  approved_by: User;

  @Column({ type: 'timestamp', nullable: true })
  approved_at: Date;

  @Column({ type: 'jsonb', nullable: true })
  metadata: Record<string, any>;

  @Column({ type: 'uuid' })
  @Index()
  organization_id: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}