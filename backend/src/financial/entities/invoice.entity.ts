import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  ManyToOne,
  JoinColumn,
  OneToMany,
  Index,
  OneToOne,
} from 'typeorm';
import { Organization } from '../../iam/entities/organization.entity';
import { User } from '../../iam/entities/user.entity';
import { FinancialTransaction } from './financial-transaction.entity';
import { Payment } from './payment.entity';
import { CreditNote } from './credit-note.entity';
import { InvoiceLine } from './invoice-line.entity';

export enum InvoiceType {
  SALES = 'sales',
  PURCHASE = 'purchase',
  CREDIT_NOTE = 'credit_note',
  DEBIT_NOTE = 'debit_note',
  PROFORMA = 'proforma',
  RECURRING = 'recurring',
}

export enum InvoiceStatus {
  DRAFT = 'draft',
  PENDING_APPROVAL = 'pending_approval',
  APPROVED = 'approved',
  SENT = 'sent',
  VIEWED = 'viewed',
  PARTIAL = 'partial',
  PAID = 'paid',
  OVERDUE = 'overdue',
  CANCELLED = 'cancelled',
  VOIDED = 'voided',
  DISPUTED = 'disputed',
}

export enum InvoiceBillingType {
  FIXED = 'fixed',
  TIME_MATERIALS = 'time_materials',
  MILESTONE = 'milestone',
  SUBSCRIPTION = 'subscription',
  USAGE_BASED = 'usage_based',
}

@Entity('invoices')
@Index(['organization_id', 'invoice_number'], { unique: true })
@Index(['organization_id', 'status'])
@Index(['organization_id', 'type'])
@Index(['organization_id', 'issue_date'])
@Index(['organization_id', 'due_date'])
@Index(['organization_id', 'customer_id'])
@Index(['organization_id', 'vendor_id'])
@Index(['customer_id', 'status'])
@Index(['vendor_id', 'status'])
export class Invoice {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', length: 50 })
  @Index()
  invoice_number: string;

  @Column({ type: 'varchar', length: 100, nullable: true })
  @Index()
  reference_number: string;

  @Column({
    type: 'enum',
    enum: InvoiceType,
  })
  type: InvoiceType;

  @Column({
    type: 'enum',
    enum: InvoiceStatus,
    default: InvoiceStatus.DRAFT,
  })
  status: InvoiceStatus;

  @Column({
    type: 'enum',
    enum: InvoiceBillingType,
    default: InvoiceBillingType.FIXED,
  })
  billing_type: InvoiceBillingType;

  @Column({ type: 'date' })
  @Index()
  issue_date: Date;

  @Column({ type: 'date' })
  @Index()
  due_date: Date;

  @Column({ type: 'date', nullable: true })
  delivery_date: Date;

  @Column({ type: 'date', nullable: true })
  paid_date: Date;

  @Column({ type: 'varchar', length: 3, default: 'USD' })
  currency: string;

  @Column({ type: 'decimal', precision: 10, scale: 6, default: 1 })
  exchange_rate: number;

  @Column({ type: 'decimal', precision: 18, scale: 4, default: 0 })
  subtotal: number;

  @Column({ type: 'decimal', precision: 18, scale: 4, default: 0 })
  tax_amount: number;

  @Column({ type: 'decimal', precision: 18, scale: 4, default: 0 })
  discount_amount: number;

  @Column({ type: 'decimal', precision: 6, scale: 4, default: 0 })
  discount_percent: number;

  @Column({ type: 'decimal', precision: 18, scale: 4, default: 0 })
  shipping_amount: number;

  @Column({ type: 'decimal', precision: 18, scale: 4, default: 0 })
  total_amount: number;

  @Column({ type: 'decimal', precision: 18, scale: 4, default: 0 })
  base_subtotal: number;

  @Column({ type: 'decimal', precision: 18, scale: 4, default: 0 })
  base_tax_amount: number;

  @Column({ type: 'decimal', precision: 18, scale: 4, default: 0 })
  base_discount_amount: number;

  @Column({ type: 'decimal', precision: 18, scale: 4, default: 0 })
  base_shipping_amount: number;

  @Column({ type: 'decimal', precision: 18, scale: 4, default: 0 })
  base_total_amount: number;

  @Column({ type: 'decimal', precision: 18, scale: 4, default: 0 })
  amount_paid: number;

  @Column({ type: 'decimal', precision: 18, scale: 4, default: 0 })
  base_amount_paid: number;

  @Column({ type: 'decimal', precision: 18, scale: 4, default: 0 })
  amount_due: number;

  @Column({ type: 'decimal', precision: 18, scale: 4, default: 0 })
  base_amount_due: number;

