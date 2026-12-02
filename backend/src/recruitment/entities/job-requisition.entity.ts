import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  Index,
  CreateDateColumn,
  UpdateDateColumn,
} from 'typeorm';

export type RequisitionStatus = 'draft' | 'open' | 'on_hold' | 'closed' | 'filled';
export type EmploymentType = 'full_time' | 'part_time' | 'contract' | 'intern';
export type ExperienceLevel = 'intern' | 'associate' | 'mid' | 'senior' | 'lead' | 'executive';

@Entity('rec_job_requisitions')
@Index(['organizationId'])
@Index(['organizationId', 'requisition_code'], { unique: true })
@Index(['organizationId', 'status'])
export class JobRequisition {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ name: 'organization_id' })
  organizationId!: string;

  @Column({ name: 'requisition_code', length: 40 })
  requisitionCode!: string;

  @Column({ name: 'title', length: 200 })
  title!: string;

  @Column({ name: 'department', length: 120, nullable: true })
  department?: string | null;

  @Column({ name: 'hiring_manager_id', length: 100, nullable: true })
  hiringManagerId?: string | null;

  @Column({ type: 'varchar', name: 'employment_type', length: 30, default: 'full_time' })
  employmentType!: EmploymentType;

  @Column({ type: 'varchar', name: 'experience_level', length: 30, default: 'mid' })
  experienceLevel!: ExperienceLevel;

  @Column({ type: 'text', nullable: true })
  description?: string | null;

  @Column({ type: 'text', nullable: true })
  requirements?: string | null;

  @Column({ type: 'text', nullable: true })
  responsibilities?: string | null;

  @Column({ name: 'salary_min', type: 'decimal', precision: 15, scale: 2, nullable: true })
  salaryMin?: number | null;

  @Column({ name: 'salary_max', type: 'decimal', precision: 15, scale: 2, nullable: true })
  salaryMax?: number | null;

  @Column({ name: 'salary_currency', length: 10, default: 'INR' })
  salaryCurrency!: string;

  @Column({ name: 'openings_count', default: 1 })
  openingsCount!: number;

  @Column({ type: 'varchar', length: 30, default: 'draft' })
  status!: RequisitionStatus;

  @Column({ name: 'target_start_date', type: Date, nullable: true })
  targetStartDate?: string | null;

  @Column({ name: 'published_at', nullable: true })
  publishedAt?: Date | null;

  @Column({ name: 'closed_at', nullable: true })
  closedAt?: Date | null;

  @Column({ type: 'text', nullable: true })
  notes?: string | null;

  @CreateDateColumn({ name: 'created_at' })
  createdAt!: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt!: Date;
}
