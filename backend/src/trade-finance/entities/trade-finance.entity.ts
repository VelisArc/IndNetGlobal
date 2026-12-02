import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
  ManyToOne,
  JoinColumn,
  OneToMany,
} from 'typeorm';
import { Organization } from '../../iam/entities/organization.entity';
import { User } from '../../iam/entities/user.entity';
import { PurchaseOrder } from '../../procurement/entities/purchase-order.entity';
import { TaxInvoice as Invoice } from '../../compliance/entities/tax-invoice.entity';
import { SupplierProfile } from '../../public-profile/entities/supplier-profile.entity';

export enum TradeFinanceProductType {
  INVOICE_FACTORING = 'invoice_factoring',
  REVERSE_FACTORING = 'reverse_factoring',
  SUPPLY_CHAIN_FINANCE = 'supply_chain_finance',
  PURCHASE_ORDER_FINANCE = 'purchase_order_finance',
  INVENTORY_FINANCE = 'inventory_finance',
  TRADE_CREDIT_INSURANCE = 'trade_credit_insurance',
  LETTER_OF_CREDIT = 'letter_of_credit',
  BANK_GUARANTEE = 'bank_guarantee',
  DYNAMIC_DISCOUNTING = 'dynamic_discounting',
  EARLY_PAYMENT_PROGRAM = 'early_payment_program',
}

export enum TradeFinanceStatus {
  DRAFT = 'draft',
  SUBMITTED = 'submitted',
  UNDER_REVIEW = 'under_review',
  APPROVED = 'approved',
  REJECTED = 'rejected',
  ACTIVE = 'active',
  FUNDED = 'funded',
  REPAID = 'repaid',
  DEFAULTED = 'defaulted',
  CANCELLED = 'cancelled',
  EXPIRED = 'expired',
}

export enum FinancingPartyRole {
  BUYER = 'buyer',
  SUPPLIER = 'supplier',
  FINANCIER = 'financier',
  INSURER = 'insurer',
  PLATFORM = 'platform',
}

@Entity('trade_finance_arrangements')
@Index(['organization_id', 'status'])
@Index(['organization_id', 'product_type'])
@Index(['purchase_order_id'])
@Index(['invoice_id'])
@Index(['supplier_id'])
@Index(['financier_id'])
@Index(['organization_id', 'created_at'])
export class TradeFinanceArrangement {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organization_id: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ type: 'simple-enum', enum: TradeFinanceProductType })
  product_type: TradeFinanceProductType;

  @Column({ length: 200 })
  reference_number: string;

  @Column({ type: 'simple-enum', enum: TradeFinanceStatus, default: TradeFinanceStatus.DRAFT })
  status: TradeFinanceStatus;

  @Column({ type: 'uuid', nullable: true })
  purchase_order_id: string;

  @ManyToOne(() => PurchaseOrder, { nullable: true })
  @JoinColumn({ name: 'purchase_order_id' })
  purchase_order: PurchaseOrder;

  @Column({ type: 'uuid', nullable: true })
  invoice_id: string;

  @ManyToOne(() => Invoice, { nullable: true })
  @JoinColumn({ name: 'invoice_id' })
  invoice: Invoice;

  @Column({ type: 'uuid', nullable: true })
  supplier_id: string;

  @ManyToOne(() => SupplierProfile, { nullable: true })
  @JoinColumn({ name: 'supplier_id' })
  supplier: SupplierProfile;

  @Column({ type: 'uuid', nullable: true })
  financier_id: string;

  @ManyToOne(() => Organization, { nullable: true })
  @JoinColumn({ name: 'financier_id' })
  financier: Organization;

  @Column({ type: 'decimal', precision: 15, scale: 2 })
  principal_amount: number;

  @Column({ type: 'decimal', precision: 15, scale: 2, default: 0 })
  funded_amount: number;

  @Column({ type: 'decimal', precision: 15, scale: 2, default: 0 })
  outstanding_amount: number;

  @Column({ type: 'decimal', precision: 15, scale: 2, default: 0 })
  repaid_amount: number;

  @Column({ type: 'decimal', precision: 5, scale: 4 })
  interest_rate: number;

  @Column({ type: 'decimal', precision: 5, scale: 4, nullable: true })
  discount_rate: number;

  @Column({ type: 'decimal', precision: 5, scale: 4, nullable: true })
  fee_percentage: number;

  @Column({ type: 'decimal', precision: 15, scale: 2, default: 0 })
  total_fees: number;

  @Column({ type: 'decimal', precision: 15, scale: 2, default: 0 })
  total_interest: number;

  @Column({ type: 'int' })
  tenor_days: number;

  @Column({ type: Date, nullable: true })
  start_date: Date;

  @Column({ type: Date, nullable: true })
  maturity_date: Date;

  @Column({ type: Date, nullable: true })
  funded_date: Date;

  @Column({ type: Date, nullable: true })
  repaid_date: Date;

  @Column({ type: 'simple-json', nullable: true })
  repayment_schedule: Array<{
    due_date: string;
    principal: number;
    interest: number;
    fees: number;
    total: number;
    status: 'pending' | 'paid' | 'overdue' | 'partial';
    paid_date?: string;
    paid_amount?: number;
  }>;

  @Column({ type: 'simple-json', nullable: true })
  collateral_details: Record<string, any>;

  @Column({ type: 'simple-json', nullable: true })
  covenants: Record<string, any>;

  @Column({ type: 'simple-json', nullable: true })
  credit_assessment: Record<string, any>;

  @Column({ type: 'simple-json', nullable: true })
  risk_rating: Record<string, any>;

  @Column({ type: 'simple-json', nullable: true })
  insurance_details: Record<string, any>;

  @Column({ type: 'text', nullable: true })
  terms_and_conditions: string;

  @Column({ type: 'text', nullable: true })
  rejection_reason: string;

  @Column({ type: 'uuid', nullable: true })
  approved_by: string;

  @ManyToOne(() => User, { nullable: true })
  @JoinColumn({ name: 'approved_by' })
  approver: User;

  @Column({ type: Date, nullable: true })
  approved_at: Date;

  @Column({ type: 'uuid', nullable: true })
  created_by: string;

  @ManyToOne(() => User, { nullable: true })
  @JoinColumn({ name: 'created_by' })
  creator: User;

  @Column({ type: 'boolean', default: false })
  is_recurring: boolean;

  @Column({ type: 'simple-json', nullable: true })
  recurring_config: Record<string, any>;

  @Column({ type: 'simple-json', nullable: true })
  metadata: Record<string, any>;

  @CreateDateColumn({ type: Date })
  created_at: Date;

  @UpdateDateColumn({ type: Date })
  updated_at: Date;

  @OneToMany(() => TradeFinanceTransaction, (t) => t.arrangement)
  transactions: TradeFinanceTransaction[];

  @OneToMany(() => TradeFinanceDocument, (d) => d.arrangement)
  documents: TradeFinanceDocument[];
}

