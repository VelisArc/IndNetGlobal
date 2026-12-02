import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  Index,
  CreateDateColumn,
  UpdateDateColumn,
} from 'typeorm';

export type CycleStatus = 'draft' | 'active' | 'closed' | 'archived';
export type CycleFrequency = 'quarterly' | 'half_yearly' | 'annual';

@Entity('pm_review_cycles')
@Index(['organizationId'])
@Index(['organizationId', 'status'])
export class ReviewCycle {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ name: 'organization_id' })
  organizationId!: string;

  @Column({ name: 'cycle_code', length: 40 })
  cycleCode!: string;

  @Column({ name: 'name', length: 200 })
  name!: string;

  @Column({ type: 'varchar', name: 'frequency', length: 30, default: 'quarterly' })
  frequency!: CycleFrequency;

  @Column({ name: 'start_date', type: Date })
  startDate!: string;

  @Column({ name: 'end_date', type: Date })
  endDate!: string;

  @Column({ name: 'self_review_deadline', type: Date, nullable: true })
  selfReviewDeadline?: string | null;

  @Column({ name: 'manager_review_deadline', type: Date, nullable: true })
  managerReviewDeadline?: string | null;

  @Column({ type: 'varchar', name: 'status', length: 30, default: 'draft' })
  status!: CycleStatus;

  @Column({ name: 'goal_weight_pct', type: 'decimal', precision: 5, scale: 2, default: 50 })
  goalWeightPct!: number;

  @Column({ name: 'competency_weight_pct', type: 'decimal', precision: 5, scale: 2, default: 30 })
  competencyWeightPct!: number;

  @Column({ name: 'values_weight_pct', type: 'decimal', precision: 5, scale: 2, default: 20 })
  valuesWeightPct!: number;

  @Column({ name: 'min_rating', type: 'decimal', precision: 3, scale: 1, default: 1 })
  minRating!: number;

  @Column({ name: 'max_rating', type: 'decimal', precision: 3, scale: 1, default: 5 })
  maxRating!: number;

  @Column({ type: 'text', nullable: true })
  notes?: string | null;

  @CreateDateColumn({ name: 'created_at' })
  createdAt!: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt!: Date;
}
