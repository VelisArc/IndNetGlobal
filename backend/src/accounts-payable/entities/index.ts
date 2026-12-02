import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

export type InvoiceStatus =
  | 'draft'
  | 'pending_approval'
  | 'approved'
  | 'scheduled'
  | 'paid'
  | 'rejected'
  | 'on_hold';

export type MatchStatus = 'matched' | 'tolerance' | 'mismatch' | 'unmatched';

export type PaymentRunStatus = 'draft' | 'approved' | 'paid' | 'cancelled';

/**
 * Vendor invoice header. Money is stored as decimal; totals are server
 * derived from lines. A unique (organization, vendor, number) constraint backs
 * duplicate detection.
 */
@Entity('ap_invoices')
@Index(['organizationId'])
@Index(['organizationId', 'status'])
@Index(['organizationId', 'vendorRef'])
@Index(['organizationId', 'dueDate'])
@Index(['organizationId', 'vendorRef', 'invoiceNumber'], { unique: true })
export class ApInvoice {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ name: 'organization_id', length: 100 })
  organizationId!: string;

  @Column({ name: 'vendor_ref', length: 100 })
  vendorRef!: string;

  @Column({ name: 'vendor_name', length: 200, nullable: true })
  vendorName?: string | null;

  @Column({ name: 'invoice_number', length: 80 })
  invoiceNumber!: string;

  @Column({ name: 'invoice_date', type: Date })
  invoiceDate!: string;

  @Column({ name: 'due_date', type: Date, nullable: true })
  dueDate?: string | null;

  @Column({ length: 3, default: 'USD' })
  currency!: string;

  @Column({ name: 'payment_terms', length: 60, nullable: true })
  paymentTerms?: string | null;

  @Column({ name: 'subtotal', type: 'decimal', precision: 14, scale: 2, default: 0 })
  subtotal!: number;

  @Column({ name: 'tax_amount', type: 'decimal', precision: 14, scale: 2, default: 0 })
  taxAmount!: number;

  @Column({ name: 'total_amount', type: 'decimal', precision: 14, scale: 2, default: 0 })
  totalAmount!: number;

  @Column({ type: 'varchar', length: 24, default: 'draft' })
  status!: InvoiceStatus;

  @Column({ name: 'po_ref', length: 80, nullable: true })
  poRef?: string | null;

  @Column({ name: 'receipt_ref', length: 80, nullable: true })
  receiptRef?: string | null;

  @Column({ name: 'early_discount_pct', type: 'decimal', precision: 5, scale: 2, default: 0 })
  earlyDiscountPct!: number;

  @Column({ name: 'early_discount_days', type: 'int', default: 0 })
  earlyDiscountDays!: number;

  @Column({ name: 'early_discount_net_days', type: 'int', default: 0 })
  earlyDiscountNetDays!: number;

  @Column({ name: 'duplicate_of', type: 'uuid', nullable: true })
  duplicateOf?: string | null;

  @Column({ name: 'tax_rate', type: 'decimal', precision: 5, scale: 2, default: 0 })
  taxRate!: number;

  @Column({ type: 'text', nullable: true })
  notes?: string | null;

  @Column({ name: 'created_by', length: 100, nullable: true })
  createdBy?: string | null;

  @Column({ name: 'approved_by', length: 100, nullable: true })
  approvedBy?: string | null;

  @Column({ name: 'paid_at', type: Date, nullable: true })
  paidAt?: Date | null;

  @CreateDateColumn({ name: 'created_at' })
  createdAt!: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt!: Date;
}

/** Invoice line with optional PO/receipt data used for three-way matching. */
@Entity('ap_invoice_lines')
@Index(['organizationId'])
@Index(['organizationId', 'invoiceId'])
export class ApInvoiceLine {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ name: 'organization_id', length: 100 })
  organizationId!: string;

  @Column({ name: 'invoice_id', type: 'uuid' })
  invoiceId!: string;

  @Column({ name: 'line_number', type: 'int', default: 1 })
  lineNumber!: number;

  @Column({ length: 255 })
  description!: string;

  @Column({ type: 'decimal', precision: 14, scale: 3, default: 0 })
  quantity!: number;

  @Column({ name: 'unit_price', type: 'decimal', precision: 14, scale: 4, default: 0 })
  unitPrice!: number;

  @Column({ name: 'line_total', type: 'decimal', precision: 14, scale: 2, default: 0 })
  lineTotal!: number;

  @Column({ name: 'gl_account', length: 40, nullable: true })
  glAccount?: string | null;

  @Column({ name: 'ordered_quantity', type: 'decimal', precision: 14, scale: 3, nullable: true })
  orderedQuantity?: number | null;

  @Column({ name: 'ordered_unit_price', type: 'decimal', precision: 14, scale: 4, nullable: true })
  orderedUnitPrice?: number | null;

  @Column({ name: 'received_quantity', type: 'decimal', precision: 14, scale: 3, nullable: true })
  receivedQuantity?: number | null;

  @CreateDateColumn({ name: 'created_at' })
  createdAt!: Date;
}

