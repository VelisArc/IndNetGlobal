import {
  Check,
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

export const CUSTOMER_PORTAL_INVOICE_STATUS = [
  'draft',
  'sent',
  'viewed',
  'paid',
  'overdue',
  'cancelled',
] as const;
export type CustomerPortalInvoiceStatus = (typeof CUSTOMER_PORTAL_INVOICE_STATUS)[number];

@Entity('customer_portal_invoice_views')
@Check(
  "CHK_customer_portal_invoice_status",
  "status IN ('draft','sent','viewed','paid','overdue','cancelled')",
)
@Index('UQ_customer_portal_invoice_number', ['organization_id', 'invoice_number'], {
  unique: true,
})
@Index('IDX_customer_portal_invoice_org_status', ['organization_id', 'status', 'created_at'])
@Index('IDX_customer_portal_invoice_customer', ['customer_id'])
export class CustomerPortalInvoiceView {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @Column('uuid')
  customer_id: string;

  @Column({ length: 60 })
  invoice_number: string;

  @Column({ type: 'varchar', length: 24, default: 'sent' })
  status: CustomerPortalInvoiceStatus;

  @Column({ type: Date, nullable: true })
  invoice_date: string | null;

  @Column({ type: Date, nullable: true })
  due_date: string | null;

  @Column({ length: 40, default: 'INR' })
  currency: string;

  @Column({ type: 'decimal', precision: 15, scale: 2, default: 0 })
  subtotal: number;

  @Column({ type: 'decimal', precision: 15, scale: 2, default: 0 })
  tax_amount: number;

  @Column({ type: 'decimal', precision: 15, scale: 2, default: 0 })
  grand_total: number;

  @Column({ type: 'decimal', precision: 15, scale: 2, default: 0 })
  amount_paid: number;

  @Column({ type: 'decimal', precision: 15, scale: 2, default: 0 })
  amount_due: number;

  @Column({ type: 'simple-json', default: '[]' })
  line_items: Array<{
    description: string;
    quantity: number;
    unit_price: number;
    total_amount: number;
  }>;

  @Column({ type: 'simple-json', default: '[]' })
  payments: Array<{
    payment_date: string;
    amount: number;
    payment_method: string;
    reference: string;
  }>;

  @Column({ type: 'text', default: '' })
  invoice_pdf_url: string;

  @Column({ nullable: true })
  first_viewed_at: Date | null;

  @Column({ default: 0 })
  view_count: number;

  @Column({ type: 'text', default: '' })
  notes: string;

  @Column({ default: 1 })
  version: number;

  @Column({ type: 'text', default: '' })
  created_by: string;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}
