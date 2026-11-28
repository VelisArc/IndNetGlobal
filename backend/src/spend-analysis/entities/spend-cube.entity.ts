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
import { Product } from '../../catalog/entities/product.entity';
import { SupplierProfile } from '../../public-profile/entities/supplier-profile.entity';
import { User } from '../../iam/entities/user.entity';
import { PurchaseOrder } from '../../procurement/entities/purchase-order.entity';
import { Invoice } from '../../payment/entities';

export enum SpendCategoryLevel {
  LEVEL_1 = 'level_1',
  LEVEL_2 = 'level_2',
  LEVEL_3 = 'level_3',
  LEVEL_4 = 'level_4',
  LEVEL_5 = 'level_5',
}

export enum SpendPeriodType {
  DAILY = 'daily',
  WEEKLY = 'weekly',
  MONTHLY = 'monthly',
  QUARTERLY = 'quarterly',
  YEARLY = 'yearly',
}

@Entity('sa_spend_categories')
@Index(['organization_id', 'parent_category_id'])
@Index(['organization_id', 'code'])
@Index(['organization_id', 'level'])
export class SpendCategory {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', length: 50 })
  @Index()
  code: string;

  @Column({ type: 'varchar', length: 255 })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ type: 'uuid', nullable: true })
  @Index()
  parent_category_id: string;

  @ManyToOne(() => SpendCategory, { nullable: true })
  @JoinColumn({ name: 'parent_category_id' })
  parent_category: SpendCategory;

  @OneToMany(() => SpendCategory, (c) => c.parent_category)
  child_categories: SpendCategory[];

  @Column({ type: 'enum', enum: SpendCategoryLevel })
  level: SpendCategoryLevel;

  @Column({ type: 'int', default: 0 })
  sort_order: number;

  @Column({ type: 'boolean', default: true })
  is_active: boolean;

  @Column({ type: 'jsonb', nullable: true })
  keywords: string[];

  @Column({ type: 'jsonb', nullable: true })
  product_codes: string[];

  @Column({ type: 'jsonb', nullable: true })
  unspc_codes: string[];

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

@Entity('sa_spend_transactions')
@Index(['organization_id', 'transaction_date'])
@Index(['organization_id', 'supplier_id', 'transaction_date'])
@Index(['organization_id', 'category_id', 'transaction_date'])
@Index(['organization_id', 'cost_center_id', 'transaction_date'])
@Index(['purchase_order_id'])
@Index(['invoice_id'])
export class SpendTransaction {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', length: 100 })
  @Index()
  transaction_number: string;

  @Column({ type: 'date' })
  @Index()
  transaction_date: Date;

  @Column({ type: 'enum', enum: ['PO', 'INVOICE', 'EXPENSE', 'CREDIT_CARD', 'P_CARD', 'WIRE', 'CHECK', 'OTHER'] })
  transaction_type: string;

  @Column({ type: 'uuid', nullable: true })
  @Index()
  supplier_id: string;

  @ManyToOne(() => SupplierProfile, { nullable: true })
  @JoinColumn({ name: 'supplier_id' })
  supplier: SupplierProfile;

  @Column({ type: 'varchar', length: 255, nullable: true })
  supplier_name: string;

  @Column({ type: 'uuid', nullable: true })
  @Index()
  category_id: string;

  @ManyToOne(() => SpendCategory, { nullable: true })
  @JoinColumn({ name: 'category_id' })
  category: SpendCategory;

  @Column({ type: 'uuid', nullable: true })
  @Index()
  product_id: string;

  @ManyToOne(() => Product, { nullable: true })
  @JoinColumn({ name: 'product_id' })
  product: Product;

  @Column({ type: 'uuid', nullable: true })
  @Index()
  cost_center_id: string;

  @Column({ type: 'varchar', length: 100, nullable: true })
  cost_center_name: string;

  @Column({ type: 'uuid', nullable: true })
  @Index()
  gl_account_id: string;

  @Column({ type: 'varchar', length: 100, nullable: true })
  gl_account_name: string;

  @Column({ type: 'uuid', nullable: true })
  @Index()
  purchase_order_id: string;

  @ManyToOne(() => PurchaseOrder, { nullable: true })
  @JoinColumn({ name: 'purchase_order_id' })
  purchase_order: PurchaseOrder;

  @Column({ type: 'uuid', nullable: true })
  @Index()
  invoice_id: string;

  @ManyToOne(() => Invoice, { nullable: true })
  @JoinColumn({ name: 'invoice_id' })
  invoice: Invoice;

