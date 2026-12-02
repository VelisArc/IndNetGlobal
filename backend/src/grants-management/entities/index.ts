import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

export type ProgramStatus = 'open' | 'closed' | 'archived';
export type ApplicationStatus =
  | 'draft'
  | 'submitted'
  | 'under_review'
  | 'awarded'
  | 'rejected'
  | 'withdrawn';
export type AwardStatus =
  | 'active'
  | 'on_hold'
  | 'completed'
  | 'terminated'
  | 'clawed_back';
export type MilestoneStatus =
  | 'pending'
  | 'submitted'
  | 'accepted'
  | 'rejected'
  | 'overdue';
export type ComplianceStatus =
  | 'pending'
  | 'submitted'
  | 'accepted'
  | 'overdue'
  | 'waived';

@Entity('grant_programs')
@Index(['organizationId'])
@Index(['organizationId', 'code'], { unique: true })
@Index(['organizationId', 'status'])
export class GrantProgram {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ name: 'organization_id', length: 100 })
  organizationId!: string;

  @Column({ length: 40 })
  code!: string;

  @Column({ length: 200 })
  title!: string;

  @Column({ length: 80, nullable: true })
  type?: string | null;

  @Column({ type: 'text', nullable: true })
  description?: string | null;

  @Column({ length: 120, nullable: true })
  funder?: string | null;

  @Column({ name: 'total_budget', type: 'numeric', precision: 18, scale: 2, default: 0 })
  totalBudget!: number;

  @Column({ type: 'varchar', length: 20, default: 'open' })
  status!: ProgramStatus;

  @Column({ name: 'opens_at', type: Date, nullable: true })
  opensAt?: string | null;

  @Column({ name: 'closes_at', type: Date, nullable: true })
  closesAt?: string | null;

  @Column({ length: 120, nullable: true })
  owner?: string | null;

  @Column({ type: 'text', nullable: true })
  notes?: string | null;

  @CreateDateColumn({ name: 'created_at' })
  createdAt!: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt!: Date;
}

@Entity('grant_applications')
@Index(['organizationId'])
@Index(['organizationId', 'code'], { unique: true })
@Index(['organizationId', 'programId'])
@Index(['organizationId', 'status'])
export class GrantApplication {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ name: 'organization_id', length: 100 })
  organizationId!: string;

  @Column({ length: 40 })
  code!: string;

  @Column({ name: 'program_id', type: 'uuid' })
  programId!: string;

  @Column({ name: 'applicant_name', length: 200 })
  applicantName!: string;

  @Column({ name: 'applicant_email', length: 200 })
  applicantEmail!: string;

  @Column({ name: 'applicant_ref', length: 100 })
  applicantRef!: string;

  @Column({ length: 500, nullable: true })
  proposal_title?: string | null;

  @Column({ type: 'text', nullable: true })
  proposal_summary?: string | null;

  @Column({ name: 'requested_amount', type: 'numeric', precision: 18, scale: 2 })
  requestedAmount!: number;

  @Column({ type: 'varchar', length: 20, default: 'draft' })
  status!: ApplicationStatus;

  @Column({ name: 'submitted_at', type: Date, nullable: true })
  submittedAt?: string | null;

  @Column({ name: 'decision_at', type: Date, nullable: true })
  decisionAt?: string | null;

  @Column({ type: 'text', nullable: true })
  decision_reason?: string | null;

  @Column({ length: 120, nullable: true })
  reviewer?: string | null;

  @Column({ type: 'text', nullable: true })
  notes?: string | null;

  @CreateDateColumn({ name: 'created_at' })
  createdAt!: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt!: Date;
}

