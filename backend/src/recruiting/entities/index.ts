import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

export type RequisitionStatus = 'draft' | 'open' | 'on_hold' | 'closed' | 'cancelled';
export type EmploymentType = 'full_time' | 'part_time' | 'contract' | 'intern' | 'apprentice';
export type CandidateStatus =
  | 'active'
  | 'hired'
  | 'rejected'
  | 'withdrawn'
  | 'blacklisted';
export type ApplicationStage =
  | 'applied'
  | 'screen'
  | 'assess'
  | 'interview'
  | 'offer'
  | 'hired'
  | 'rejected'
  | 'withdrawn';
export type InterviewType = 'phone' | 'technical' | 'behavioural' | 'panel' | 'onsite';
export type InterviewStatus = 'scheduled' | 'completed' | 'cancelled' | 'no_show';
export type Recommendation =
  | 'strong_hire'
  | 'hire'
  | 'no_hire'
  | 'strong_no_hire';
export type OfferStatus =
  | 'draft'
  | 'approved'
  | 'sent'
  | 'accepted'
  | 'declined'
  | 'withdrawn';

/** A governed, budgeted opening with an owner and a target date. */
@Entity('recruiting_requisitions')
@Index(['organizationId'])
@Index(['organizationId', 'code'], { unique: true })
@Index(['organizationId', 'status'])
export class Requisition {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ name: 'organization_id', length: 100 })
  organizationId!: string;

  @Column({ length: 40 })
  code!: string;

  @Column({ length: 200 })
  title!: string;

  @Column({ length: 120, nullable: true })
  department?: string | null;

  @Column({ length: 120, nullable: true })
  location?: string | null;

  @Column({ name: 'employment_type', type: 'varchar', length: 20, default: 'full_time' })
  employmentType!: EmploymentType;

  @Column({ type: 'int', default: 1 })
  openings!: number;

  @Column({ type: 'int', default: 0 })
  filled!: number;

  @Column({ name: 'budget_min', type: 'decimal', precision: 12, scale: 2, nullable: true })
  budgetMin?: string | null;

  @Column({ name: 'budget_max', type: 'decimal', precision: 12, scale: 2, nullable: true })
  budgetMax?: string | null;

  @Column({ length: 100, nullable: true })
  currency?: string | null;

  @Column({ name: 'hiring_manager', length: 120, nullable: true })
  hiringManager?: string | null;

  @Column({ name: 'target_date', type: Date, nullable: true })
  targetDate?: string | null;

  @Column({ type: 'varchar', length: 20, default: 'draft' })
  status!: RequisitionStatus;

  @Column({ name: 'onboarding_course_id', type: 'uuid', nullable: true })
  onboardingCourseId?: string | null;

  @Column({ type: 'text', nullable: true })
  description?: string | null;

  @Column({ type: 'text', nullable: true })
  notes?: string | null;

  @CreateDateColumn({ name: 'created_at' })
  createdAt!: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt!: Date;
}

/** A deduplicated person in the tenant talent pool. */
@Entity('recruiting_candidates')
@Index(['organizationId'])
@Index(['organizationId', 'email'], { unique: true })
@Index(['organizationId', 'status'])
export class Candidate {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ name: 'organization_id', length: 100 })
  organizationId!: string;

  @Column({ length: 100 })
  ref!: string;

  @Column({ length: 200 })
  name!: string;

  @Column({ length: 200 })
  email!: string;

  @Column({ length: 40, nullable: true })
  phone?: string | null;

  @Column({ length: 80, nullable: true })
  source?: string | null;

  @Column({ length: 120, nullable: true })
  location?: string | null;

  @Column({ name: 'current_employer', length: 200, nullable: true })
  currentEmployer?: string | null;

  @Column({ name: 'current_title', length: 200, nullable: true })
  currentTitle?: string | null;

  @Column({ name: 'expected_salary', type: 'decimal', precision: 12, scale: 2, nullable: true })
  expectedSalary?: string | null;

  @Column({ length: 100, nullable: true })
  tags?: string | null;

  @Column({ type: 'varchar', length: 20, default: 'active' })
  status!: CandidateStatus;

  @Column({ type: 'text', nullable: true })
  notes?: string | null;

  @CreateDateColumn({ name: 'created_at' })
  createdAt!: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt!: Date;
}

