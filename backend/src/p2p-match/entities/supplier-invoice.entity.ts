import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  ManyToOne,
  JoinColumn,
  Index,
  CreateDateColumn,
  UpdateDateColumn,
} from 'typeorm';
import { PurchaseOrder } from '../../procurement/entities/purchase-order.entity';
import { Organization } from '../../iam/entities/organization.entity';

export const InvoiceStatus = {
  DRAFT: 'draft',
  SUBMITTED: 'submitted',
  MATCHING: 'matching',
  MATCHED: 'matched',
  EXCEPTION: 'exception',
  APPROVED_FOR_PAYMENT: 'approved_for_payment',
  PAID: 'paid',
  REJECTED: 'rejected',
  VOIDED: 'voided',
} as const;
export type InvoiceStatus = (typeof InvoiceStatus)[keyof typeof InvoiceStatus];

@Entity('p2p_supplier_invoices')
@Index(['organizationId'])
@Index(['status'])
@Index(['poId'])
@Index(['invoiceNumber', 'supplierId'], { unique: true })
export class SupplierInvoice {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ name: 'organization_id' })
  organizationId!: string;

  @Column({ name: 'po_id', nullable: true })
  poId?: string | null;

  @ManyToOne(() => PurchaseOrder)
  @JoinColumn({ name: 'po_id' })
  purchaseOrder?: PurchaseOrder | null;

  @Column({ name: 'invoice_number', length: 100 })
  invoiceNumber!: string;

  @Column({ name: 'supplier_id', length: 200 })
  supplierId!: string;

  @Column({ name: 'supplier_name', length: 300 })
  supplierName!: string;

  @Column('decimal', { precision: 15, scale: 2 })
  totalAmount!: number;

  @Column({ length: 10, default: 'INR' })
  currency!: string;

  @Column({ name: 'invoice_date', type: Date, nullable: true })
  invoiceDate?: Date | null;

  @Column({ name: 'due_date', type: Date, nullable: true })
  dueDate?: Date | null;

  @Column({ type: 'simple-json', nullable: true })
  taxDetails?: any;

  @Column({ name: 'reference_document', length: 300, nullable: true })
  referenceDocument?: string | null;

  @Column('simple-json', { nullable: true })
  lineItems?: Array<{
    id: string;
    poLineId?: string | null;
    componentName: string;
    quantity: number;
    unitPrice: number;
    totalPrice: number;
    receivedQuantity?: number | null;
    invoicedQuantity: number;
  }> | null;

  @Column({
    type: 'simple-enum',
    enum: [
      'draft', 'submitted', 'matching', 'matched', 'exception',
      'approved_for_payment', 'paid', 'rejected', 'voided',
    ],
    default: 'draft',
  })
  status!: InvoiceStatus;

  @Column('simple-json', { nullable: true })
  matchResult?: {
    matchStatus: 'matched' | 'exception';
    matchedAt?: Date | null;
    exceptions: any[];
    tolerance: any;
  } | null;

  @Column('decimal', { precision: 15, scale: 2, default: 0 })
  matchedAmount!: number;

  @Column('decimal', { precision: 15, scale: 2, default: 0 })
  exceptionAmount!: number;

  @Column({ name: 'notes', type: 'text', nullable: true })
  notes?: string | null;

  @Column({ name: 'rejection_reason', type: 'text', nullable: true })
  rejectionReason?: string | null;

  @Column({ name: 'approved_by', length: 100, nullable: true })
  approvedBy?: string | null;

  @Column({ name: 'approved_at', type: Date, nullable: true })
  approvedAt?: Date | null;

  @Column({ name: 'paid_at', type: Date, nullable: true })
  paidAt?: Date | null;

  @CreateDateColumn({ name: 'created_at' })
  createdAt!: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt!: Date;
}