@Entity('grant_awards')
@Index(['organizationId'])
@Index(['organizationId', 'code'], { unique: true })
@Index(['organizationId', 'applicationId'])
@Index(['organizationId', 'status'])
export class GrantAward {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ name: 'organization_id', length: 100 })
  organizationId!: string;

  @Column({ length: 40 })
  code!: string;

  @Column({ name: 'application_id', type: 'uuid' })
  applicationId!: string;

  @Column({ name: 'awarded_amount', type: 'numeric', precision: 18, scale: 2 })
  awardedAmount!: number;

  @Column({ name: 'disbursed_amount', type: 'numeric', precision: 18, scale: 2, default: 0 })
  disbursedAmount!: number;

  @Column({ type: 'varchar', length: 20, default: 'active' })
  status!: AwardStatus;

  @Column({ name: 'start_date', type: Date, nullable: true })
  startDate?: string | null;

  @Column({ name: 'end_date', type: Date, nullable: true })
  endDate?: string | null;

  @Column({ name: 'close_out_due', type: Date, nullable: true })
  closeOutDue?: string | null;

  @Column({ name: 'reporting_cadence', length: 40, default: 'quarterly' })
  reportingCadence!: string;

  @Column({ length: 120, nullable: true })
  grant_manager?: string | null;

  @Column({ type: 'text', nullable: true })
  terms_conditions?: string | null;

  @Column({ type: 'text', nullable: true })
  termination_reason?: string | null;

  @CreateDateColumn({ name: 'created_at' })
  createdAt!: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt!: Date;
}

@Entity('grant_milestones')
@Index(['organizationId'])
@Index(['organizationId', 'awardId'])
@Index(['organizationId', 'status'])
@Index(['organizationId', 'due_date'])
export class GrantMilestone {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ name: 'organization_id', length: 100 })
  organizationId!: string;

  @Column({ name: 'award_id', type: 'uuid' })
  awardId!: string;

  @Column({ length: 200 })
  title!: string;

  @Column({ type: 'text', nullable: true })
  description?: string | null;

  @Column({ name: 'amount', type: 'numeric', precision: 18, scale: 2, default: 0 })
  amount!: number;

  @Column({ name: 'due_date', type: Date, nullable: true })
  dueDate?: string | null;

  @Column({ type: 'varchar', length: 20, default: 'pending' })
  status!: MilestoneStatus;

  @Column({ name: 'submitted_at', type: Date, nullable: true })
  submittedAt?: string | null;

  @Column({ name: 'accepted_at', type: Date, nullable: true })
  acceptedAt?: string | null;

  @Column({ length: 120, nullable: true })
  reviewer?: string | null;

  @Column({ type: 'text', nullable: true })
  outcome_notes?: string | null;

  @CreateDateColumn({ name: 'created_at' })
  createdAt!: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt!: Date;
}

@Entity('grant_compliance')
@Index(['organizationId'])
@Index(['organizationId', 'awardId'])
@Index(['organizationId', 'status'])
@Index(['organizationId', 'due_date'])
export class GrantCompliance {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ name: 'organization_id', length: 100 })
  organizationId!: string;

  @Column({ name: 'award_id', type: 'uuid' })
  awardId!: string;

  @Column({ name: 'obligation_title', length: 200 })
  obligationTitle!: string;

  @Column({ type: 'text', nullable: true })
  description?: string | null;

  @Column({ name: 'due_date', type: Date, nullable: true })
  dueDate?: string | null;

  @Column({ type: 'varchar', length: 20, default: 'pending' })
  status!: ComplianceStatus;

  @Column({ name: 'submitted_at', type: Date, nullable: true })
  submittedAt?: string | null;

  @Column({ type: 'text', nullable: true })
  evidence_ref?: string | null;

  @Column({ length: 120, nullable: true })
  reviewer?: string | null;

  @Column({ type: 'text', nullable: true })
  waiver_reason?: string | null;

  @CreateDateColumn({ name: 'created_at' })
  createdAt!: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt!: Date;
}

@Entity('grant_events')
@Index(['organizationId'])
@Index(['organizationId', 'entityType', 'entityId'])
export class GrantEvent {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ name: 'organization_id', length: 100 })
  organizationId!: string;

  @Column({ name: 'entity_type', length: 60 })
  entityType!: string;

  @Column({ name: 'entity_id', type: 'uuid' })
  entityId!: string;

  @Column({ length: 80 })
  action!: string;

  @Column({ type: 'text', nullable: true })
  detail?: string | null;

  @Column({ name: 'actor_id', length: 100, nullable: true })
  actorId?: string | null;

  @CreateDateColumn({ name: 'created_at' })
  createdAt!: Date;
}
