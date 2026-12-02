import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  Index,
  CreateDateColumn,
  UpdateDateColumn,
} from 'typeorm';

export type OffTaskStatus = 'pending' | 'completed' | 'waived';

@Entity('offb_tasks')
@Index(['organizationId'])
@Index(['organizationId', 'process_id'])
@Index(['organizationId', 'status'])
export class OffboardingTask {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ name: 'organization_id' })
  organizationId!: string;

  @Column({ name: 'task_code', length: 40 })
  taskCode!: string;

  @Column({ name: 'process_id' })
  processId!: string;

  @Column({ name: 'title', length: 200 })
  title!: string;

  @Column({ type: 'text', nullable: true })
  description?: string | null;

  @Column({ type: 'varchar', name: 'category', length: 40 })
  category!: string;

  @Column({ type: 'varchar', name: 'status', length: 30, default: 'pending' })
  status!: OffTaskStatus;

  @Column({ name: 'assignee_id', length: 100, nullable: true })
  assigneeId?: string | null;

  @Column({ name: 'assignee_name', length: 200, nullable: true })
  assigneeName?: string | null;

  @Column({ name: 'due_date', type: Date, nullable: true })
  dueDate?: string | null;

  @Column({ name: 'completed_at', type: Date, nullable: true })
  completedAt?: string | null;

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
