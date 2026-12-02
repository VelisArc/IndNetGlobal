import {
  Check,
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

export const GSTR_FORM_TYPE = ['gstr_1', 'gstr_2b', 'gstr_3b', 'gstr_4', 'gstr_9'] as const;
export type GstrFormType = (typeof GSTR_FORM_TYPE)[number];

export const GSTR_RETURN_STATUS = [
  'draft',
  'generated',
  'filed',
  'accepted',
  'rejected',
] as const;
export type GstrReturnStatus = (typeof GSTR_RETURN_STATUS)[number];

@Entity('gstr_returns')
@Check(
  "CHK_gstr_return_form_type",
  "form_type IN ('gstr_1','gstr_2b','gstr_3b','gstr_4','gstr_9')",
)
@Check(
  "CHK_gstr_return_status",
  "status IN ('draft','generated','filed','accepted','rejected')",
)
@Index('UQ_gstr_return_period', ['organization_id', 'form_type', 'period'], {
  unique: true,
})
@Index('IDX_gstr_return_org_status', ['organization_id', 'status', 'created_at'])
@Index('IDX_gstr_return_period', ['organization_id', 'period', 'form_type'])
export class GstrReturn {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @Column({ type: 'varchar', length: 20 })
  form_type: GstrFormType;

  @Column({ length: 20 })
  period: string; // e.g. 2026-11, 2026-Q2, 2026-03-31

  @Column({ type: 'varchar', length: 24, default: 'draft' })
  status: GstrReturnStatus;

  @Column({ type: 'decimal', precision: 15, scale: 2, default: 0 })
  total_sales_value: number;

  @Column({ type: 'decimal', precision: 15, scale: 2, default: 0 })
  total_purchase_value: number;

  @Column({ type: 'decimal', precision: 15, scale: 2, default: 0 })
  total_taxable_value: number;

  @Column({ type: 'decimal', precision: 15, scale: 2, default: 0 })
  total_cgst: number;

  @Column({ type: 'decimal', precision: 15, scale: 2, default: 0 })
  total_sgst: number;

  @Column({ type: 'decimal', precision: 15, scale: 2, default: 0 })
  total_igst: number;

  @Column({ type: 'decimal', precision: 15, scale: 2, default: 0 })
  total_cess: number;

  @Column({ type: 'simple-json', default: '{}' })
  summary: Record<string, unknown>;

  @Column({ type: 'simple-json', default: '[]' })
  b2b_invoices: Array<{
    invoice_number: string;
    invoice_date: string;
    buyer_gstin: string;
    taxable_value: number;
    cgst: number;
    sgst: number;
    igst: number;
    cess: number;
    total: number;
  }>;

  @Column({ type: 'text', default: '' })
  filing_ack_number: string;

  @Column({ type: 'text', default: '' })
  filing_error: string;

  @Column({ nullable: true })
  filed_at: Date | null;

  @Column({ default: 1 })
  version: number;

  @Column({ type: 'text', default: '' })
  created_by: string;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}
