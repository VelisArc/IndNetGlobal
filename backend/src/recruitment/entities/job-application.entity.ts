import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  Index,
  CreateDateColumn,
  UpdateDateColumn,
} from 'typeorm';

export type ApplicationStatus = 'applied' | 'screened' | 'shortlisted' | 'interviewing' | 'offered' | 'hired' | 'rejected' | 'withdrawn';

@Entity('rec_job_applications')
@Index(['organizationId'])
@Index(['organizationId', 'requisition_id'])
@Index(['organizationId', 'candidate_id'])
@Index(['organizationId', 'status'])
export class JobApplication {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ name: 'organization_id' })
  organizationId!: string;

  @Column({ name: 'application_code', length: 40 })
  applicationCode!: string;

  @Column({ name: 'requisition_id' })
  requisitionId!: string;

  @Column({ name: 'candidate_id' })
  candidateId!: string;

  @Column({ type: 'varchar', length: 30, default: 'applied' })
  status!: ApplicationStatus;

  @Column({ name: 'applied_at', type: 'timestamptz', default: () => 'CURRENT_TIMESTAMP' })
  appliedAt!: Date;

  @Column({ name: 'source_channel', length: 100, nullable: true })
  sourceChannel?: string | null;

  @Column({ name: 'referrer_id', length: 100, nullable: true })
  referrerId?: string | null;

  @Column({ type: 'text', nullable: true })
  cover_letter?: string | null;

  @Column({ type: 'text', nullable: true })
  screening_notes?: string | null;

  @Column({ name: 'screened_by', length: 100, nullable: true })
  screenedBy?: string | null;

  @Column({ name: 'screened_at', nullable: true })
  screenedAt?: Date | null;

  @Column({ name: 'current_ctc', type: 'decimal', precision: 15, scale: 2, nullable: true })
  currentCtc?: number | null;

  @Column({ name: 'current_ctc_currency', length: 10, default: 'INR' })
  currentCtcCurrency!: string;

  @Column({ name: 'notice_period_days', default: 0 })
  noticePeriodDays!: number;

  @Column({ type: 'text', nullable: true })
  rejection_reason?: string | null;

  @CreateDateColumn({ name: 'created_at' })
  createdAt!: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt!: Date;
}
