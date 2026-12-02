import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  Index,
  CreateDateColumn,
  UpdateDateColumn,
} from 'typeorm';

export type GoalStatus = 'draft' | 'active' | 'achieved' | 'not_achieved' | 'paused' | 'cancelled';
export type GoalType = 'individual' | 'team' | 'department' | 'company';

@Entity('pm_goals')
@Index(['organizationId'])
@Index(['organizationId', 'employee_id'])
@Index(['organizationId', 'cycle_id'])
@Index(['organizationId', 'status'])
export class Goal {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ name: 'organization_id' })
  organizationId!: string;

  @Column({ name: 'goal_code', length: 40 })
  goalCode!: string;

  @Column({ name: 'employee_id', length: 100 })
  employeeId!: string;

  @Column({ name: 'employee_name', length: 200 })
  employeeName!: string;

  @Column({ name: 'cycle_id' })
  cycleId!: string;

  @Column({ name: 'title', length: 200 })
  title!: string;

  @Column({ type: 'text', nullable: true })
  description?: string | null;

  @Column({ type: 'varchar', name: 'goal_type', length: 30, default: 'individual' })
  goalType!: GoalType;

  @Column({ name: 'parent_goal_id', length: 100, nullable: true })
  parentGoalId?: string | null;

  @Column({ type: 'varchar', name: 'status', length: 30, default: 'draft' })
  status!: GoalStatus;

  @Column({ name: 'target_value', type: 'decimal', precision: 15, scale: 2, nullable: true })
  targetValue?: number | null;

  @Column({ name: 'current_value', type: 'decimal', precision: 15, scale: 2, default: 0 })
  currentValue!: number;

  @Column({ name: 'unit', length: 40, default: 'number' })
  unit!: string;

  @Column({ name: 'start_date', type: Date })
  startDate!: string;

  @Column({ name: 'end_date', type: Date })
  endDate!: string;

  @Column({ name: 'weight_pct', type: 'decimal', precision: 5, scale: 2, default: 100 })
  weightPct!: number;

  @Column({ type: 'text', nullable: true })
  notes?: string | null;

  @CreateDateColumn({ name: 'created_at' })
  createdAt!: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt!: Date;
}
