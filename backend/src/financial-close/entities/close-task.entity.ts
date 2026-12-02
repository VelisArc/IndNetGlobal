import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

export type CloseTaskStatus = 'pending' | 'in_progress' | 'done' | 'blocked';

/** A close checklist task within a period. */
@Entity('close_tasks')
@Index(['organizationId'])
@Index(['organizationId', 'periodId'])
@Index(['organizationId', 'status'])
export class CloseTask {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ name: 'organization_id', length: 100 })
  organizationId!: string;

  @Column({ name: 'period_id', type: 'uuid' })
  periodId!: string;

  @Column({ length: 200 })
  name!: string;

  @Column({ length: 80 })
  category!: string; // e.g. 'gl', 'ar', 'ap', 'inventory', 'tax'

  @Column({ type: 'varchar', length: 20, default: 'pending' })
  status!: CloseTaskStatus;

  @Column({ name: 'assignee_id', length: 100, nullable: true })
  assigneeId?: string | null;

  @Column({ name: 'due_date', type: Date, nullable: true })
  dueDate?: string | null;

  @Column({ name: 'completed_at', type: Date, nullable: true })
  completedAt?: Date | null;

  @Column({ type: 'text', nullable: true })
  evidence?: string | null;

  @CreateDateColumn({ name: 'created_at' })
  createdAt!: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt!: Date;
}