  @Column({ type: 'decimal', precision: 18, scale: 4, default: 0 })
  quantity: number;

  @Column({ type: 'varchar', length: 20, default: 'EA' })
  unit_of_measure: string;

  @Column({ type: 'decimal', precision: 18, scale: 4, default: 0 })
  unit_price: number;

  @Column({ type: 'decimal', precision: 18, scale: 4, default: 0 })
  line_amount: number;

  @Column({ type: 'decimal', precision: 18, scale: 4, default: 0 })
  tax_amount: number;

  @Column({ type: 'decimal', precision: 18, scale: 4, default: 0 })
  discount_amount: number;

  @Column({ type: 'decimal', precision: 18, scale: 4, default: 0 })
  total_amount: number;

  @Column({ type: 'varchar', length: 3, default: 'USD' })
  currency: string;

  @Column({ type: 'decimal', precision: 18, scale: 6, default: 1 })
  exchange_rate: number;

  @Column({ type: 'decimal', precision: 18, scale: 4, default: 0 })
  base_currency_amount: number;

  @Column({ type: 'uuid', nullable: true })
  @Index()
  buyer_id: string;

  @ManyToOne(() => User, { nullable: true })
  @JoinColumn({ name: 'buyer_id' })
  buyer: User;

  @Column({ type: 'varchar', length: 255, nullable: true })
  description: string;

  @Column({ type: 'jsonb', nullable: true })
  attributes: Record<string, any>;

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

@Entity('sa_spend_cube')
@Index(['organization_id', 'period_type', 'period_start', 'period_end'])
@Index(['organization_id', 'category_id', 'period_start'])
@Index(['organization_id', 'supplier_id', 'period_start'])
export class SpendCube {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'enum', enum: SpendPeriodType })
  period_type: SpendPeriodType;

  @Column({ type: 'date' })
  @Index()
  period_start: Date;

  @Column({ type: 'date' })
  @Index()
  period_end: Date;

  @Column({ type: 'uuid', nullable: true })
  @Index()
  category_id: string;

  @ManyToOne(() => SpendCategory, { nullable: true })
  @JoinColumn({ name: 'category_id' })
  category: SpendCategory;

  @Column({ type: 'uuid', nullable: true })
  @Index()
  supplier_id: string;

  @ManyToOne(() => SupplierProfile, { nullable: true })
  @JoinColumn({ name: 'supplier_id' })
  supplier: SupplierProfile;

  @Column({ type: 'uuid', nullable: true })
  @Index()
  cost_center_id: string;

  @Column({ type: 'uuid', nullable: true })
  @Index()
  business_unit_id: string;

  @Column({ type: 'uuid', nullable: true })
  @Index()
  region_id: string;

  @Column({ type: 'decimal', precision: 18, scale: 4, default: 0 })
  total_spend: number;

  @Column({ type: 'decimal', precision: 18, scale: 4, default: 0 })
  transaction_count: number;

  @Column({ type: 'decimal', precision: 18, scale: 4, default: 0 })
  unique_suppliers: number;

  @Column({ type: 'decimal', precision: 18, scale: 4, default: 0 })
  unique_categories: number;

  @Column({ type: 'decimal', precision: 18, scale: 4, default: 0 })
  avg_transaction_value: number;

  @Column({ type: 'decimal', precision: 18, scale: 4, default: 0 })
  max_transaction_value: number;

  @Column({ type: 'decimal', precision: 18, scale: 4, default: 0 })
  min_transaction_value: number;

  @Column({ type: 'decimal', precision: 18, scale: 4, default: 0 })
  contracted_spend: number;

  @Column({ type: 'decimal', precision: 18, scale: 4, default: 0 })
  non_contracted_spend: number;

  @Column({ type: 'decimal', precision: 18, scale: 4, default: 0 })
  maverick_spend: number;

  @Column({ type: 'decimal', precision: 18, scale: 4, default: 0 })
  tail_spend: number;

  @Column({ type: 'decimal', precision: 5, scale: 2, default: 0 })
  contracted_percentage: number;

  @Column({ type: 'decimal', precision: 5, scale: 2, default: 0 })
  maverick_percentage: number;

  @Column({ type: 'decimal', precision: 5, scale: 2, default: 0 })
  tail_percentage: number;

  @Column({ type: 'decimal', precision: 18, scale: 4, default: 0 })
  savings_identified: number;

  @Column({ type: 'decimal', precision: 18, scale: 4, default: 0 })
  savings_realized: number;

  @Column({ type: 'jsonb', nullable: true })
  top_suppliers: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  top_categories: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  spend_by_region: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  spend_by_business_unit: Record<string, any>;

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

