import {
  Check,
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

export const QUALITY_AGREEMENT_STATUSES = [
  'draft',
  'active',
  'expiring',
  'expired',
  'terminated',
] as const;
export type QualityAgreementStatus =
  (typeof QUALITY_AGREEMENT_STATUSES)[number];

/** PPAP submission levels 0-5; 0 means no submission required. */
export const PPAP_LEVELS = [0, 1, 2, 3, 4, 5] as const;
export type PpapLevel = (typeof PPAP_LEVELS)[number];

/**
 * A contractual quality agreement with a supplier: scope of supply, drawing /
 * specification revisions, PPAP level, certification requirements and the audit
 * cadence that SQE enforces.
 */
@Entity('sq_quality_agreements')
@Check(
  'CHK_sq_qa_status',
  "status IN ('draft','active','expiring','expired','terminated')",
)
@Check('CHK_sq_qa_ppap_level', 'ppap_level >= 0 AND ppap_level <= 5')
@Check(
  'CHK_sq_qa_audit_frequency',
  'audit_frequency_months >= 1 AND audit_frequency_months <= 60',
)
@Check(
  'CHK_sq_qa_renewal_notice',
  'renewal_notice_days >= 0 AND renewal_notice_days <= 365',
)
@Index('UQ_sq_qa_number', ['organization_id', 'agreement_number'], {
  unique: true,
})
@Index('IDX_sq_qa_org_status', ['organization_id', 'status', 'expiry_date'])
@Index('IDX_sq_qa_org_supplier', ['organization_id', 'supplier_id', 'expiry_date'])
export class QualityAgreement {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @Column({ length: 40 })
  agreement_number: string;

  @Column('uuid')
  supplier_id: string;

  @Column({ length: 240, default: '' })
  supplier_name: string;

  @Column({ type: 'text', default: '' })
  scope_of_supply: string;

  @Column({ type: 'text', default: '' })
  spec_revisions: string;

  @Column({ type: 'integer', default: 0 })
  ppap_level: number;

  @Column({ type: 'boolean', default: false })
  requires_iso_9001: boolean;

  @Column({ type: 'boolean', default: false })
  requires_iatf_16949: boolean;

  @Column({ type: 'boolean', default: false })
  requires_iso_13485: boolean;

  @Column({ length: 400, default: '' })
  certificate_requirements: string;

  @Column({ type: 'integer', default: 12 })
  audit_frequency_months: number;

  @Column({ type: Date })
  effective_date: string;

  @Column({ type: Date, nullable: true })
  expiry_date: string | null;

  @Column({ type: 'integer', default: 60 })
  renewal_notice_days: number;

  @Column({ type: 'text', default: '' })
  clauses: string;

  @Column({ type: 'varchar', length: 16, default: 'draft' })
  status: QualityAgreementStatus;

  @Column({ type: 'boolean', default: false })
  renewal_reminder: boolean;

  @Column({ type: Date, nullable: true })
  last_audit_date: string | null;

  @Column({ type: 'text', default: '' })
  notes: string;

  @Column('uuid', { nullable: true })
  created_by: string | null;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}