/** Persisted outcome of a three-way match run for an invoice. */
@Entity('ap_match_results')
@Index(['organizationId'])
@Index(['organizationId', 'invoiceId'])
export class ApMatchResult {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ name: 'organization_id', length: 100 })
  organizationId!: string;

  @Column({ name: 'invoice_id', type: 'uuid' })
  invoiceId!: string;

  @Column({ type: 'varchar', length: 20 })
  status!: MatchStatus;

  @Column({ name: 'invoice_total', type: 'decimal', precision: 14, scale: 2, default: 0 })
  invoiceTotal!: number;

  @Column({ name: 'ordered_total', type: 'decimal', precision: 14, scale: 2, default: 0 })
  orderedTotal!: number;

  @Column({ name: 'received_total', type: 'decimal', precision: 14, scale: 2, default: 0 })
  receivedTotal!: number;

  @Column({ name: 'amount_variance', type: 'decimal', precision: 14, scale: 2, default: 0 })
  amountVariance!: number;

  @Column({ name: 'max_amount_variance', type: 'decimal', precision: 14, scale: 2, default: 0 })
  maxAmountVariance!: number;

  @Column({ name: 'unmatched_lines', type: 'int', default: 0 })
  unmatchedLines!: number;

  @Column({ name: 'quantity_tolerance_pct', type: 'decimal', precision: 5, scale: 2, default: 0 })
  quantityTolerancePct!: number;

  @Column({ name: 'amount_tolerance_pct', type: 'decimal', precision: 5, scale: 2, default: 0 })
  amountTolerancePct!: number;

  @Column({ name: 'matched_by', length: 100, nullable: true })
  matchedBy?: string | null;

  @Column({ name: 'matched_at', type: Date })
  matchedAt!: Date;

  @CreateDateColumn({ name: 'created_at' })
  createdAt!: Date;
}

/** A grouped, single-currency payment batch. */
@Entity('ap_payment_runs')
@Index(['organizationId'])
@Index(['organizationId', 'status'])
export class ApPaymentRun {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ name: 'organization_id', length: 100 })
  organizationId!: string;

  @Column({ length: 200 })
  name!: string;

  @Column({ length: 3, default: 'USD' })
  currency!: string;

  @Column({ name: 'scheduled_date', type: Date, nullable: true })
  scheduledDate?: string | null;

  @Column({ type: 'varchar', length: 20, default: 'draft' })
  status!: PaymentRunStatus;

  @Column({ name: 'total_amount', type: 'decimal', precision: 14, scale: 2, default: 0 })
  totalAmount!: number;

  @Column({ name: 'discount_total', type: 'decimal', precision: 14, scale: 2, default: 0 })
  discountTotal!: number;

  @Column({ name: 'item_count', type: 'int', default: 0 })
  itemCount!: number;

  @Column({ name: 'created_by', length: 100, nullable: true })
  createdBy?: string | null;

  @Column({ name: 'approved_by', length: 100, nullable: true })
  approvedBy?: string | null;

  @Column({ name: 'paid_at', type: Date, nullable: true })
  paidAt?: Date | null;

  @CreateDateColumn({ name: 'created_at' })
  createdAt!: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt!: Date;
}

/** One invoice inside a payment run. */
@Entity('ap_payment_run_items')
@Index(['organizationId'])
@Index(['organizationId', 'paymentRunId'])
export class ApPaymentRunItem {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ name: 'organization_id', length: 100 })
  organizationId!: string;

  @Column({ name: 'payment_run_id', type: 'uuid' })
  paymentRunId!: string;

  @Column({ name: 'invoice_id', type: 'uuid' })
  invoiceId!: string;

  @Column({ name: 'invoice_number', length: 80, nullable: true })
  invoiceNumber?: string | null;

  @Column({ name: 'gross_amount', type: 'decimal', precision: 14, scale: 2, default: 0 })
  grossAmount!: number;

  @Column({ name: 'discount_amount', type: 'decimal', precision: 14, scale: 2, default: 0 })
  discountAmount!: number;

  @Column({ name: 'net_amount', type: 'decimal', precision: 14, scale: 2, default: 0 })
  netAmount!: number;

  @CreateDateColumn({ name: 'created_at' })
  createdAt!: Date;
}

/** Append-only timeline shared by invoices, matches and payment runs. */
@Entity('ap_events')
@Index(['organizationId'])
@Index(['organizationId', 'entityType', 'entityId'])
export class ApEvent {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ name: 'organization_id', length: 100 })
  organizationId!: string;

  @Column({ name: 'entity_type', length: 60 })
  entityType!: string;

  @Column({ name: 'entity_id', type: 'uuid' })
  entityId!: string;

  @Column({ length: 80 })
  action!: string;

  @Column({ type: 'text', nullable: true })
  detail?: string | null;

  @Column({ name: 'actor_id', length: 100, nullable: true })
  actorId?: string | null;

  @CreateDateColumn({ name: 'created_at' })
  createdAt!: Date;
}