export enum SavingsType {
  PRICE_REDUCTION = 'price_reduction',
  VOLUME_DISCOUNT = 'volume_discount',
  SPECIFICATION_CHANGE = 'specification_change',
  SUPPLIER_CONSOLIDATION = 'supplier_consolidation',
  PROCESS_IMPROVEMENT = 'process_improvement',
  DEMAND_REDUCTION = 'demand_reduction',
  CONTRACT_RENEGOTIATION = 'contract_renegotiation',
  EARLY_PAYMENT_DISCOUNT = 'early_payment_discount',
  ALTERNATIVE_SOURCING = 'alternative_sourcing',
  INVENTORY_OPTIMIZATION = 'inventory_optimization',
}

export enum SavingsStatus {
  IDENTIFIED = 'identified',
  VALIDATED = 'validated',
  APPROVED = 'approved',
  IMPLEMENTING = 'implementing',
  REALIZED = 'realized',
  REJECTED = 'rejected',
  EXPIRED = 'expired',
}

@Entity('sa_savings_opportunities')
@Index(['organization_id', 'status'])
@Index(['organization_id', 'category_id'])
@Index(['organization_id', 'supplier_id'])
@Index(['organization_id', 'identified_date'])
@Index(['opportunity_number', 'organization_id'], { unique: true })
export class SavingsOpportunity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', length: 50 })
  @Index()
  opportunity_number: string;

  @Column({ type: 'varchar', length: 255 })
  title: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ type: 'enum', enum: SavingsType })
  savings_type: SavingsType;

  @Column({ type: 'enum', enum: SavingsStatus, default: SavingsStatus.IDENTIFIED })
  status: SavingsStatus;

  @Column({ type: 'uuid', nullable: true })
  @Index()
  category_id: string;

  @ManyToOne(() => SpendCategory, { nullable: true })
  @JoinColumn({ name: 'category_id' })
  category: SpendCategory;

  @Column({ type: 'uuid', nullable: true })
  @Index()
  supplier_id: string;

  @ManyToOne(() => SupplierProfile, { nullable: true })
  @JoinColumn({ name: 'supplier_id' })
  supplier: SupplierProfile;

  @Column({ type: 'uuid', nullable: true })
  @Index()
  current_supplier_id: string;

  @ManyToOne(() => SupplierProfile, { nullable: true })
  @JoinColumn({ name: 'current_supplier_id' })
  current_supplier: SupplierProfile;

  @Column({ type: 'uuid', nullable: true })
  @Index()
  proposed_supplier_id: string;

  @ManyToOne(() => SupplierProfile, { nullable: true })
  @JoinColumn({ name: 'proposed_supplier_id' })
  proposed_supplier: SupplierProfile;

  @Column({ type: 'decimal', precision: 18, scale: 4, default: 0 })
  current_spend: number;

  @Column({ type: 'decimal', precision: 18, scale: 4, default: 0 })
  projected_spend: number;

  @Column({ type: 'decimal', precision: 18, scale: 4, default: 0 })
  annual_savings: number;

  @Column({ type: 'decimal', precision: 18, scale: 4, default: 0 })
  one_time_savings: number;

  @Column({ type: 'decimal', precision: 18, scale: 4, default: 0 })
  implementation_cost: number;

  @Column({ type: 'decimal', precision: 18, scale: 4, default: 0 })
  net_annual_savings: number;

  @Column({ type: 'decimal', precision: 5, scale: 2, default: 0 })
  savings_percentage: number;

  @Column({ type: 'date' })
  identified_date: Date;

  @Column({ type: 'date', nullable: true })
  validated_date: Date;

  @Column({ type: 'date', nullable: true })
  approved_date: Date;

  @Column({ type: 'date', nullable: true })
  implementation_start_date: Date;

  @Column({ type: 'date', nullable: true })
  implementation_end_date: Date;

  @Column({ type: 'date', nullable: true })
  realized_date: Date;

  @Column({ type: 'decimal', precision: 18, scale: 4, default: 0 })
  realized_annual_savings: number;

  @Column({ type: 'decimal', precision: 18, scale: 4, default: 0 })
  realized_total_savings: number;

  @Column({ type: 'uuid', nullable: true })
  @Index()
  identified_by_id: string;

  @ManyToOne(() => User, { nullable: true })
  @JoinColumn({ name: 'identified_by_id' })
  identified_by: User;

  @Column({ type: 'uuid', nullable: true })
  @Index()
  owner_id: string;

  @ManyToOne(() => User, { nullable: true })
  @JoinColumn({ name: 'owner_id' })
  owner: User;

  @Column({ type: 'uuid', nullable: true })
  @Index()
  validator_id: string;

  @ManyToOne(() => User, { nullable: true })
  @JoinColumn({ name: 'validator_id' })
  validator: User;

  @Column({ type: 'uuid', nullable: true })
  @Index()
  approver_id: string;

  @ManyToOne(() => User, { nullable: true })
  @JoinColumn({ name: 'approver_id' })
  approver: User;

  @Column({ type: 'jsonb', nullable: true })
  assumptions: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  risks: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  implementation_plan: Record<string, any>;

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

  get roi(): number {
    if (this.implementation_cost === 0) return 0;
    return Math.round((this.net_annual_savings / this.implementation_cost) * 100 * 100) / 100;
  }

  get payback_period_months(): number {
    if (this.net_annual_savings === 0) return 0;
    return Math.round((this.implementation_cost / this.net_annual_savings) * 12 * 100) / 100;
  }
}