@Entity('trade_finance_transactions')
@Index(['arrangement_id', 'created_at'])
@Index(['organization_id', 'type'])
@Index(['organization_id', 'status'])
export class TradeFinanceTransaction {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  arrangement_id: string;

  @ManyToOne(() => TradeFinanceArrangement)
  @JoinColumn({ name: 'arrangement_id' })
  arrangement: TradeFinanceArrangement;

  @Column({ type: 'uuid' })
  organization_id: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({
    type: 'simple-enum',
    enum: [
      'funding',
      'repayment',
      'interest_payment',
      'fee_payment',
      'drawdown',
      'prepayment',
      'restructuring',
      'write_off',
      'insurance_claim',
      'adjustment',
    ],
  })
  type: string;

  @Column({ type: 'decimal', precision: 15, scale: 2 })
  amount: number;

  @Column({ type: 'varchar', length: 3, default: 'INR' })
  currency: string;

  @Column({ type: 'decimal', precision: 10, scale: 6, default: 1 })
  exchange_rate: number;

  @Column({ type: 'decimal', precision: 15, scale: 2 })
  amount_base_currency: number;

  @Column({ type: 'simple-enum', enum: ['pending', 'processing', 'completed', 'failed', 'reversed'], default: 'pending' })
  status: string;

  @Column({ type: 'varchar', length: 100, nullable: true })
  reference_number: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ type: 'simple-json', nullable: true })
  payment_details: Record<string, any>;

  @Column({ type: Date, nullable: true })
  processed_at: Date;

  @Column({ type: 'uuid', nullable: true })
  processed_by: string;

  @ManyToOne(() => User, { nullable: true })
  @JoinColumn({ name: 'processed_by' })
  processor: User;

  @Column({ type: 'text', nullable: true })
  failure_reason: string;

  @Column({ type: 'simple-json', nullable: true })
  metadata: Record<string, any>;

  @CreateDateColumn({ type: Date })
  created_at: Date;
}

@Entity('trade_finance_documents')
@Index(['arrangement_id'])
@Index(['organization_id', 'document_type'])
export class TradeFinanceDocument {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  arrangement_id: string;

  @ManyToOne(() => TradeFinanceArrangement)
  @JoinColumn({ name: 'arrangement_id' })
  arrangement: TradeFinanceArrangement;

  @Column({ type: 'uuid' })
  organization_id: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({
    type: 'simple-enum',
    enum: [
      'application_form',
      'financial_statements',
      'purchase_order',
      'invoice',
      'delivery_proof',
      'insurance_policy',
      'credit_report',
      'legal_opinion',
      'board_resolution',
      'kyc_documents',
      'collateral_documents',
      'contract',
      'amendment',
      'other',
    ],
  })
  document_type: string;

