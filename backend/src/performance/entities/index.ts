import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

export type ObjectiveStatus = 'draft' | 'active' | 'completed' | 'archived' | 'cancelled';
export type ObjectiveType = 'company' | 'team' | 'individual';
export type KeyResultStatus = 'not_started' | 'in_progress' | 'achieved' | 'at_risk' | 'missed';
export type ReviewCycleStatus = 'draft' | 'open' | 'closed' | 'archived';
export type ReviewStatus = 'self_assessment' | 'manager_review' | 'hr_review' | 'finalized';
export type FeedbackType = 'peer' | 'manager' | 'self' | 'upward';
export type FeedbackVisibility = 'anonymous' | 'attributed';

/** An objective within an OKR cycle. */
@Entity('performance_objectives')
@Index(['organizationId'])
@Index(['organizationId', 'status'])
@Index(['organizationId', 'objectiveType'])
@Index(['organizationId', 'ownerId'])
export class PerformanceObjective {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ name: 'organization_id', length: 100 })
  organizationId!: string;

  @Column({ length: 40 })
  objectiveKey!: string;

  @Column({ length: 300 })
  title!: string;

  @Column({ type: 'text', nullable: true })
  description?: string | null;

  @Column({ type: 'varchar', name: 'objective_type', length: 20 })
  objectiveType!: ObjectiveType;

  @Column({ type: 'varchar', name: 'status', length: 20, default: 'draft' })
  status!: ObjectiveStatus;

  @Column({ name: 'owner_id', length: 100 })
  ownerId!: string;

  @Column({ name: 'owner_name', length: 200 })
  ownerName!: string;

  @Column({ name: 'parent_id', nullable: true })
  parentId?: string | null;

  @Column({ name: 'cycle_id', nullable: true })
  cycleId?: string | null;

  @Column({ type: 'decimal', name: 'target_value', precision: 10, scale: 2, default: 0 })
  targetValue!: number;

  @Column({ type: 'decimal', name: 'current_value', precision: 10, scale: 2, default: 0 })
  currentValue!: number;

  @Column({ type: 'int', name: 'weight', default: 100 })
  weight!: number;

  @Column({ type: Date, name: 'start_date' })
  startDate!: Date;

  @Column({ type: Date, name: 'end_date' })
  endDate!: Date;

  @Column({ type: Date, name: 'due_date', nullable: true })
  dueDate?: Date | null;

  @Column({ type: 'simple-array', name: 'tags', default: [] })
  tags!: string[];

  @Column({ type: 'timestamptz', name: 'created_at', default: () => 'CURRENT_TIMESTAMP' })
  createdAt!: Date;

  @Column({ type: 'timestamptz', name: 'updated_at', default: () => 'CURRENT_TIMESTAMP' })
  updatedAt!: Date;
}

/** A measurable key result for an objective. */
@Entity('performance_key_results')
@Index(['organizationId'])
@Index(['organizationId', 'objectiveId'])
@Index(['organizationId', 'status'])
export class PerformanceKeyResult {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ name: 'organization_id', length: 100 })
  organizationId!: string;

  @Column({ name: 'objective_id' })
  objectiveId!: string;

  @Column({ length: 300 })
  title!: string;

  @Column({ type: 'text', nullable: true })
  description?: string | null;

  @Column({ type: 'varchar', name: 'status', length: 20, default: 'not_started' })
  status!: KeyResultStatus;

  @Column({ type: 'decimal', name: 'target_value', precision: 10, scale: 2 })
  targetValue!: number;

  @Column({ type: 'decimal', name: 'current_value', precision: 10, scale: 2, default: 0 })
  currentValue!: number;

  @Column({ name: 'unit', length: 40, default: 'number' })
  unit!: string;

  @Column({ type: 'int', name: 'weight', default: 100 })
  weight!: number;

  @Column({ type: 'boolean', name: 'is_binary', default: false })
  isBinary!: boolean;

  @Column({ type: Date, name: 'due_date', nullable: true })
  dueDate?: Date | null;

  @Column({ type: 'timestamptz', name: 'created_at', default: () => 'CURRENT_TIMESTAMP' })
  createdAt!: Date;

  @Column({ type: 'timestamptz', name: 'updated_at', default: () => 'CURRENT_TIMESTAMP' })
  updatedAt!: Date;
}