export enum CategoryStrategy {
  LEVERAGE = 'leverage',
  STRATEGIC = 'strategic',
  BOTTLENECK = 'bottleneck',
  ROUTINE = 'routine',
}

export enum CategoryMaturity {
  AD_HOC = 'ad_hoc',
  DEFINED = 'defined',
  MANAGED = 'managed',
  OPTIMIZED = 'optimized',
}

@Entity('sa_category_management')
@Index(['organization_id', 'category_id'])
@Index(['organization_id', 'strategy'])
@Index(['organization_id', 'maturity'])
export class CategoryManagement {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  @Index()
  category_id: string;

  @ManyToOne(() => SpendCategory)
  @JoinColumn({ name: 'category_id' })
  category: SpendCategory;

  @Column({ type: 'enum', enum: CategoryStrategy })
  strategy: CategoryStrategy;

  @Column({ type: 'enum', enum: CategoryMaturity, default: CategoryMaturity.AD_HOC })
  maturity: CategoryMaturity;

  @Column({ type: 'decimal', precision: 18, scale: 4, default: 0 })
  annual_spend: number;

  @Column({ type: 'int', default: 0 })
  supplier_count: number;

  @Column({ type: 'decimal', precision: 5, scale: 2, default: 0 })
  top_supplier_concentration: number;

  @Column({ type: 'decimal', precision: 5, scale: 2, default: 0 })
  contracted_spend_percentage: number;

  @Column({ type: 'decimal', precision: 5, scale: 2, default: 0 })
  savings_potential_percentage: number;

  @Column({ type: 'decimal', precision: 18, scale: 4, default: 0 })
  savings_potential_amount: number;

  @Column({ type: 'uuid', nullable: true })
  @Index()
  category_manager_id: string;

  @ManyToOne(() => User, { nullable: true })
  @JoinColumn({ name: 'category_manager_id' })
  category_manager: User;

  @Column({ type: 'jsonb', nullable: true })
  market_analysis: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  supplier_landscape: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  risk_assessment: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  action_plan: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  kpis: Record<string, any>;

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

export enum TailSpendStatus {
  IDENTIFIED = 'identified',
  ANALYZED = 'analyzed',
  CONSOLIDATED = 'consolidated',
  CATALOGED = 'cataloged',
  AUTOMATED = 'automated',
  IGNORED = 'ignored',
}

@Entity('sa_tail_spend')
@Index(['organization_id', 'status'])
@Index(['organization_id', 'last_transaction_date'])
export class TailSpend {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  @Index()
  transaction_id: string;

  @ManyToOne(() => SpendTransaction)
  @JoinColumn({ name: 'transaction_id' })
  transaction: SpendTransaction;

  @Column({ type: 'enum', enum: TailSpendStatus, default: TailSpendStatus.IDENTIFIED })
  status: TailSpendStatus;

  @Column({ type: 'decimal', precision: 18, scale: 4, default: 0 })
  amount: number;

  @Column({ type: 'int', default: 1 })
  frequency: number;

  @Column({ type: 'date', nullable: true })
  last_transaction_date: Date;

  @Column({ type: 'jsonb', nullable: true })
  consolidation_opportunity: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  catalog_match: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  automation_potential: Record<string, any>;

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
