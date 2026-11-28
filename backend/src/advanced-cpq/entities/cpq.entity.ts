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
  WITHDRAWN = 'withdrawn',
  CONVERTED = 'converted',
}

export enum ConfigurationStatus {
  INCOMPLETE = 'incomplete',
  VALID = 'valid',
  INVALID = 'invalid',
  LOCKED = 'locked',
}

export enum PricingMethod {
  FIXED = 'fixed',
  COST_PLUS = 'cost_plus',
  MARGIN_BASED = 'margin_based',
  MARKET_BASED = 'market_based',
  TIERED = 'tiered',
  VOLUME = 'volume',
  SUBSCRIPTION = 'subscription',
  USAGE_BASED = 'usage_based',
  CUSTOM = 'custom',
}

export enum DiscountType {
  PERCENTAGE = 'percentage',
  FIXED_AMOUNT = 'fixed_amount',
  TIERED = 'tiered',
  VOLUME = 'volume',
  PROMOTIONAL = 'promotional',
  LOYALTY = 'loyalty',
  CONTRACT = 'contract',
}

export enum ApprovalStatus {
  PENDING = 'pending',
  APPROVED = 'approved',
  REJECTED = 'rejected',
  DELEGATED = 'delegated',
  ESCALATED = 'escalated',
}

export enum TemplateType {
  PRODUCT = 'product',
  BUNDLE = 'bundle',
  SERVICE = 'service',
  SUBSCRIPTION = 'subscription',
  MASTER = 'master',
}

@Entity('cpq_products')
@Index(['organization_id', 'status'])
@Index(['organization_id', 'product_id'], { unique: true })
@Index(['code', 'organization_id'], { unique: true })
export class CPQProduct {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', length: 50 })
  @Index()
  code: string;

  @Column({ type: 'varchar', length: 200 })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ type: 'enum', enum: ['active', 'inactive', 'archived'], default: 'active' })
  status: string;

  @Column({ type: 'uuid', nullable: true })
  @Index()
  product_id: string;

  @ManyToOne(() => Product, { nullable: true })
  @JoinColumn({ name: 'product_id' })
  product: Product;

  @Column({ type: 'enum', enum: TemplateType, default: TemplateType.PRODUCT })
  template_type: TemplateType;

  @Column({ type: 'boolean', default: false })
  is_configurable: boolean;

  @Column({ type: 'boolean', default: false })
  is_bundle: boolean;

  @Column({ type: 'jsonb', nullable: true })
  configuration_model: {
    attributes: {
      id: string;
      name: string;
      label: string;
      type: 'string' | 'number' | 'boolean' | 'select' | 'multi_select' | 'date' | 'file';
      required: boolean;
      default_value?: any;
      validation_rules?: Record<string, any>;
      dependencies?: { attribute_id: string; condition: string; value: any }[];
      options?: { value: string; label: string; price_adjustment?: number }[];
      display_order: number;
      group?: string;
      help_text?: string;
    }[];
    rules: {
      id: string;
      name: string;
      type: 'visibility' | 'requirement' | 'exclusion' | 'calculation' | 'pricing';
      condition: string;
      action: Record<string, any>;
      priority: number;
    }[];
    constraints: {
      id: string;
      name: string;
      type: 'min' | 'max' | 'equals' | 'not_equals' | 'sum' | 'custom';
      attributes: string[];
      condition: string;
      message: string;
    }[];
  };

  @Column({ type: 'jsonb', nullable: true })
  pricing_model: {
    method: PricingMethod;
    base_price: number;
    currency: string;
    cost_basis?: number;
    margin_percentage?: number;
    markup_percentage?: number;
    tiered_pricing?: {
      min_quantity: number;
      max_quantity: number;
      price: number;
    }[];
    volume_discounts?: {
      threshold: number;
      discount_type: DiscountType;
      discount_value: number;
    }[];
    subscription_pricing?: {
      billing_cycle: 'monthly' | 'quarterly' | 'yearly';
      price_per_cycle: number;
      setup_fee?: number;
      trial_days?: number;
    };
    usage_pricing?: {
      unit: string;
      price_per_unit: number;
      included_units?: number;
      overage_price?: number;
    };
    custom_formula?: string;
  };

  @Column({ type: 'jsonb', nullable: true })
  discount_rules: {
    id: string;
    name: string;
    type: DiscountType;
    condition: string;
    value: number;
    priority: number;
    stackable: boolean;
    valid_from?: Date;
    valid_to?: Date;
    customer_segments?: string[];
    product_codes?: string[];
  }[];

  @Column({ type: 'jsonb', nullable: true })
  bundle_components: {
    product_id: string;
    product_code: string;
    quantity: number;
    is_optional: boolean;
    default_selected: boolean;
    price_adjustment: number;
    configuration_overrides?: Record<string, any>;
  }[];

  @Column({ type: 'jsonb', nullable: true })
  compatible_products: string[];

  @Column({ type: 'jsonb', nullable: true })
  incompatible_products: string[];

  @Column({ type: 'jsonb', nullable: true })
  required_products: string[];

  @Column({ type: 'jsonb', nullable: true })
  substitute_products: { product_code: string; reason: string }[];

  @Column({ type: 'jsonb', nullable: true })
  upsell_products: { product_code: string; trigger_condition: string }[];

  @Column({ type: 'jsonb', nullable: true })
  cross_sell_products: { product_code: string; trigger_condition: string }[];

  @Column({ type: 'jsonb', nullable: true })
  sales_assets: {
    brochures: string[];
    datasheets: string[];
    videos: string[];
    case_studies: string[];
    presentations: string[];
  };

  @Column({ type: 'jsonb', nullable: true })
  metadata: Record<string, any>;

  @Column({ type: 'uuid' })
  @Index()
  organization_id: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ type: 'uuid', nullable: true })
  created_by_id: string;

  @ManyToOne(() => User, { nullable: true })
  @JoinColumn({ name: 'created_by_id' })
  createdBy: User;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}

