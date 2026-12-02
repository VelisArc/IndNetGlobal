import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  Index,
  CreateDateColumn,
  UpdateDateColumn,
} from 'typeorm';

export type InstanceStatus = 'started' | 'in_progress' | 'completed' | 'paused' | 'cancelled';

@Entity('onb_instances')
@Index(['organizationId'])
@Index(['organizationId', 'employee_id'])
@Index(['organizationId', 'plan_id'])
@Index(['organizationId', 'status'])
export class OnboardingInstance {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ name: 'organization_id' })
  organizationId!: string;

  @Column({ name: 'instance_code', length: 40 })
  instanceCode!: string;

  @Column({ name: 'employee_id', length: 100 })
  employeeId!: string;

  @Column({ name: 'employee_name', length: 200 })
  employeeName!: string;

  @Column({ name: 'plan_id' })
  planId!: string;

  @Column({ type: 'varchar', name: 'status', length: 30, default: 'started' })
  status!: InstanceStatus;

  @Column({ name: 'start_date', type: Date })
  startDate!: string;

  @Column({ name: 'target_completion_date', type: Date, nullable: true })
  targetCompletionDate?: string | null;

  @Column({ name: 'actual_completion_date', type: Date, nullable: true })
  actualCompletionDate?: string | null;

  @Column({ name: 'buddy_id', length: 100, nullable: true })
  buddyId?: string | null;

  @Column({ name: 'buddy_name', length: 200, nullable: true })
  buddyName?: string | null;

  @Column({ name: 'completion_pct', type: 'decimal', precision: 5, scale: 2, default: 0 })
  completionPct!: number;

  @Column({ type: 'text', nullable: true })
  notes?: string | null;

  @CreateDateColumn({ name: 'created_at' })
  createdAt!: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt!: Date;
}
