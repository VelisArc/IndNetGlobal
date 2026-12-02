import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  Index,
  CreateDateColumn,
  UpdateDateColumn,
} from 'typeorm';

export type ReviewType = 'self' | 'manager' | 'peer' | 'subordinate';
export type ReviewStatus = 'draft' | 'submitted' | 'finalized';

@Entity('pm_reviews')
@Index(['organizationId'])
@Index(['organizationId', 'employee_id'])
@Index(['organizationId', 'cycle_id'])
@Index(['organizationId', 'review_type'])
@Index(['organizationId', 'status'])
export class Review {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ name: 'organization_id' })
  organizationId!: string;

  @Column({ name: 'review_code', length: 40 })
  reviewCode!: string;

  @Column({ name: 'cycle_id' })
  cycleId!: string;

  @Column({ name: 'employee_id', length: 100 })
  employeeId!: string;

  @Column({ name: 'employee_name', length: 200 })
  employeeName!: string;

  @Column({ name: 'reviewer_id', length: 100 })
  reviewerId!: string;

  @Column({ name: 'reviewer_name', length: 200 })
  reviewerName!: string;

  @Column({ type: 'varchar', name: 'review_type', length: 30, default: 'self' })
  reviewType!: ReviewType;

  @Column({ type: 'varchar', name: 'status', length: 30, default: 'draft' })
  status!: ReviewStatus;

  @Column({ name: 'goal_score', type: 'decimal', precision: 4, scale: 2, default: 0 })
  goalScore!: number;

  @Column({ name: 'competency_score', type: 'decimal', precision: 4, scale: 2, default: 0 })
  competencyScore!: number;

  @Column({ name: 'values_score', type: 'decimal', precision: 4, scale: 2, default: 0 })
  valuesScore!: number;

  @Column({ name: 'overall_score', type: 'decimal', precision: 4, scale: 2, default: 0 })
  overallScore!: number;

  @Column({ name: 'overall_rating', type: 'decimal', precision: 3, scale: 1, nullable: true })
  overallRating?: number | null;

  @Column({ type: 'text', nullable: true })
  strengths?: string | null;

  @Column({ type: 'text', nullable: true })
  improvements?: string | null;

  @Column({ type: 'text', nullable: true })
  development_plan?: string | null;

  @Column({ type: 'text', nullable: true })
  comments?: string | null;

  @Column({ name: 'submitted_at', nullable: true })
  submittedAt?: Date | null;

  @Column({ name: 'finalized_at', nullable: true })
  finalizedAt?: Date | null;

  @Column({ name: 'finalized_by', length: 100, nullable: true })
  finalizedBy?: string | null;

  @CreateDateColumn({ name: 'created_at' })
  createdAt!: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt!: Date;
}