@Entity('cpq_quotes')
@Index(['organization_id', 'status'])
@Index(['organization_id', 'quote_number'], { unique: true })
@Index(['organization_id', 'account_id'])
@Index(['organization_id', 'opportunity_id'])
@Index(['organization_id', 'valid_until'])
export class Quote {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', length: 50 })
  @Index()
  quote_number: string;

  @Column({ type: 'varchar', length: 200 })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ type: 'enum', enum: QuoteStatus, default: QuoteStatus.DRAFT })
  status: QuoteStatus;

  @Column({ type: 'uuid', nullable: true })
  @Index()
  account_id: string;

  @ManyToOne(() => SupplierProfile, { nullable: true })
  @JoinColumn({ name: 'account_id' })
  account: SupplierProfile;

  @Column({ type: 'uuid', nullable: true })
  @Index()
  contact_id: string;

  @Column({ type: 'uuid', nullable: true })
  @Index()
  opportunity_id: string;

  @Column({ type: 'uuid', nullable: true })
  @Index()
  owner_id: string;

  @ManyToOne(() => User, { nullable: true })
  @JoinColumn({ name: 'owner_id' })
  owner: User;

  @Column({ type: 'date' })
  @Index()
  valid_until: Date;

  @Column({ type: 'date', nullable: true })
  submitted_at: Date;

  @Column({ type: 'date', nullable: true })
  approved_at: Date;

  @Column({ type: 'date', nullable: true })
  accepted_at: Date;

  @Column({ type: 'date', nullable: true })
  rejected_at: Date;

  @Column({ type: 'text', nullable: true })
  rejection_reason: string;

  @Column({ type: 'jsonb', nullable: true })
  billing_address: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  shipping_address: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  payment_terms: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  delivery_terms: Record<string, any>;

  @Column({ type: 'decimal', precision: 18, scale: 2, default: 0 })
  subtotal: number;

  @Column({ type: 'decimal', precision: 18, scale: 2, default: 0 })
  discount_amount: number;

  @Column({ type: 'decimal', precision: 18, scale: 2, default: 0 })
  tax_amount: number;

  @Column({ type: 'decimal', precision: 18, scale: 2, default: 0 })
  shipping_amount: number;

  @Column({ type: 'decimal', precision: 18, scale: 2, default: 0 })
  total_amount: number;

  @Column({ type: 'varchar', length: 3, default: 'USD' })
  currency: string;

  @Column({ type: 'decimal', precision: 10, scale: 4, default: 1 })
  exchange_rate: number;

  @Column({ type: 'decimal', precision: 18, scale: 2, default: 0 })
  total_amount_usd: number;

  @Column({ type: 'jsonb', nullable: true })
  approval_workflow: {
    required: boolean;
    current_step: number;
    steps: {
      step: number;
      name: string;
      approver_role: string;
      approver_id?: string;
      status: ApprovalStatus;
      comments?: string;
      decided_at?: Date;
    }[];
  };

  @Column({ type: 'jsonb', nullable: true })
  terms_conditions: string;

  @Column({ type: 'jsonb', nullable: true })
  internal_notes: string;

  @Column({ type: 'jsonb', nullable: true })
  customer_notes: string;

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

  @OneToMany(() => QuoteVersion, (v) => v.quote)
  versions: QuoteVersion[];
}

