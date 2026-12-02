import {
  Check,
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

export const EINVOICE_STATUS = [
  'draft',
  'generated',
  'irn_pending',
  'irn_generated',
  'irn_failed',
  'cancelled',
] as const;
export type EinvoiceStatus = (typeof EINVOICE_STATUS)[number];

export const EINVOICE_DOC_TYPE = [
  'b2b_invoice',
  'export_invoice',
  'debit_note',
  'credit_note',
] as const;
export type EinvoiceDocType = (typeof EINVOICE_DOC_TYPE)[number];

export interface EinvoiceLineItem {
  item_name: string;
  description: string;
  hsn_code: string;
  quantity: number;
  unit: string;
  unit_price: number;
  total_amount: number;
  gst_rate: number;
  cgst_amount: number;
  sgst_amount: number;
  igst_amount: number;
  cess_amount: number;
}

export interface EinvoiceParty {
  gstin: string;
  legal_name: string;
  trade_name: string;
  address: string;
  city: string;
  state: string;
  state_code: string;
  pin_code: string;
  email?: string;
  phone?: string;
}

@Entity('e_invoices')
@Check(
  'CHK_e_invoice_status',
  "status IN ('draft','generated','irn_pending','irn_generated','irn_failed','cancelled')",
)
@Check(
  'CHK_e_invoice_doc_type',
  "doc_type IN ('b2b_invoice','export_invoice','debit_note','credit_note')",
)
@Index('UQ_e_invoice_number', ['organization_id', 'invoice_number'], {
  unique: true,
})
@Index('IDX_e_invoice_org_status', ['organization_id', 'status', 'created_at'])
@Index('IDX_e_invoice_org_gstin', ['organization_id', 'supplier_gstin'])
@Index('IDX_e_invoice_irn', ['irn'])
export class Einvoice {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @Column({ length: 40 })
  invoice_number: string;

  @Column({ type: 'varchar', length: 20, default: 'b2b_invoice' })
  doc_type: EinvoiceDocType;

  @Column({ type: 'varchar', length: 24, default: 'draft' })
  status: EinvoiceStatus;

  @Column({ length: 10, default: 'INR' })
  currency: string;

  @Column({ type: Date, nullable: true })
  invoice_date: string | null;

  @Column({ type: 'simple-json', default: '{}' })
  supplier: EinvoiceParty;

  @Column({ type: 'simple-json', default: '{}' })
  buyer: EinvoiceParty;

  @Column({ type: 'simple-json', default: '[]' })
  line_items: EinvoiceLineItem[];

  @Column({ type: 'decimal', precision: 15, scale: 2, default: 0 })
  subtotal: number;

  @Column({ type: 'decimal', precision: 15, scale: 2, default: 0 })
  cgst_total: number;

  @Column({ type: 'decimal', precision: 15, scale: 2, default: 0 })
  sgst_total: number;

  @Column({ type: 'decimal', precision: 15, scale: 2, default: 0 })
  igst_total: number;

  @Column({ type: 'decimal', precision: 15, scale: 2, default: 0 })
  cess_total: number;

  @Column({ type: 'decimal', precision: 15, scale: 2, default: 0 })
  grand_total: number;

  @Column({ length: 15, nullable: true })
  supplier_gstin: string | null;

  @Column({ length: 15, nullable: true })
  buyer_gstin: string | null;

  @Column({ length: 64, nullable: true })
  irn: string | null;

  @Column({ nullable: true })
  irn_date: Date | null;

  @Column({ type: 'text', default: '' })
  irn_ack_number: string;

  @Column({ type: 'text', default: '' })
  irn_error_message: string;

  @Column({ type: 'text', default: '' })
  qr_code: string;

  @Column({ type: 'simple-json', default: '{}' })
  qr_code_payload: Record<string, unknown>;

  @Column({ type: 'text', default: '' })
  eway_bill_number: string;

  @Column({ nullable: true })
  eway_bill_date: Date | null;

  @Column({ type: 'text', default: '' })
  eway_bill_error: string;

  @Column({ default: 1 })
  version: number;

  @Column({ type: 'text', default: '' })
  created_by: string;

  @Column({ nullable: true })
  cancelled_at: Date | null;

  @Column({ type: 'text', default: '' })
  cancel_reason: string;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}
