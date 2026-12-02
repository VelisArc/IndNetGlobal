import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  Index,
  CreateDateColumn,
  UpdateDateColumn,
} from 'typeorm';

export type InterviewRound = 'screening' | 'technical' | 'managerial' | 'hr' | 'final';
export type InterviewStatus = 'scheduled' | 'completed' | 'cancelled' | 'no_show';
export type InterviewVerdict = 'strong_hire' | 'hire' | 'no_hire' | 'strong_no_hire';

@Entity('rec_interviews')
@Index(['organizationId'])
@Index(['organizationId', 'application_id'])
@Index(['organizationId', 'status'])
@Index(['organizationId', 'scheduled_at'])
export class Interview {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ name: 'organization_id' })
  organizationId!: string;

  @Column({ name: 'interview_code', length: 40 })
  interviewCode!: string;

  @Column({ name: 'application_id' })
  applicationId!: string;

  @Column({ name: 'requisition_id' })
  requisitionId!: string;

  @Column({ name: 'candidate_id' })
  candidateId!: string;

  @Column({ type: 'varchar', name: 'round', length: 30, default: 'screening' })
  round!: InterviewRound;

  @Column({ type: 'varchar', name: 'status', length: 30, default: 'scheduled' })
  status!: InterviewStatus;

  @Column({ name: 'interviewer_id', length: 100 })
  interviewerId!: string;

  @Column({ name: 'interviewer_name', length: 200 })
  interviewerName!: string;

  @Column({ name: 'scheduled_at', type: 'timestamptz' })
  scheduledAt!: Date;

  @Column({ name: 'duration_minutes', default: 45 })
  durationMinutes!: number;

  @Column({ name: 'mode', length: 30, default: 'video' })
  mode!: string;

  @Column({ name: 'location_or_link', length: 300, nullable: true })
  locationOrLink?: string | null;

  @Column({ name: 'feedback_submitted', default: false })
  feedbackSubmitted!: boolean;

  @Column({ type: 'varchar', name: 'verdict', length: 30, nullable: true })
  verdict?: InterviewVerdict | null;

  @Column({ name: 'overall_score', type: 'decimal', precision: 4, scale: 2, nullable: true })
  overallScore?: number | null;

  @Column({ type: 'text', nullable: true })
  feedback_summary?: string | null;

  @Column({ type: 'text', nullable: true })
  strengths?: string | null;

  @Column({ type: 'text', nullable: true })
  concerns?: string | null;

  @Column({ type: 'text', nullable: true })
  recommendation?: string | null;

  @Column({ name: 'submitted_by', length: 100, nullable: true })
  submittedBy?: string | null;

  @Column({ name: 'submitted_at', nullable: true })
  submittedAt?: Date | null;

  @CreateDateColumn({ name: 'created_at' })
  createdAt!: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt!: Date;
}
