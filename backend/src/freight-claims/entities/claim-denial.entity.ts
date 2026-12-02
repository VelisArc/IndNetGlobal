import {
  Check,
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

export const DENIAL_REASON_CODES = [
  'liability_waived',
  'late_filing',
  'insufficient_evidence',
  'act_of_god',
  'packaging_defect',
  'carrier_negligence_rebutted',
  'other',
] as const;
export type DenialReasonCode = (typeof DENIAL_REASON_CODES)[number];

export const APPEAL_STATUSES = [
  'none',
  'filed',
  'overturned',
  'upheld',
] as const;
export type AppealStatus = (typeof APPEAL_STATUSES)[number];

/** Carrier denial of a cargo claim plus the appeal that may overturn it. */
@Entity('fc_denials')
@Check(
  'CHK_fc_denial_reason',
  "reason_code IN ('liability_waived','late_filing','insufficient_evidence','act_of_god','packaging_defect','carrier_negligence_rebutted','other')",
)
@Check(
  'CHK_fc_denial_appeal_status',
  "appeal_status IN ('none','filed','overturned','upheld')",
)
@Index('UQ_fc_denial_number', ['organization_id', 'denial_number'], {
  unique: true,
})
@Index('IDX_fc_denial_org_claim', ['organization_id', 'claim_id', 'denial_date'])
@Index('IDX_fc_denial_org_appeal', ['organization_id', 'appeal_deadline'])
export class ClaimDenial {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @Column('uuid')
  claim_id: string;

  @Column({ length: 40 })
  denial_number: string;

  @Column({ type: 'varchar', length: 32, default: 'other' })
  reason_code: DenialReasonCode;

  @Column({ type: 'text', default: '' })
  reason_detail: string;

  @Column({ type: Date, nullable: true })
  denial_date: string | null;

  @Column({ type: Date, nullable: true })
  appeal_deadline: string | null;

  @Column({ type: 'varchar', length: 16, default: 'none' })
  appeal_status: AppealStatus;

  @Column({ type: Date, nullable: true })
  appeal_filed_date: string | null;

  @Column({ type: Date, nullable: true })
  appeal_decided_date: string | null;

  @Column({ type: 'text', default: '' })
  appeal_notes: string;

  @Column('uuid', { nullable: true })
  created_by: string | null;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}
