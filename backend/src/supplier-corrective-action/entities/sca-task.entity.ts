import {
  Check,
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

export const SCA_TASK_STATUSES = [
  'pending',
  'in_progress',
  'complete',
  'late',
] as const;
export type ScaTaskStatus = (typeof SCA_TASK_STATUSES)[number];

/** 8D milestone a task belongs to; D3 maps to the containment record. */
export const SCA_MILESTONES = [
  'D1',
  'D2',
  'D3',
  'D4',
  'D5',
  'D6',
  'D7',
  'D8',
] as const;
export type ScaMilestone = (typeof SCA_MILESTONES)[number];

/** One assignable 8D milestone task inside a corrective action request. */
@Entity('sq_sca_tasks')
@Check(
  'CHK_sq_task_status',
  "status IN ('pending','in_progress','complete','late')",
)
@Check(
  'CHK_sq_task_milestone',
  "milestone IN ('D1','D2','D3','D4','D5','D6','D7','D8')",
)
@Index('IDX_sq_task_org_scar', ['organization_id', 'scar_id', 'sort_order'])
@Index('IDX_sq_task_org_status', ['organization_id', 'status', 'due_date'])
@Index('IDX_sq_task_org_owner', ['organization_id', 'assigned_to', 'status'])
export class ScaTask {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @Column({ length: 40 })
  task_number: string;

  @Column('uuid')
  scar_id: string;

  @Column('uuid')
  ncr_id: string;

  @Column({ type: 'varchar', length: 4 })
  milestone: ScaMilestone;

  @Column({ length: 240, default: '' })
  title: string;

  @Column({ type: 'text', default: '' })
  description: string;

  @Column('uuid', { nullable: true })
  assigned_to: string | null;

  @Column({ length: 200, default: '' })
  assigned_name: string;

  @Column({ type: Date })
  due_date: string;

  @Column({ type: 'varchar', length: 16, default: 'pending' })
  status: ScaTaskStatus;

  @Column({ type: 'integer', default: 0 })
  sort_order: number;

  @Column({ type: Date, nullable: true })
  completed_date: string | null;

  @Column({ type: 'text', default: '' })
  completion_notes: string;

  @Column('uuid', { nullable: true })
  created_by: string | null;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}
