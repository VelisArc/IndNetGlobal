import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

export const EVIDENCE_TYPE = [
  'document',
  'url',
  'note',
  'transaction',
  'attestation',
  'screenshot',
] as const;
export type EvidenceType = (typeof EVIDENCE_TYPE)[number];

export const EVIDENCE_VERIFICATION = ['pending', 'verified', 'rejected'] as const;
export type EvidenceVerification = (typeof EVIDENCE_VERIFICATION)[number];

@Entity('obligation_evidence')
@Index('IDX_obligation_evidence_org', ['organization_id', 'obligation_id'])
@Index('IDX_obligation_evidence_status', ['organization_id', 'verification_status'])
export class ObligationEvidence {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @Column()
  obligation_id: string;

  @Column({ length: 240 })
  title: string;

  @Column({ length: 24, default: 'document' })
  evidence_type: EvidenceType;

  /** Storage key, URL, transaction ID or other resolver reference. */
  @Column({ length: 500, nullable: true })
  reference: string;

  @Column({ type: 'text', nullable: true })
  notes: string;

  @Column({ length: 20, default: 'pending' })
  verification_status: EvidenceVerification;

  @Column({ length: 120, nullable: true })
  submitted_by: string;

  @Column({ type: Date, nullable: true })
  submitted_at: Date;

  @Column({ length: 120, nullable: true })
  verified_by: string;

  @Column({ type: Date, nullable: true })
  verified_at: Date;

  @Column({ type: 'simple-json', default: '{}' })
  metadata: Record<string, unknown>;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}
