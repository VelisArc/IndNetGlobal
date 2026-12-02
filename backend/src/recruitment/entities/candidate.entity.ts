import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  Index,
  CreateDateColumn,
  UpdateDateColumn,
} from 'typeorm';

export type CandidateSource = 'career_site' | 'job_board' | 'referral' | 'agency' | 'social' | 'direct';
export type CandidateStatus = 'new' | 'screening' | 'interviewing' | 'offer' | 'hired' | 'rejected' | 'withdrawn';

@Entity('rec_candidates')
@Index(['organizationId'])
@Index(['organizationId', 'email'])
@Index(['organizationId', 'status'])
export class Candidate {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ name: 'organization_id' })
  organizationId!: string;

  @Column({ name: 'candidate_code', length: 40 })
  candidateCode!: string;

  @Column({ name: 'full_name', length: 200 })
  fullName!: string;

  @Column({ length: 200 })
  email!: string;

  @Column({ length: 40, nullable: true })
  phone?: string | null;

  @Column({ type: 'varchar', name: 'source', length: 30, default: 'direct' })
  source!: CandidateSource;

  @Column({ type: 'varchar', name: 'status', length: 30, default: 'new' })
  status!: CandidateStatus;

  @Column({ name: 'current_employer', length: 200, nullable: true })
  currentEmployer?: string | null;

  @Column({ name: 'current_designation', length: 200, nullable: true })
  currentDesignation?: string | null;

  @Column({ name: 'years_of_experience', type: 'decimal', precision: 4, scale: 1, default: 0 })
  yearsOfExperience!: number;

  @Column({ name: 'expected_salary', type: 'decimal', precision: 15, scale: 2, nullable: true })
  expectedSalary?: number | null;

  @Column({ name: 'expected_currency', length: 10, default: 'INR' })
  expectedCurrency!: string;

  @Column({ type: 'text', nullable: true })
  resume_url?: string | null;

  @Column({ type: 'text', nullable: true })
  linkedin_url?: string | null;

  @Column({ type: 'text', nullable: true })
  portfolio_url?: string | null;

  @Column({ type: 'text', nullable: true })
  notes?: string | null;

  @CreateDateColumn({ name: 'created_at' })
  createdAt!: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt!: Date;
}