/** A performance review cycle. */
@Entity('performance_review_cycles')
@Index(['organizationId'])
@Index(['organizationId', 'status'])
export class PerformanceReviewCycle {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ name: 'organization_id', length: 100 })
  organizationId!: string;

  @Column({ length: 40 })
  cycleKey!: string;

  @Column({ length: 200 })
  name!: string;

  @Column({ type: 'text', nullable: true })
  description?: string | null;

  @Column({ type: 'varchar', name: 'status', length: 20, default: 'draft' })
  status!: ReviewCycleStatus;

  @Column({ type: Date, name: 'start_date' })
  startDate!: Date;

  @Column({ type: Date, name: 'end_date' })
  endDate!: Date;

  @Column({ type: Date, name: 'self_assessment_due', nullable: true })
  selfAssessmentDue?: Date | null;

  @Column({ type: Date, name: 'manager_review_due', nullable: true })
  managerReviewDue?: Date | null;

  @Column({ type: Date, name: 'hr_review_due', nullable: true })
  hrReviewDue?: Date | null;

  @Column({ default: false })
  isDefault!: boolean;

  @Column({ type: 'timestamptz', name: 'created_at', default: () => 'CURRENT_TIMESTAMP' })
  createdAt!: Date;

  @Column({ type: 'timestamptz', name: 'updated_at', default: () => 'CURRENT_TIMESTAMP' })
  updatedAt!: Date;
}

/** A performance review for a person in a cycle. */
@Entity('performance_reviews')
@Index(['organizationId'])
@Index(['organizationId', 'reviewCycleId'])
@Index(['organizationId', 'revieweeId'])
@Index(['organizationId', 'status'])
export class PerformanceReview {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ name: 'organization_id', length: 100 })
  organizationId!: string;

  @Column({ name: 'review_cycle_id' })
  reviewCycleId!: string;

  @Column({ name: 'reviewee_id', length: 100 })
  revieweeId!: string;

  @Column({ name: 'reviewee_name', length: 200 })
  revieweeName!: string;

  @Column({ name: 'reviewer_id', length: 100, nullable: true })
  reviewerId?: string | null;

  @Column({ name: 'reviewer_name', length: 200, nullable: true })
  reviewerName?: string | null;

  @Column({ type: 'varchar', name: 'status', length: 40, default: 'self_assessment' })
  status!: ReviewStatus;

  @Column({ type: 'int', name: 'self_rating', nullable: true })
  selfRating?: number | null;

  @Column({ type: 'int', name: 'manager_rating', nullable: true })
  managerRating?: number | null;

  @Column({ type: 'int', name: 'final_rating', nullable: true })
  finalRating?: number | null;

  @Column({ type: 'text', nullable: true })
  selfComments?: string | null;

  @Column({ type: 'text', nullable: true })
  managerComments?: string | null;

  @Column({ type: 'text', nullable: true })
  hrComments?: string | null;

  @Column({ type: Date, name: 'submitted_at', nullable: true })
  submittedAt?: Date | null;

  @Column({ type: Date, name: 'finalized_at', nullable: true })
  finalizedAt?: Date | null;

  @Column({ type: 'timestamptz', name: 'created_at', default: () => 'CURRENT_TIMESTAMP' })
  createdAt!: Date;

  @Column({ type: 'timestamptz', name: 'updated_at', default: () => 'CURRENT_TIMESTAMP' })
  updatedAt!: Date;
}

/** 360-degree feedback. */
@Entity('performance_feedback')
@Index(['organizationId'])
@Index(['organizationId', 'reviewId'])
@Index(['organizationId', 'feedbackType'])
@Index(['organizationId', 'visibility'])
export class PerformanceFeedback {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ name: 'organization_id', length: 100 })
  organizationId!: string;

  @Column({ name: 'review_id' })
  reviewId!: string;

  @Column({ name: 'from_id', length: 100 })
  fromId!: string;

  @Column({ name: 'from_name', length: 200 })
  fromName!: string;

  @Column({ type: 'varchar', name: 'feedback_type', length: 20 })
  feedbackType!: FeedbackType;

  @Column({ type: 'varchar', name: 'visibility', length: 20, default: 'attributed' })
  visibility!: FeedbackVisibility;

  @Column({ type: 'int', name: 'rating', nullable: true })
  rating?: number | null;

  @Column({ type: 'text' })
  comments!: string;

  @Column({ type: 'timestamptz', name: 'created_at', default: () => 'CURRENT_TIMESTAMP' })
  createdAt!: Date;
}
