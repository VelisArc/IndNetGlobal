import {
  Check,
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

export const APPROVER_ROLES = [
  'marketing',
  'regulatory',
  'legal',
  'production',
] as const;
export type ApproverRole = (typeof APPROVER_ROLES)[number];

export const APPROVAL_DECISIONS = ['approved', 'rejected', 'pending'] as const;
export type ApprovalDecision = (typeof APPROVAL_DECISIONS)[number];

/** Artwork / label approval raised per market for a packaging specification. */
@Entity('pk_approvals')
@Check(
  'CHK_pk_approval_role',
  "approver_role IN ('marketing','regulatory','legal','production')",
)
@Check(
  'CHK_pk_approval_decision',
  "decision IN ('approved','rejected','pending')",
)
@Index('UQ_pk_approval_number', ['organization_id', 'approval_number'], { unique: true })
@Index('IDX_pk_approval_org_spec', ['organization_id', 'spec_id', 'market'])
@Index('IDX_pk_approval_org_decision', ['organization_id', 'decision', 'approver_role'])
export class PackagingApproval {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  /** Server-generated business key: PKG-YYYYMMDD-NNNN. */
  @Column({ length: 40 })
  approval_number: string;

  @Column('uuid')
  spec_id: string;

  @Column({ length: 40, default: '' })
  artwork_version: string;

  @Column({ length: 80, default: '' })
  market: string;

  /** Regulation set the artwork was reviewed against. */
  @Column({ type: 'simple-array', default: '' })
  regulations: string[];

  @Column({ type: 'varchar', length: 16, default: 'regulatory' })
  approver_role: ApproverRole;

  @Column('uuid', { nullable: true })
  approver_id: string | null;

  @Column({ length: 200, default: '' })
  approver_name: string;

  @Column({ type: 'varchar', length: 12, default: 'pending' })
  decision: ApprovalDecision;

  @Column({ type: 'text', default: '' })
  comments: string;

  @Column({ type: Date, nullable: true })
  effective_date: string | null;

  @Column({ type: Date, nullable: true })
  decided_at: string | null;

  @Column({ type: 'text', default: '' })
  notes: string;

  @Column('uuid', { nullable: true })
  created_by: string | null;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}
