import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

export type JobStatus = 'draft' | 'open' | 'paused' | 'closed' | 'filled';
export type JobType = 'full_time' | 'part_time' | 'contract' | 'internship' | 'freelance';
export type CandidateStatus = 'applied' | 'screening' | 'interviewing' | 'offer' | 'hired' | 'rejected' | 'withdrawn';
export type ApplicationStatus = 'submitted' | 'under_review' | 'shortlisted' | 'interviewing' | 'offered' | 'hired' | 'rejected';
export type InterviewStage = 'phone_screen' | 'technical' | 'manager' | 'final' | 'offer_discussion';
export type InterviewOutcome = 'pass' | 'fail' | 'hold' | 'pending';

/** A job opening - the requisition that drives recruiting. */
@Entity('recruitment_jobs')
@Index(['organizationId'])
@Index(['organizationId', 'status'])
@Index(['organizationId', 'jobNumber'], { unique: true })
export class RecruitmentJob {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ name: 'organization_id', length: 100 })
  organizationId!: string;

  @Column({ length: 40 })
  jobNumber!: string;

  @Column({ length: 200 })
  title!: string;

  @Column({ type: 'text', nullable: true })
  description?: string | null;

  @Column({ type: 'text', nullable: true })
  requirements?: string | null;

  @Column({ type: 'text', nullable: true })
  responsibilities?: string | null;

  @Column({ type: 'varchar', name: 'job_type', length: 40, default: 'full_time' })
  jobType!: JobType;

  @Column({ type: 'varchar', name: 'employment_type', length: 40, nullable: true })
  employmentType?: string | null;

  @Column({ name: 'department', length: 100, nullable: true })
  department?: string | null;

  @Column({ name: 'location', length: 200, nullable: true })
  location?: string | null;

  @Column({ name: 'remote_policy', length: 40, nullable: true })
  remotePolicy?: string | null;

  @Column({ type: 'decimal', name: 'salary_min', precision: 12, scale: 2, nullable: true })
  salaryMin?: number | null;

  @Column({ type: 'decimal', name: 'salary_max', precision: 12, scale: 2, nullable: true })
  salaryMax?: number | null;

  @Column({ name: 'currency_code', length: 8, default: 'INR' })
  currencyCode!: string;

  @Column({ type: 'varchar', name: 'status', length: 20, default: 'draft' })
  status!: JobStatus;

  @Column({ name: 'hiring_manager_id', length: 100, nullable: true })
  hiringManagerId?: string | null;

  @Column({ name: 'recruiter_id', length: 100, nullable: true })
  recruiterId?: string | null;

  @Column({ name: 'openings_count', default: 1 })
  openingsCount!: number;

  @Column({ name: 'openings_filled', default: 0 })
  openingsFilled!: number;

  @Column({ type: Date, name: 'open_date', nullable: true })
  openDate?: Date | null;

  @Column({ type: Date, name: 'close_date', nullable: true })
  closeDate?: Date | null;

  @Column({ type: 'timestamptz', name: 'created_at', default: () => 'CURRENT_TIMESTAMP' })
  createdAt!: Date;

  @Column({ type: 'timestamptz', name: 'updated_at', default: () => 'CURRENT_TIMESTAMP' })
  updatedAt!: Date;
}

/** A candidate in the talent pool. */
@Entity('recruitment_candidates')
@Index(['organizationId'])
@Index(['organizationId', 'email'])
@Index(['organizationId', 'status'])
export class RecruitmentCandidate {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ name: 'organization_id', length: 100 })
  organizationId!: string;

  @Column({ length: 200 })
  fullName!: string;

  @Column({ length: 320 })
  email!: string;

  @Column({ length: 50, nullable: true })
  phone?: string | null;

  @Column({ type: 'text', nullable: true })
  headline?: string | null;

  @Column({ type: 'text', nullable: true })
  summary?: string | null;

  @Column({ type: 'text', nullable: true })
  resumeUrl?: string | null;

  @Column({ type: 'text', nullable: true })
  linkedinUrl?: string | null;

  @Column({ name: 'current_employer', length: 200, nullable: true })
  currentEmployer?: string | null;

  @Column({ name: 'current_title', length: 200, nullable: true })
  currentTitle?: string | null;

  @Column({ name: 'years_experience', type: 'decimal', precision: 4, scale: 1, default: 0 })
  yearsExperience!: number;

  @Column({ name: 'notice_period_days', default: 0 })
  noticePeriodDays!: number;

  @Column({ name: 'expected_ctc', type: 'decimal', precision: 12, scale: 2, nullable: true })
  expectedCtc?: number | null;

  @Column({ name: 'current_ctc', type: 'decimal', precision: 12, scale: 2, nullable: true })
  currentCtc?: number | null;

  @Column({ name: 'currency_code', length: 8, default: 'INR' })
  currencyCode!: string;

  @Column({ type: 'varchar', name: 'status', length: 40, default: 'applied' })
  status!: CandidateStatus;

  @Column({ type: 'simple-array', name: 'skills', default: [] })
  skills!: string[];

  @Column({ name: 'source', length: 80, nullable: true })
  source?: string | null;

  @Column({ name: 'referred_by', length: 200, nullable: true })
  referredBy?: string | null;

  @Column({ type: 'timestamptz', name: 'created_at', default: () => 'CURRENT_TIMESTAMP' })
  createdAt!: Date;

  @Column({ type: 'timestamptz', name: 'updated_at', default: () => 'CURRENT_TIMESTAMP' })
  updatedAt!: Date;
}

