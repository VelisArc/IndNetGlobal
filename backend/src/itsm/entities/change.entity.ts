import {
  Check,
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

export const CHANGE_TYPE = [
  'standard',
  'normal',
  'emergency',
] as const;
export type ChangeType = (typeof CHANGE_TYPE)[number];

export const CHANGE_STATUS = [
  'draft',
  'submitted',
  'assessment',
  'approved',
  'scheduled',
  'implementing',
  'implemented',
  'reviewed',
  'closed',
  'rejected',
  'cancelled',
] as const;
export type ChangeStatus = (typeof CHANGE_STATUS)[number];

export interface ChangeRiskAssessment {
  risk_level: 'low' | 'medium' | 'high' | 'critical';
  risk_score: number;
  impact_analysis: string;
  rollback_plan: string;
  test_plan: string;
}

export interface ChangeApproval {
  approver_id: string;
  approver_name: string;
  role: string;
  decision: 'pending' | 'approved' | 'rejected';
  decided_at?: string | null;
  comments?: string;
}

@Entity('itsm_changes')
@Check(
  'CHK_itsm_changes_type',
  "type IN ('standard','normal','emergency')",
)
@Check(
  'CHK_itsm_changes_status',
  "status IN ('draft','submitted','assessment','approved','scheduled','implementing','implemented','reviewed','closed','rejected','cancelled')",
)
@Index('IDX_itsm_changes_org_status', ['organization_id', 'status', 'created_at'])
@Index('IDX_itsm_changes_org_type', ['organization_id', 'type', 'created_at'])
export class Change {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @Column({ length: 100 })
  change_number: string;

  @Column({ length: 200 })
  title: string;

  @Column({ type: 'text', default: '' })
  description: string;

  @Column({ type: 'varchar', length: 40 })
  type: ChangeType;

  @Column({ type: 'varchar', length: 24, default: 'draft' })
  status: ChangeStatus;

  @Column({ length: 200, nullable: true })
  requester_id: string | null;

  @Column({ length: 200, nullable: true })
  requester_name: string | null;

  @Column({ type: 'simple-json', default: null, nullable: true })
  risk_assessment: ChangeRiskAssessment | null;

  @Column({ type: 'simple-json', default: '[]' })
  approvals: ChangeApproval[];

  @Column({ type: 'simple-json', default: '[]' })
  related_incident_ids: string[];

  @Column({ type: 'simple-json', default: '[]' })
  related_problem_ids: string[];

  @Column({ type: Date, nullable: true })
  planned_start_date: string | null;

  @Column({ type: Date, nullable: true })
  planned_end_date: string | null;

  @Column({ type: Date, nullable: true })
  actual_start_date: string | null;

  @Column({ type: Date, nullable: true })
  actual_end_date: string | null;

  @Column({ type: 'text', default: '' })
  implementation_summary: string;

  @Column({ type: 'text', default: '' })
  rollback_summary: string;

  @Column({ nullable: true })
  closed_at: Date | null;

  @Column({ default: 0 })
  version: number;

  @Column({ nullable: true })
  created_by: string | null;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}