@Entity('cpq_quote_lines')
@Index(['quote_id', 'line_number'])
@Index(['quote_id', 'product_id'])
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

  @ManyToOne(() => CPQProduct, { nullable: true })
  @JoinColumn({ name: 'product_id' })
  product: CPQProduct;

  @Column({ type: 'varchar', length: 50 })
  product_code: string;

  @Column({ type: 'varchar', length: 200 })
  product_name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ type: 'decimal', precision: 18, scale: 4, default: 1 })
  quantity: number;

  @Column({ type: 'varchar', length: 20, nullable: true })
  unit_of_measure: string;

  @Column({ type: 'jsonb', nullable: true })
  configuration: Record<string, any>;

  @Column({ type: 'enum', enum: ConfigurationStatus, default: ConfigurationStatus.INCOMPLETE })
  configuration_status: ConfigurationStatus;

  @Column({ type: 'jsonb', nullable: true })
  configuration_validation: {
    is_valid: boolean;
    errors: string[];
    warnings: string[];
  };

  @Column({ type: 'decimal', precision: 18, scale: 4 })
  list_price: number;

  @Column({ type: 'decimal', precision: 18, scale: 4, default: 0 })
  discount_percentage: number;

  @Column({ type: 'decimal', precision: 18, scale: 4, default: 0 })
  discount_amount: number;

  @Column({ type: 'decimal', precision: 18, scale: 4 })
  net_price: number;

  @Column({ type: 'decimal', precision: 18, scale: 4 })
  extended_price: number;

  @Column({ type: 'decimal', precision: 18, scale: 4, default: 0 })
  tax_amount: number;

  @Column({ type: 'jsonb', nullable: true })
  applied_discounts: {
    rule_id: string;
    name: string;
    type: DiscountType;
    value: number;
  }[];

  @Column({ type: 'jsonb', nullable: true })
  pricing_details: {
    method: PricingMethod;
    base_price: number;
    adjustments: { type: string; amount: number; description: string }[];
  };

  @Column({ type: 'jsonb', nullable: true })
  cost_details: {
    unit_cost: number;
    total_cost: number;
    margin: number;
    margin_percentage: number;
  };

  @Column({ type: 'jsonb', nullable: true })
  delivery_schedule: {
    start_date: Date;
    end_date: Date;
    milestones: { date: Date; quantity: number; description: string }[];
  };

  @Column({ type: 'jsonb', nullable: true })
  metadata: Record<string, any>;

  @Column({ type: 'uuid' })
  @Index()
  organization_id: string;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}

@Entity('cpq_quote_versions')
@Index(['quote_id', 'version_number'])
export class QuoteVersion {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  @Index()
  quote_id: string;

  @ManyToOne(() => Quote, (q) => q.versions, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'quote_id' })
  quote: Quote;

  @Column({ type: 'int' })
  version_number: number;

  @Column({ type: 'varchar', length: 100 })
  version_label: string;

  @Column({ type: 'text', nullable: true })
  change_summary: string;

  @Column({ type: 'jsonb' })
  snapshot: Record<string, any>;

  @Column({ type: 'uuid', nullable: true })
  created_by_id: string;

  @ManyToOne(() => User, { nullable: true })
  @JoinColumn({ name: 'created_by_id' })
  createdBy: User;

  @Column({ type: 'uuid' })
  @Index()
  organization_id: string;

  @CreateDateColumn()
  created_at: Date;
}

