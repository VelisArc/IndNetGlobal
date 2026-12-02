import {
  Check,
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

export const GST_RETURN_TYPES = ['gstr1', 'gstr3b'] as const;
export type GstReturnType = (typeof GST_RETURN_TYPES)[number];

export const GST_RETURN_STATUSES = ['draft', 'generated', 'filed'] as const;
export type GstReturnStatus = (typeof GST_RETURN_STATUSES)[number];

/** Explicit transition map — a filed return is never reopened. */
export const GST_RETURN_TRANSITIONS: Record<GstReturnStatus, GstReturnStatus[]> = {
  draft: ['generated', 'filed'],
  generated: ['filed'],
  filed: [],
};

export interface Gstr1B2bInvoice {
  inum: string;
  idt: string;
  val: number;
  pos: string;
  rchrg: string;
  inv_typ: string;
  rt: number;
  txval: number;
  camt: number;
  samt: number;
  iamt: number;
}

export interface Gstr1B2bEntry {
  ctin: string;
  invs: Gstr1B2bInvoice[];
}

export interface Gstr1B2csEntry {
  spc: string;
  rt: number;
  typ: string;
  txval: number;
  camt: number;
  samt: number;
  iamt: number;
}

export interface Gstr1AdvanceEntry {
  spc: string;
  rt: number;
  ad_amount: number;
  ad_camt: number;
  ad_samt: number;
  ad_iamt: number;
}

export interface Gstr1NilEntry {
  spc: string;
  rn: string;
  rt: string;
  txval: number;
}

export interface Gstr1HsnEntry {
  num: number;
  hsn_sc: string;
  desc: string;
  uqc: string;
  qty: number;
  unit: string;
  rt: number;
  txval: number;
  camt: number;
  samt: number;
  iamt: number;
}

export interface Gstr1DocEntry {
  doc_typ: string;
  doc_start_no: string;
  doc_end_no: string;
  total_doc: number;
  cancelled: number;
  net_issued: number;
}

/** The seven GSTR-1 JSON sections stored on `compliance_gst_returns.sections`. */
export interface Gstr1Sections {
  b2b: Gstr1B2bEntry[];
  b2cs: Gstr1B2csEntry[];
  at: Gstr1AdvanceEntry[];
  nil: Gstr1NilEntry[];
  hsnsum: Gstr1HsnEntry[];
  docs: Gstr1DocEntry[];
}

export interface Gstr3bTaxHead {
  txval: number;
  igst: number;
  cgst: number;
  sgst: number;
  cess: number;
}

export interface Gstr3bSections {
  sec_3_1: Gstr3bTaxHead;
  sec_4: {
    eligible_itc: { igst: number; cgst: number; sgst: number; cess: number };
    itc_at_risk: { igst: number; cgst: number; sgst: number; cess: number };
  };
  sec_5_1: {
    due_date: string;
    interest_rate_pa: number;
    days_late: number;
    interest: { igst: number; cgst: number; sgst: number; cess: number };
  };
  sec_6_1: {
    payable_tax: { igst: number; cgst: number; sgst: number; cess: number };
    net_tax_payable: number;
  };
}

@Entity('compliance_gst_returns')
@Check('CHK_compliance_return_type', "return_type IN ('gstr1','gstr3b')")
@Check(
  'CHK_compliance_return_status',
  "status IN ('draft','generated','filed')",
)
@Index('UQ_compliance_return_period', ['organization_id', 'return_type', 'period'], {
  unique: true,
})
@Index('IDX_compliance_return_org_period', [
  'organization_id',
  'period',
  'status',
])
export class GstReturn {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @Column({ type: 'varchar', length: 10 })
  return_type: GstReturnType;

  /** `YYYY-MM` tax period the return covers. */
  @Column({ length: 8 })
  period: string;

  @Column({ length: 15, default: '' })
  gstin: string;

  @Column({ type: 'varchar', length: 24, default: 'generated' })
  status: GstReturnStatus;

  @Column('decimal', { precision: 15, scale: 2, default: 0 })
  gross_turnover: number;

  @Column('decimal', { precision: 15, scale: 2, default: 0 })
  taxable_turnover: number;

  @Column('decimal', { precision: 15, scale: 2, default: 0 })
  cgst_total: number;

  @Column('decimal', { precision: 15, scale: 2, default: 0 })
  sgst_total: number;

  @Column('decimal', { precision: 15, scale: 2, default: 0 })
  igst_total: number;

  @Column('decimal', { precision: 15, scale: 2, default: 0 })
  cess_total: number;

  @Column('decimal', { precision: 15, scale: 2, default: 0 })
  itc_claimed: number;

  @Column('decimal', { precision: 15, scale: 2, default: 0 })
  net_tax_payable: number;

  @Column({ type: 'simple-json', default: '{}' })
  sections: Record<string, any>;

  @Column({ length: 80, nullable: true })
  arn: string | null;

  @Column({ nullable: true })
  filed_at: Date | null;

  @Column({ type: 'text', default: '' })
  notes: string;

  @Column({ default: 1 })
  version: number;

  @Column({ type: 'uuid', nullable: true })
  created_by: string | null;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}