/** A candidate's application to a specific job. */
@Entity('recruitment_applications')
@Index(['organizationId'])
@Index(['organizationId', 'jobId'])
@Index(['organizationId', 'candidateId'])
@Index(['organizationId', 'status'])
export class RecruitmentApplication {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ name: 'organization_id', length: 100 })
  organizationId!: string;

  @Column({ length: 40 })
  applicationNumber!: string;

  @Column({ name: 'job_id' })
  jobId!: string;

  @Column({ name: 'candidate_id' })
  candidateId!: string;

  @Column({ type: 'varchar', name: 'status', length: 40, default: 'submitted' })
  status!: ApplicationStatus;

  @Column({ type: 'text', nullable: true })
  coverLetter?: string | null;

  @Column({ type: 'text', nullable: true })
  resumeUrl?: string | null;

  @Column({ name: 'applied_at', type: 'timestamptz', default: () => 'CURRENT_TIMESTAMP' })
  appliedAt!: Date;

  @Column({ name: 'screened_at', type: 'timestamptz', nullable: true })
  screenedAt?: Date | null;

  @Column({ name: 'screened_by', length: 100, nullable: true })
  screenedBy?: string | null;

  @Column({ type: 'text', nullable: true })
  screeningNotes?: string | null;

  @Column({ name: 'match_score', type: 'decimal', precision: 5, scale: 2, nullable: true })
  matchScore?: number | null;

  @Column({ type: 'timestamptz', name: 'created_at', default: () => 'CURRENT_TIMESTAMP' })
  createdAt!: Date;

  @Column({ type: 'timestamptz', name: 'updated_at', default: () => 'CURRENT_TIMESTAMP' })
  updatedAt!: Date;
}

/** An interview scheduled for an application. */
@Entity('recruitment_interviews')
@Index(['organizationId'])
@Index(['organizationId', 'applicationId'])
@Index(['organizationId', 'stage'])
export class RecruitmentInterview {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ name: 'organization_id', length: 100 })
  organizationId!: string;

  @Column({ name: 'application_id' })
  applicationId!: string;

  @Column({ name: 'candidate_id' })
  candidateId!: string;

  @Column({ name: 'job_id' })
  jobId!: string;

  @Column({ type: 'varchar', name: 'stage', length: 40 })
  stage!: InterviewStage;

  @Column({ type: 'timestamptz', name: 'scheduled_at' })
  scheduledAt!: Date;

  @Column({ name: 'duration_minutes', default: 30 })
  durationMinutes!: number;

  @Column({ name: 'interviewer_id', length: 100 })
  interviewerId!: string;

  @Column({ name: 'interviewer_name', length: 200 })
  interviewerName!: string;

  @Column({ name: 'location', length: 200, nullable: true })
  location?: string | null;

  @Column({ name: 'meeting_url', length: 500, nullable: true })
  meetingUrl?: string | null;

  @Column({ type: 'text', nullable: true })
  agenda?: string | null;

  @Column({ type: 'varchar', name: 'outcome', length: 20, nullable: true })
  outcome?: InterviewOutcome | null;

  @Column({ type: 'text', nullable: true })
  feedback?: string | null;

  @Column({ name: 'recommendation', length: 40, nullable: true })
  recommendation?: string | null;

  @Column({ type: 'timestamptz', name: 'created_at', default: () => 'CURRENT_TIMESTAMP' })
  createdAt!: Date;

  @Column({ type: 'timestamptz', name: 'updated_at', default: () => 'CURRENT_TIMESTAMP' })
  updatedAt!: Date;
}

/** A job offer extended to a candidate. */
@Entity('recruitment_offers')
@Index(['organizationId'])
@Index(['organizationId', 'applicationId'])
@Index(['organizationId', 'status'])
export class RecruitmentOffer {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ name: 'organization_id', length: 100 })
  organizationId!: string;

  @Column({ length: 40 })
  offerNumber!: string;

  @Column({ name: 'application_id' })
  applicationId!: string;

  @Column({ name: 'candidate_id' })
  candidateId!: string;

  @Column({ name: 'job_id' })
  jobId!: string;

  @Column({ type: 'decimal', name: 'offered_ctc', precision: 12, scale: 2 })
  offeredCtc!: number;

  @Column({ name: 'currency_code', length: 8, default: 'INR' })
  currencyCode!: string;

  @Column({ name: 'variable_pay', type: 'decimal', precision: 12, scale: 2, default: 0 })
  variablePay!: number;

  @Column({ name: 'signing_bonus', type: 'decimal', precision: 12, scale: 2, default: 0 })
  signingBonus!: number;

  @Column({ type: Date, name: 'start_date' })
  startDate!: Date;

  @Column({ name: 'offer_date', type: 'timestamptz', default: () => 'CURRENT_TIMESTAMP' })
  offerDate!: Date;

  @Column({ type: Date, name: 'expiry_date' })
  expiryDate!: Date;

  @Column({ type: 'varchar', name: 'status', length: 40, default: 'draft' })
  status!: 'draft' | 'sent' | 'accepted' | 'rejected' | 'withdrawn' | 'expired';

  @Column({ type: 'text', nullable: true })
  terms?: string | null;

  @Column({ name: 'extended_by', length: 100, nullable: true })
  extendedBy?: string | null;

  @Column({ name: 'responded_at', type: 'timestamptz', nullable: true })
  respondedAt?: Date | null;

  @Column({ name: 'response_note', type: 'text', nullable: true })
  responseNote?: string | null;

  @Column({ type: 'timestamptz', name: 'created_at', default: () => 'CURRENT_TIMESTAMP' })
  createdAt!: Date;

  @Column({ type: 'timestamptz', name: 'updated_at', default: () => 'CURRENT_TIMESTAMP' })
  updatedAt!: Date;
}
