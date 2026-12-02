import {
  Check,
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

export const TAX_INVOICE_DIRECTIONS = ['purchase', 'sales'] as const;
export type TaxInvoiceDirection = (typeof TAX_INVOICE_DIRECTIONS)[number];

export const TAX_INVOICE_STATUSES = ['draft', 'issued', 'cancelled'] as const;
export type TaxInvoiceStatus = (typeof TAX_INVOICE_STATUSES)[number];

/** Explicit transition map — a cancelled invoice is terminal and never reopens. */
export const TAX_INVOICE_TRANSITIONS: Record<TaxInvoiceStatus, TaxInvoiceStatus[]> = {
  draft: ['issued', 'cancelled'],
  issued: ['cancelled'],
  cancelled: [],
};

export interface TaxInvoiceLine {
  description: string;
  hsn_sac: string;
  quantity: number;
  unit: string;
  unit_price: number;
  taxable_value: number;
  cgst_amount: number;
  sgst_amount: number;
  igst_amount: number;
  cess_amount: number;
  total: number;
}

@Entity('compliance_tax_invoices')
@Check('CHK_compliance_tax_invoice_direction', "direction IN ('purchase','sales')")
@Check(
  'CHK_compliance_tax_invoice_status',
  "status IN ('draft','issued','cancelled')",
)
@Index('UQ_compliance_invoice_number', ['organization_id', 'invoice_number'], {
  unique: true,
})
@Index('IDX_compliance_invoice_org_status', [
  'organization_id',
  'status',
  'invoice_date',
])
export class TaxInvoice {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @Column({ length: 80 })
  invoice_number: string;

  @Column({ type: 'varchar', length: 10, default: 'sales' })
  direction: TaxInvoiceDirection;

  @Column({ length: 300 })
  counterparty_name: string;

  @Column({ length: 15, nullable: true })
  counterparty_gstin: string | null;

  /** State code + display name, e.g. "27 - Maharashtra". */
  @Column({ length: 60, default: '' })
  place_of_supply: string;

  @Column({ type: Date })
  invoice_date: string;

  @Column({ type: Date, nullable: true })
  due_date: string | null;

  @Column({ type: 'simple-json', default: '[]' })
  lines: TaxInvoiceLine[];

  @Column({ length: 10, default: 'INR' })
  currency: string;

  @Column('decimal', { precision: 15, scale: 2, default: 0 })
  taxable_total: number;

  @Column('decimal', { precision: 15, scale: 2, default: 0 })
  cgst_total: number;

  @Column('decimal', { precision: 15, scale: 2, default: 0 })
  sgst_total: number;

  @Column('decimal', { precision: 15, scale: 2, default: 0 })
  igst_total: number;

  @Column('decimal', { precision: 15, scale: 2, default: 0 })
  cess_total: number;

  @Column('decimal', { precision: 15, scale: 2, default: 0 })
  grand_total: number;

  @Column({ length: 255, nullable: true })
  irn: string | null;

  @Column({ length: 80, nullable: true })
  ack_number: string | null;

  @Column({ nullable: true })
  irn_generated_at: Date | null;

  @Column({ nullable: true })
  ack_generated_at: Date | null;

  @Column({ type: 'varchar', length: 24, default: 'draft' })
  status: TaxInvoiceStatus;

  @Column({ type: 'uuid', nullable: true })
  source_po_id: string | null;

  @Column({ length: 120, nullable: true })
  linked_payment_reference: string | null;

  @Column({ type: 'text', default: '' })
  notes: string;

  @Column({ type: 'uuid', nullable: true })
  created_by: string | null;

  @Column({ default: 1 })
  version: number;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}
