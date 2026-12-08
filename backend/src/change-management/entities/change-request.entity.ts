import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

export const CHANGE_TYPE = ['standard', 'normal', 'emergency'] as const;
export type ChangeType = (typeof CHANGE_TYPE)[number];

export const CHANGE_STATUS = [
  'draft',
  'submitted',
  'approved',
  'rejected',
  'scheduled',
  'implementing',
  'implemented',
  'rolled_back',
  'closed',
] as const;
export type ChangeStatus = (typeof CHANGE_STATUS)[number];

export const CHANGE_RISK = ['low', 'medium', 'high', 'critical'] as const;
export type ChangeRisk = (typeof CHANGE_RISK)[number];

export interface ChangeApproval {
  approver_id: string;
  approver_name?: string;
  decision: 'approved' | 'rejected';
  comment?: string;
  decided_at: string;
}

@Entity('change_requests')
@Index('IDX_change_requests_org_status', ['organization_id', 'status'])
@Index('IDX_change_requests_org_type', ['organization_id', 'change_type'])
@Index('IDX_change_requests_org_window', ['organization_id', 'implementation_start'])
export class ChangeRequest {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @Column({ length: 40, unique: true })
  change_number: string;

  @Column({ length: 200 })
  title: string;

  @Column({ type: 'text' })
  description: string;

  @Column({ type: 'varchar', length: 24 })
  change_type: ChangeType;

  @Column({ length: 80, default: 'general' })
  category: string;

  @Column({ type: 'varchar', length: 16, default: 'medium' })
  risk_level: ChangeRisk;

  @Column({ type: 'int', default: 3 })
  impact_score: number;

  @Column({ type: 'int', default: 3 })
  likelihood_score: number;

  @Column({ type: 'int', default: 9 })
  risk_score: number;

  @Column({ type: 'varchar', length: 24, default: 'draft' })
  status: ChangeStatus;

  @Column({ type: 'simple-json', default: '[]' })
  affected_systems: string[];

  @Column({ type: 'text', nullable: true })
  rollback_plan: string | null;

  @Column({ type: 'text', nullable: true })
  implementation_plan: string | null;

  @Column({ type: 'text', nullable: true })
  test_plan: string | null;

  @Column({ type: 'timestamp', nullable: true })
  cab_meeting_at: Date | null;

  @Column({ type: 'timestamp', nullable: true })
  implementation_start: Date | null;

  @Column({ type: 'timestamp', nullable: true })
  implementation_end: Date | null;

  @Column({ type: 'simple-json', default: '[]' })
  approvals: ChangeApproval[];

  @Column({ type: 'int', default: 1 })
  required_approvals: number;

  @Column({ type: 'text', nullable: true })
  rejection_reason: string | null;

  @Column({ nullable: true })
  requested_by: string | null;

  @Column({ nullable: true })
  assigned_to: string | null;

  @Column({ default: false })
  emergency_override: boolean;

  @Column({ default: 1 })
  version: number;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}