  @Column({ type: 'text', nullable: true })
  notes: string;

  @Column({ type: 'text', nullable: true })
  terms_and_conditions: string;

  @Column({ type: 'text', nullable: true })
  internal_notes: string;

  @Column({ type: 'uuid', nullable: true })
  @Index()
  customer_id: string;

  @Column({ type: 'varchar', length: 255, nullable: true })
  customer_name: string;

  @Column({ type: 'varchar', length: 500, nullable: true })
  customer_address: string;

  @Column({ type: 'varchar', length: 100, nullable: true })
  customer_email: string;

  @Column({ type: 'varchar', length: 50, nullable: true })
  customer_tax_id: string;

  @Column({ type: 'uuid', nullable: true })
  @Index()
  vendor_id: string;

  @Column({ type: 'varchar', length: 255, nullable: true })
  vendor_name: string;

  @Column({ type: 'varchar', length: 500, nullable: true })
  vendor_address: string;

  @Column({ type: 'varchar', length: 100, nullable: true })
  vendor_email: string;

  @Column({ type: 'varchar', length: 50, nullable: true })
  vendor_tax_id: string;

  @Column({ type: 'uuid', nullable: true })
  @Index()
  purchase_order_id: string;

  @Column({ type: 'varchar', length: 50, nullable: true })
  purchase_order_number: string;

  @Column({ type: 'uuid', nullable: true })
  @Index()
  sales_order_id: string;

  @Column({ type: 'varchar', length: 50, nullable: true })
  sales_order_number: string;

  @Column({ type: 'uuid', nullable: true })
  @Index()
  project_id: string;

  @Column({ type: 'uuid', nullable: true })
  @Index()
  contract_id: string;

  @Column({ type: 'uuid', nullable: true })
  @Index()
  recurring_template_id: string;

  @Column({ type: 'uuid', nullable: true })
  approved_by_id: string;

  @ManyToOne(() => User, { nullable: true })
  @JoinColumn({ name: 'approved_by_id' })
  approved_by: User;

  @Column({ type: 'timestamp', nullable: true })
  approved_at: Date;

  @Column({ type: 'uuid', nullable: true })
  sent_by_id: string;

  @ManyToOne(() => User, { nullable: true })
  @JoinColumn({ name: 'sent_by_id' })
  sent_by: User;

  @Column({ type: 'timestamp', nullable: true })
  sent_at: Date;

  @Column({ type: 'uuid', nullable: true })
  cancelled_by_id: string;

  @ManyToOne(() => User, { nullable: true })
  @JoinColumn({ name: 'cancelled_by_id' })
  cancelled_by: User;

  @Column({ type: 'timestamp', nullable: true })
  cancelled_at: Date;

  @Column({ type: 'text', nullable: true })
  cancellation_reason: string;

  @Column({ type: 'jsonb', nullable: true })
  metadata: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  custom_fields: Record<string, any>;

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
  created_by: User;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;

  @OneToMany(() => FinancialTransaction, (txn) => txn.invoice)
  transactions: FinancialTransaction[];

  @OneToMany(() => Payment, (payment) => payment.invoice)
  payments: Payment[];

  @OneToMany(() => CreditNote, (cn) => cn.invoice)
  credit_notes: CreditNote[];

  @OneToMany(() => InvoiceLine, (line) => line.invoice)
  lines: InvoiceLine[];

  @OneToOne(() => Invoice, (invoice) => invoice.recurring_invoice, { nullable: true })
  @JoinColumn({ name: 'recurring_template_id' })
  recurring_template: Invoice;

  @OneToOne(() => Invoice, (invoice) => invoice.recurring_template, { nullable: true })
  recurring_invoice: Invoice;

  // Computed properties
  get is_sales_invoice(): boolean {
    return this.type === InvoiceType.SALES || this.type === InvoiceType.PROFORMA || this.type === InvoiceType.RECURRING;
  }

  get is_purchase_invoice(): boolean {
    return this.type === InvoiceType.PURCHASE;
  }

  get is_fully_paid(): boolean {
    return this.amount_due <= 0 && this.status === InvoiceStatus.PAID;
  }

  get is_overdue(): boolean {
    return this.status !== InvoiceStatus.PAID && this.status !== InvoiceStatus.CANCELLED && this.status !== InvoiceStatus.VOIDED && new Date(this.due_date) < new Date();
  }

  get days_overdue(): number {
    if (!this.is_overdue) return 0;
    const diffTime = new Date().getTime() - new Date(this.due_date).getTime();
    return Math.ceil(diffTime / (1000 * 60 * 60 * 24));
  }
}
