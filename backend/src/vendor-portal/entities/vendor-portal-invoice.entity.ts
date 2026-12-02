import {
  Check,
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

export const VENDOR_PORTAL_INVOICE_STATUS = [
  'draft',
  'submitted',
  'under_review',
  'approved',
  'paid',
  'rejected',
] as const;
export type VendorPortalInvoiceStatus = (typeof VENDOR_PORTAL_INVOICE_STATUS)[number];

@Entity('vendor_portal_invoices')
@Check(
  "CHK_vendor_portal_invoice_status",
  "status IN ('draft','submitted','under_review','approved','paid','rejected')",
)
@Index('UQ_vendor_portal_invoice_number', ['organization_id', 'invoice_number'], {
  unique: true,
})
@Index('IDX_vendor_portal_invoice_org_status', ['organization_id', 'status', 'created_at'])
@Index('IDX_vendor_portal_invoice_supplier', ['supplier_id'])
@Index('IDX_vendor_portal_invoice_po', ['po_number'])
export class VendorPortalInvoice {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @Column('uuid')
  supplier_id: string;

  @Column({ length: 60 })
  invoice_number: string;

  @Column({ type: 'varchar', length: 24, default: 'draft' })
  status: VendorPortalInvoiceStatus;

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

  @Column({ length: 60, default: '' })
  po_number: string;

  @Column({ length: 40, default: '' })
  po_id: string;

  @Column({ type: 'simple-json', default: '[]' })
  line_items: Array<{
    description: string;
    quantity: number;
    unit_price: number;
    total_amount: number;
    gst_rate: number;
  }>;

  @Column({ type: 'text', default: '' })
  invoice_file_url: string;

  @Column({ type: 'text', default: '' })
  rejection_reason: string;

  @Column({ nullable: true })
  approved_at: Date | null;

  @Column({ nullable: true })
  paid_at: Date | null;

  @Column({ default: 1 })
  version: number;

  @Column({ type: 'text', default: '' })
  submitted_by: string;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}