  @Column({ length: 500 })
  file_name: string;

  @Column({ type: 'text' })
  file_path: string;

  @Column({ type: 'bigint' })
  file_size: number;

  @Column({ length: 100, nullable: true })
  mime_type: string;

  @Column({ type: 'varchar', length: 64, nullable: true })
  checksum: string;

  @Column({ type: 'simple-enum', enum: ['pending', 'verified', 'rejected', 'expired'], default: 'pending' })
  verification_status: string;

  @Column({ type: Date, nullable: true })
  verified_at: Date;

  @Column({ type: 'uuid', nullable: true })
  verified_by: string;

  @ManyToOne(() => User, { nullable: true })
  @JoinColumn({ name: 'verified_by' })
  verifier: User;

  @Column({ type: 'text', nullable: true })
  verification_notes: string;

  @Column({ type: Date, nullable: true })
  expires_at: Date;

  @Column({ type: 'simple-json', nullable: true })
  metadata: Record<string, any>;

  @CreateDateColumn({ type: Date })
  created_at: Date;
}

@Entity('trade_finance_financiers')
@Index(['organization_id', 'is_active'])
@Index(['organization_id', 'product_types'])
export class TradeFinanceFinancier {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organization_id: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ length: 200 })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ type: 'simple-json' })
  product_types: TradeFinanceProductType[];

  @Column({ type: 'decimal', precision: 5, scale: 4, nullable: true })
  min_interest_rate: number;

  @Column({ type: 'decimal', precision: 5, scale: 4, nullable: true })
  max_interest_rate: number;

  @Column({ type: 'decimal', precision: 15, scale: 2, nullable: true })
  min_facility_size: number;

  @Column({ type: 'decimal', precision: 15, scale: 2, nullable: true })
  max_facility_size: number;

  @Column({ type: 'int', nullable: true })
  min_tenor_days: number;

  @Column({ type: 'int', nullable: true })
  max_tenor_days: number;

  @Column({ type: 'simple-json', nullable: true })
  supported_currencies: string[];

  @Column({ type: 'simple-json', nullable: true })
  supported_countries: string[];

  @Column({ type: 'simple-json', nullable: true })
  eligibility_criteria: Record<string, any>;

  @Column({ type: 'simple-json', nullable: true })
  required_documents: string[];

  @Column({ type: 'text', nullable: true })
  api_endpoint: string;

  @Column({ type: 'text', nullable: true })
  api_credentials_ref: string;

  @Column({ type: 'boolean', default: true })
  is_active: boolean;

  @Column({ type: 'boolean', default: false })
  is_preferred: boolean;

  @Column({ type: 'int', default: 0 })
  priority: number;

  @Column({ type: 'simple-json', nullable: true })
  metadata: Record<string, any>;

  @CreateDateColumn({ type: Date })
  created_at: Date;

  @UpdateDateColumn({ type: Date })
  updated_at: Date;
}

@Entity('trade_finance_credit_limits')
@Index(['organization_id', 'supplier_id'])
@Index(['organization_id', 'financier_id'])
@Index(['financier_id', 'supplier_id'])
export class TradeFinanceCreditLimit {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organization_id: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ type: 'uuid' })
  financier_id: string;

  @ManyToOne(() => TradeFinanceFinancier)
  @JoinColumn({ name: 'financier_id' })
  financier: TradeFinanceFinancier;

  @Column({ type: 'uuid', nullable: true })
  supplier_id: string;

  @ManyToOne(() => SupplierProfile, { nullable: true })
  @JoinColumn({ name: 'supplier_id' })
  supplier: SupplierProfile;

  @Column({ type: 'decimal', precision: 15, scale: 2 })
  limit_amount: number;

  @Column({ type: 'decimal', precision: 15, scale: 2, default: 0 })
  utilized_amount: number;

  @Column({ type: 'decimal', precision: 15, scale: 2, default: 0 })
  available_amount: number;

  @Column({ type: Date })
  effective_from: Date;

  @Column({ type: Date, nullable: true })
  effective_to: Date;

  @Column({ type: 'simple-json', nullable: true })
  conditions: Record<string, any>;

  @Column({ type: 'simple-enum', enum: ['active', 'suspended', 'expired', 'revoked'], default: 'active' })
  status: string;

  @Column({ type: 'uuid', nullable: true })
  approved_by: string;

  @ManyToOne(() => User, { nullable: true })
  @JoinColumn({ name: 'approved_by' })
  approver: User;

  @Column({ type: Date, nullable: true })
  approved_at: Date;

  @Column({ type: 'simple-json', nullable: true })
  metadata: Record<string, any>;

  @CreateDateColumn({ type: Date })
  created_at: Date;

  @UpdateDateColumn({ type: Date })
  updated_at: Date;
}
