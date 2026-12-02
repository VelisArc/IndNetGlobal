import {
  Check,
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

export const EVIDENCE_TYPES = [
  'pod',
  'osd_report',
  'inspection',
  'photo',
  'temperature_log',
  'correspondence',
  'invoice',
  'packing_list',
] as const;
export type EvidenceType = (typeof EVIDENCE_TYPES)[number];

/** Documentation supporting (or contradicting) a cargo claim. */
@Entity('fc_evidence')
@Check(
  'CHK_fc_evidence_type',
  "evidence_type IN ('pod','osd_report','inspection','photo','temperature_log','correspondence','invoice','packing_list')",
)
@Check('CHK_fc_evidence_url_length', "reference_url = '' OR char_length(reference_url) <= 500")
@Index('IDX_fc_evidence_org_claim', ['organization_id', 'claim_id', 'created_at'])
@Index('IDX_fc_evidence_org_type', ['organization_id', 'evidence_type'])
export class ClaimEvidence {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @Column('uuid')
  claim_id: string;

  @Column({ type: 'varchar', length: 24, default: 'pod' })
  evidence_type: EvidenceType;

  @Column({ length: 240, default: '' })
  description: string;

  @Column({ length: 500, default: '' })
  reference_url: string;

  @Column({ length: 200, default: '' })
  file_name: string;

  @Column({ length: 200, default: '' })
  collected_by: string;

  @Column({ type: Date, nullable: true })
  collected_at: string | null;

  @Column({ type: 'boolean', default: false })
  verified: boolean;

  @Column('uuid', { nullable: true })
  verified_by: string | null;

  @Column({ length: 200, default: '' })
  verified_by_name: string;

  @Column({ type: Date, nullable: true })
  verified_at: string | null;

  @Column({ type: 'text', default: '' })
  notes: string;

  @Column('uuid', { nullable: true })
  created_by: string | null;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}
