import {
  Check,
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
} from 'typeorm';

export const COMPLIANCE_FORMS = [
  'GSTR-1',
  'GSTR-3B',
  'GSTR-9',
  'GSTR-9C',
  'TDS-26Q',
] as const;
export type ComplianceForm = (typeof COMPLIANCE_FORMS)[number];

export const FILING_STATUSES = [
  'not_started',
  'draft',
  'filed',
  'late_filed',
] as const;
export type FilingStatus = (typeof FILING_STATUSES)[number];

/** Statutory due dates for the supported forms, by month number. */
export const FILING_DUE_DAYS: Record<
  ComplianceForm,
  { month_offset: number; day: number }
> = {
  'GSTR-1': { month_offset: 1, day: 11 },
  'GSTR-3B': { month_offset: 1, day: 20 },
  'GSTR-9': { month_offset: 1, day: 31 },
  'GSTR-9C': { month_offset: 1, day: 31 },
  'TDS-26Q': { month_offset: 1, day: 31 },
};

@Entity('compliance_filings')
@Check(
  'CHK_compliance_filing_status',
  "status IN ('not_started','draft','filed','late_filed')",
)
@Index('UQ_compliance_filing_period', ['organization_id', 'form', 'period'], {
  unique: true,
})
export class ComplianceFiling {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @Column({ type: 'varchar', length: 20 })
  form: ComplianceForm;

  /** YYYY-MM tax period. */
  @Column({ length: 7 })
  period: string;

  @Column({ type: Date })
  due_date: string;

  @Column({ type: 'varchar', length: 20, default: 'not_started' })
  status: FilingStatus;

  @Column({ type: 'text', default: '' })
  summary_json: string;

  @Column({ type: 'decimal', precision: 15, scale: 2, default: 0 })
  total_taxable_value: number;

  @Column({ type: 'decimal', precision: 15, scale: 2, default: 0 })
  total_tax_paid: number;

  @Column({ type: Date, nullable: true })
  filed_at: Date | null;

  @Column({ length: 100, default: '' })
  acknowledgement_number: string;

  @Column({ length: 300, default: '' })
  notes: string;

  @Column('uuid', { nullable: true })
  updated_by: string | null;

  @CreateDateColumn()
  created_at: Date;
}
