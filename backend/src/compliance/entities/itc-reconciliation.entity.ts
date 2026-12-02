import {
  Check,
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

export const ITC_MATCH_STATUSES = [
  'matched',
  'partial',
  'missing_in_books',
  'missing_in_portal',
  'value_variance',
  'unresolved',
] as const;
export type ItcMatchStatus = (typeof ITC_MATCH_STATUSES)[number];

/** ITC statuses that still expose the organisation to a GSTR-2B mismatch. */
export const ITC_UNRESOLVED_STATUSES: readonly ItcMatchStatus[] = [
  'missing_in_books',
  'missing_in_portal',
  'value_variance',
  'unresolved',
];

@Entity('compliance_itc_entries')
@Check(
  'CHK_compliance_itc_match_status',
  "match_status IN ('matched','partial','missing_in_books','missing_in_portal','value_variance','unresolved')",
)
@Index('IDX_compliance_itc_org_period', [
  'organization_id',
  'period',
  'match_status',
])
@Index('IDX_compliance_itc_org_supplier', [
  'organization_id',
  'supplier_gstin',
  'period',
])
export class ItcReconciliation {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @Column({ type: 'uuid', nullable: true })
  tax_invoice_id: string | null;

  @Column({ length: 15 })
  supplier_gstin: string;

  @Column({ length: 300, default: '' })
  supplier_name: string;

  @Column({ length: 80 })
  portal_invoice_number: string;

  @Column({ type: Date })
  invoice_date: string;

  @Column('decimal', { precision: 15, scale: 2, default: 0 })
  taxable_value: number;

  @Column('decimal', { precision: 15, scale: 2, default: 0 })
  cgst: number;

  @Column('decimal', { precision: 15, scale: 2, default: 0 })
  sgst: number;

  @Column('decimal', { precision: 15, scale: 2, default: 0 })
  igst: number;

  @Column('decimal', { precision: 15, scale: 2, default: 0 })
  cess: number;

  /** ITC the books claim. */
  @Column('decimal', { precision: 15, scale: 2, default: 0 })
  recorded_itc: number;

  /** ITC reflected in the GSTR-2B portal download. */
  @Column('decimal', { precision: 15, scale: 2, default: 0 })
  portal_itc: number;

  /** `recorded_itc - portal_itc`, always recomputed server-side. */
  @Column('decimal', { precision: 15, scale: 2, default: 0 })
  variance: number;

  @Column({ type: 'varchar', length: 24, default: 'unresolved' })
  match_status: ItcMatchStatus;

  @Column({ length: 8, default: '' })
  period: string;

  @Column({ nullable: true })
  resolved_at: Date | null;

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