/** A candidate's progression through one requisition. */
@Entity('recruiting_applications')
@Index(['organizationId'])
@Index(['organizationId', 'requisitionId'])
@Index(['organizationId', 'candidateId'])
@Index(['organizationId', 'stage'])
export class Application {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ name: 'organization_id', length: 100 })
  organizationId!: string;

  @Column({ name: 'requisition_id', type: 'uuid' })
  requisitionId!: string;

  @Column({ name: 'candidate_id', type: 'uuid' })
  candidateId!: string;

  @Column({ type: 'varchar', length: 20, default: 'applied' })
  stage!: ApplicationStage;

  @Column({ type: 'decimal', precision: 5, scale: 2, default: 0 })
  rating!: string;

  @Column({ length: 80, nullable: true })
  source?: string | null;

  @Column({ name: 'applied_at', type: Date })
  appliedAt!: Date;

  @Column({ name: 'decided_at', type: Date, nullable: true })
  decidedAt?: Date | null;

  @Column({ name: 'rejection_reason', type: 'text', nullable: true })
  rejectionReason?: string | null;

  @Column({ name: 'cover_note', type: 'text', nullable: true })
  coverNote?: string | null;

  @Column({ type: 'text', nullable: true })
  notes?: string | null;

  @CreateDateColumn({ name: 'created_at' })
  createdAt!: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt!: Date;
}

/** One structured interview scorecard in an application's process. */
@Entity('recruiting_interviews')
@Index(['organizationId'])
@Index(['organizationId', 'applicationId'])
export class Interview {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ name: 'organization_id', length: 100 })
  organizationId!: string;

  @Column({ name: 'application_id', type: 'uuid' })
  applicationId!: string;

  @Column({ type: 'int', default: 1 })
  round!: number;

  @Column({ type: 'varchar', length: 20, default: 'technical' })
  type!: InterviewType;

  @Column({ name: 'scheduled_at', type: Date })
  scheduledAt!: Date;

  @Column({ length: 120, nullable: true })
  interviewer?: string | null;

  @Column({ type: 'varchar', length: 20, default: 'scheduled' })
  status!: InterviewStatus;

  @Column({ type: 'decimal', precision: 5, scale: 2, nullable: true })
  score?: string | null;

  @Column({ type: 'varchar', length: 20, nullable: true })
  recommendation?: Recommendation | null;

  @Column({ type: 'text', nullable: true })
  notes?: string | null;

  @CreateDateColumn({ name: 'created_at' })
  createdAt!: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt!: Date;
}

/** A compensated offer with an auditable acceptance lifecycle. */
@Entity('recruiting_offers')
@Index(['organizationId'])
@Index(['organizationId', 'applicationId'])
@Index(['organizationId', 'status'])
export class Offer {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ name: 'organization_id', length: 100 })
  organizationId!: string;

  @Column({ name: 'application_id', type: 'uuid' })
  applicationId!: string;

  @Column({ name: 'offer_number', length: 60 })
  offerNumber!: string;

  @Column({ type: 'decimal', precision: 12, scale: 2, default: 0 })
  salary!: string;

  @Column({ length: 10, default: 'USD' })
  currency!: string;

  @Column({ name: 'joining_date', type: Date, nullable: true })
  joiningDate?: string | null;

  @Column({ type: 'varchar', length: 20, default: 'draft' })
  status!: OfferStatus;

  @Column({ name: 'sent_at', type: Date, nullable: true })
  sentAt?: Date | null;

  @Column({ name: 'responded_at', type: Date, nullable: true })
  respondedAt?: Date | null;

  @Column({ type: 'text', nullable: true })
  notes?: string | null;

  @CreateDateColumn({ name: 'created_at' })
  createdAt!: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt!: Date;
}

/** Append-only timeline shared by requisitions, candidates and applications. */
@Entity('recruiting_events')
@Index(['organizationId'])
@Index(['organizationId', 'entityType', 'entityId'])
export class RecruitingEvent {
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