@Entity('cpq_quote_templates')
@Index(['organization_id', 'name'], { unique: true })
export class QuoteTemplate {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', length: 100 })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ type: 'jsonb' })
  template: {
    header: Record<string, any>;
    footer: Record<string, any>;
    sections: {
      name: string;
      fields: string[];
      layout: 'table' | 'list' | 'grid';
    }[];
    branding: {
      logo_url: string;
      primary_color: string;
      secondary_color: string;
      font_family: string;
    };
    terms_conditions: string;
    page_settings: {
      orientation: 'portrait' | 'landscape';
      margins: { top: number; bottom: number; left: number; right: number };
    };
  };

  @Column({ type: 'boolean', default: false })
  is_default: boolean;

  @Column({ type: 'enum', enum: ['active', 'inactive'], default: 'active' })
  status: string;

  @Column({ type: 'uuid' })
  @Index()
  organization_id: string;

  @Column({ type: 'uuid', nullable: true })
  created_by_id: string;

  @ManyToOne(() => User, { nullable: true })
  @JoinColumn({ name: 'created_by_id' })
  createdBy: User;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}

@Entity('cpq_approval_rules')
@Index(['organization_id', 'is_active'])
export class ApprovalRule {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', length: 100 })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ type: 'jsonb' })
  conditions: {
    field: string;
    operator: 'equals' | 'not_equals' | 'greater_than' | 'less_than' | 'in' | 'not_in' | 'contains';
    value: any;
  }[];

  @Column({ type: 'jsonb' })
  approval_steps: {
    step: number;
    name: string;
    approver_type: 'role' | 'user' | 'manager' | 'group';
    approver_value: string;
    escalation_days?: number;
    escalation_to?: string;
    is_parallel: boolean;
  }[];

  @Column({ type: 'int', default: 0 })
  priority: number;

  @Column({ type: 'boolean', default: true })
  is_active: boolean;

  @Column({ type: 'uuid' })
  @Index()
  organization_id: string;

  @Column({ type: 'uuid', nullable: true })
  created_by_id: string;

  @ManyToOne(() => User, { nullable: true })
  @JoinColumn({ name: 'created_by_id' })
  createdBy: User;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}

@Entity('cpq_price_books')
@Index(['organization_id', 'name'], { unique: true })
export class PriceBook {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', length: 100 })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ type: 'varchar', length: 3, default: 'USD' })
  currency: string;

  @Column({ type: 'boolean', default: false })
  is_standard: boolean;

  @Column({ type: 'boolean', default: true })
  is_active: boolean;

  @Column({ type: 'date', nullable: true })
  valid_from: Date;

  @Column({ type: 'date', nullable: true })
  valid_to: Date;

  @Column({ type: 'jsonb', nullable: true })
  adjustment_rules: {
    product_code: string;
    adjustment_type: 'percentage' | 'fixed' | 'override';
    value: number;
    conditions?: Record<string, any>;
  }[];

  @Column({ type: 'uuid' })
  @Index()
  organization_id: string;

  @Column({ type: 'uuid', nullable: true })
  created_by_id: string;

  @ManyToOne(() => User, { nullable: true })
  @JoinColumn({ name: 'created_by_id' })
  createdBy: User;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;

  @OneToMany(() => PriceBookEntry, (e) => e.priceBook)
  entries: PriceBookEntry[];
}

@Entity('cpq_price_book_entries')
@Index(['price_book_id', 'product_code'], { unique: true })
export class PriceBookEntry {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  @Index()
  price_book_id: string;

  @ManyToOne(() => PriceBook, (p) => p.entries, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'price_book_id' })
  priceBook: PriceBook;

  @Column({ type: 'varchar', length: 50 })
  product_code: string;

  @Column({ type: 'decimal', precision: 18, scale: 4 })
  price: number;

  @Column({ type: 'jsonb', nullable: true })
  tiered_pricing: {
    min_quantity: number;
    max_quantity: number;
    price: number;
  }[];

  @Column({ type: 'jsonb', nullable: true })
  metadata: Record<string, any>;

  @Column({ type: 'uuid' })
  @Index()
  organization_id: string;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}

@Entity('cpq_promotions')
@Index(['organization_id', 'code'], { unique: true })
@Index(['organization_id', 'status'])
@Index(['organization_id', 'valid_from', 'valid_to'])
export class Promotion {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', length: 50 })
  @Index()
  code: string;

