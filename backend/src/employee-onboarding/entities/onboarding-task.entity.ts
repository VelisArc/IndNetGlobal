import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  Index,
  CreateDateColumn,
  UpdateDateColumn,
} from 'typeorm';
import type { TaskCategory } from './onboarding-plan.entity';

export type TaskStatus = 'pending' | 'in_progress' | 'completed' | 'skipped' | 'blocked';

@Entity('onb_tasks')
@Index(['organizationId'])
@Index(['organizationId', 'planId'])
@Index(['organizationId', 'status'])
export class OnboardingTask {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ name: 'organization_id' })
  organizationId!: string;

  @Column({ name: 'task_code', length: 40 })
  taskCode!: string;

  @Column({ name: 'plan_id' })
  planId!: string;

  @Column({ name: 'title', length: 200 })
  title!: string;

  @Column({ type: 'text', nullable: true })
  description?: string | null;

  @Column({ type: 'varchar', name: 'category', length: 40, default: 'documentation' })
  category!: TaskCategory;

  @Column({ type: 'varchar', name: 'status', length: 30, default: 'pending' })
  status!: TaskStatus;

  @Column({ name: 'assignee_id', length: 100, nullable: true })
  assigneeId?: string | null;

  @Column({ name: 'assignee_name', length: 200, nullable: true })
  assigneeName?: string | null;

  @Column({ name: 'due_date', type: Date, nullable: true })
  dueDate?: string | null;

  @Column({ name: 'completed_at', nullable: true })
  completedAt?: Date | null;

  @Column({ name: 'completed_by', length: 100, nullable: true })
  completedBy?: string | null;

  @Column({ name: 'order_index', default: 0 })
  orderIndex!: number;

  @Column({ type: 'text', nullable: true })
  notes?: string | null;

  @CreateDateColumn({ name: 'created_at' })
  createdAt!: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt!: Date;
}
