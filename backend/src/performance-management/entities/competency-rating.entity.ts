import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  Index,
  CreateDateColumn,
  UpdateDateColumn,
} from 'typeorm';

@Entity('pm_competency_ratings')
@Index(['organizationId'])
@Index(['organizationId', 'employee_id'])
@Index(['organizationId', 'cycle_id'])
@Index(['organizationId', 'competency_id'])
export class CompetencyRating {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ name: 'organization_id' })
  organizationId!: string;

  @Column({ name: 'employee_id', length: 100 })
  employeeId!: string;

  @Column({ name: 'cycle_id' })
  cycleId!: string;

  @Column({ name: 'competency_id' })
  competencyId!: string;

  @Column({ name: 'review_id', length: 100, nullable: true })
  reviewId?: string | null;

  @Column({ name: 'rating', type: 'decimal', precision: 3, scale: 1 })
  rating!: number;

  @Column({ type: 'text', nullable: true })
  comments?: string | null;

  @Column({ name: 'evidence', type: 'text', nullable: true })
  evidence?: string | null;

  @Column({ name: 'assessed_by', length: 100, nullable: true })
  assessedBy?: string | null;

  @Column({ name: 'assessed_at', type: 'timestamptz', default: () => 'CURRENT_TIMESTAMP' })
  assessedAt!: Date;

  @CreateDateColumn({ name: 'created_at' })
  createdAt!: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt!: Date;
}