  @Column({ type: 'varchar', length: 200 })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ type: 'enum', enum: DiscountType })
  discount_type: DiscountType;

  @Column({ type: 'decimal', precision: 18, scale: 4 })
  discount_value: number;

  @Column({ type: 'date' })
  @Index()
  valid_from: Date;

  @Column({ type: 'date' })
  @Index()
  valid_to: Date;

  @Column({ type: 'jsonb', nullable: true })
  conditions: {
    min_order_value?: number;
    max_uses?: number;
    max_uses_per_customer?: number;
    customer_segments?: string[];
    product_codes?: string[];
    categories?: string[];
    channels?: string[];
    coupon_code?: string;
  };

  @Column({ type: 'int', default: 0 })
  usage_count: number;

  @Column({ type: 'enum', enum: ['draft', 'active', 'paused', 'expired', 'archived'], default: 'draft' })
  status: string;

  @Column({ type: 'uuid' })
  @Index()
  organization_id: string;

  @Column({ type: 'uuid', nullable: true })
  created_by_id: string;

  @ManyToOne(() => User, { nullable: true })
  @JoinColumn({ name: 'created_by_id' })
  createdBy: User;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}

@Entity('cpq_guided_selling')
@Index(['organization_id', 'status'])
export class GuidedSellingFlow {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', length: 100 })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ type: 'jsonb' })
  flow_definition: {
    steps: {
      id: string;
      name: string;
      type: 'question' | 'recommendation' | 'configuration' | 'summary';
      question?: {
        text: string;
        type: 'single_choice' | 'multi_choice' | 'scale' | 'text' | 'boolean';
        options?: { value: string; label: string; next_step?: string }[];
        validation?: Record<string, any>;
      };
      recommendation?: {
        logic: string;
        products: string[];
        scoring?: Record<string, number>;
      };
      configuration?: {
        product_code: string;
        preset_values?: Record<string, any>;
      };
      conditions?: {
        field: string;
        operator: string;
        value: any;
        next_step: string;
      }[];
    }[];
    start_step: string;
  };

  @Column({ type: 'enum', enum: ['active', 'inactive', 'draft'], default: 'draft' })
  status: string;

  @Column({ type: 'jsonb', nullable: true })
  targeting: {
    customer_segments: string[];
    channels: string[];
    regions: string[];
    languages: string[];
  };

  @Column({ type: 'int', default: 0 })
  usage_count: number;

  @Column({ type: 'decimal', precision: 5, scale: 2, default: 0 })
  conversion_rate: number;

  @Column({ type: 'uuid' })
  @Index()
  organization_id: string;

  @Column({ type: 'uuid', nullable: true })
  created_by_id: string;

  @ManyToOne(() => User, { nullable: true })
  @JoinColumn({ name: 'created_by_id' })
  createdBy: User;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}

@Entity('cpq_quote_analytics')
@Index(['organization_id', 'date'])
@Index(['organization_id', 'owner_id', 'date'])
export class QuoteAnalytics {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'date' })
  @Index()
  date: Date;

  @Column({ type: 'uuid', nullable: true })
  @Index()
  owner_id: string;

  @Column({ type: 'int', default: 0 })
  quotes_created: number;

  @Column({ type: 'int', default: 0 })
  quotes_sent: number;

  @Column({ type: 'int', default: 0 })
  quotes_accepted: number;

  @Column({ type: 'int', default: 0 })
  quotes_rejected: number;

  @Column({ type: 'int', default: 0 })
  quotes_expired: number;

  @Column({ type: 'decimal', precision: 18, scale: 2, default: 0 })
  total_quoted_value: number;

  @Column({ type: 'decimal', precision: 18, scale: 2, default: 0 })
  total_won_value: number;

  @Column({ type: 'decimal', precision: 5, scale: 2, default: 0 })
  win_rate: number;

  @Column({ type: 'decimal', precision: 10, scale: 2, default: 0 })
  avg_quote_value: number;

  @Column({ type: 'decimal', precision: 10, scale: 2, default: 0 })
  avg_time_to_close_hours: number;

  @Column({ type: 'decimal', precision: 10, scale: 2, default: 0 })
  avg_discount_percentage: number;

  @Column({ type: 'jsonb', nullable: true })
  by_product: Record<string, { quotes: number; won: number; value: number }>;

  @Column({ type: 'jsonb', nullable: true })
  by_customer_segment: Record<string, { quotes: number; won: number; value: number }>;

  @Column({ type: 'uuid' })
  @Index()
  organization_id: string;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}