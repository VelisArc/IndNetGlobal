import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
} from 'typeorm';

export type ProjectStatus = 'planning' | 'active' | 'on_hold' | 'completed' | 'cancelled';
export type TaskStatus = 'todo' | 'in_progress' | 'review' | 'done' | 'blocked';
export type TaskPriority = 'low' | 'medium' | 'high' | 'critical';

@Entity('pm_projects')
@Index(['organization_id'])
@Index(['organization_id', 'status'])
export class PmProject {
  @PrimaryGeneratedColumn('uuid') id: string;

  @Column({ length: 36 }) organization_id: string;

  @Column({ length: 200 }) name: string;

  @Column({ type: 'text', nullable: true }) description: string | null;

  @Column({ type: 'varchar', length: 20, default: 'planning' }) status: ProjectStatus;

  @Column({ length: 50, nullable: true }) key: string | null;

  @Column({ length: 36, nullable: true }) owner_id: string | null;

  @Column({ type: 'simple-json', default: '[]' }) members: string[];

  @Column({ nullable: true }) start_date: Date | null;

  @Column({ nullable: true }) end_date: Date | null;

  @Column({ type: 'simple-json', default: '{}' }) metadata: Record<string, any>;

  @CreateDateColumn() created_at: Date;
  @UpdateDateColumn() updated_at: Date;
}

@Entity('pm_tasks')
@Index(['organization_id', 'project_id'])
@Index(['organization_id', 'status'])
@Index(['organization_id', 'assignee_id'])
@Index(['organization_id', 'board_column'])
export class PmTask {
  @PrimaryGeneratedColumn('uuid') id: string;

  @Column({ length: 36 }) organization_id: string;

  @Column({ length: 36 }) project_id: string;

  @Column({ length: 200 }) title: string;

  @Column({ type: 'text', nullable: true }) description: string | null;

  @Column({ type: 'varchar', length: 20, default: 'todo' }) status: TaskStatus;

  @Column({ type: 'varchar', length: 20, default: 'medium' }) priority: TaskPriority;

  @Column({ length: 50, nullable: true }) board_column: string | null;

  @Column({ type: 'int', default: 0 }) board_order: number;

  @Column({ length: 36, nullable: true }) assignee_id: string | null;

  @Column({ length: 36, nullable: true }) reporter_id: string | null;

  @Column({ nullable: true }) due_date: Date | null;

  @Column({ type: 'simple-json', default: '[]' }) tags: string[];

  @Column({ type: 'simple-json', default: '[]' }) attachments: string[];

  @Column({ type: 'simple-json', default: '{}' }) metadata: Record<string, any>;

  @CreateDateColumn() created_at: Date;
  @UpdateDateColumn() updated_at: Date;
}

@Entity('pm_sprints')
@Index(['organization_id', 'project_id'])
@Index(['organization_id', 'status'])
export class PmSprint {
  @PrimaryGeneratedColumn('uuid') id: string;

  @Column({ length: 36 }) organization_id: string;

  @Column({ length: 36 }) project_id: string;

  @Column({ length: 200 }) name: string;

  @Column({ type: 'text', nullable: true }) goal: string | null;

  @Column({ type: 'varchar', length: 20, default: 'planning' }) status: 'planning' | 'active' | 'completed' | 'cancelled';

  @Column({ nullable: true }) start_date: Date | null;

  @Column({ nullable: true }) end_date: Date | null;

  @CreateDateColumn() created_at: Date;
  @UpdateDateColumn() updated_at: Date;
}
