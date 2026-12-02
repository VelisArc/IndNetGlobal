import {
  Check,
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

export const PTW_APPROVER_ROLES = [
  'area_owner',
  'safety_officer',
  'operations',
  'electrical_authority',
  'shift_supervisor',
] as const;
export type PtwApproverRole = (typeof PTW_APPROVER_ROLES)[number];

export const PTW_APPROVAL_DECISIONS = ['approved', 'rejected', 'pending'] as const;
export type PtwApprovalDecision = (typeof PTW_APPROVAL_DECISIONS)[number];

/** One approver decision recorded against a permit for a given role. */
@Entity('pw_approvals')
@Check(
  'CHK_pw_approval_role',
  "approver_role IN ('area_owner','safety_officer','operations','electrical_authority','shift_supervisor')",
)
@Check(
  'CHK_pw_approval_decision',
  "decision IN ('approved','rejected','pending')",
)
@Index('UQ_pw_approval_role', ['organization_id', 'permit_id', 'approver_role'], {
  unique: true,
})
@Index('IDX_pw_approval_org_decision', ['organization_id', 'decision'])
@Index('IDX_pw_approval_org_approver', ['organization_id', 'approver_id'])
export class PtwApproval {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @Column('uuid')
  permit_id: string;

  @Column({ type: 'varchar', length: 32, default: 'safety_officer' })
  approver_role: PtwApproverRole;

  @Column({ type: 'varchar', length: 100, nullable: true })
  approver_id: string | null;

  @Column({ length: 200, default: '' })
  approver_name: string;

  @Column({ type: 'varchar', length: 16, default: 'pending' })
  decision: PtwApprovalDecision;

  @Column({ type: 'text', default: '' })
  comments: string;

  @Column({ type: 'timestamptz', nullable: true })
  decided_at: Date | null;

  @Column({ type: 'varchar', length: 100, nullable: true })
  created_by: string | null;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}