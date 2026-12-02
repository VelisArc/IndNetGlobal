import {
  Check,
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

export const RECALL_TASK_ACTIONS = [
  'quarantine_stock',
  'customer_notify',
  'supplier_notify',
  'inspect_stock',
  'rework',
  'destroy',
  'document',
] as const;
export type RecallTaskAction = (typeof RECALL_TASK_ACTIONS)[number];

export const RECALL_TASK_STATUSES = [
  'pending',
  'in_progress',
  'blocked',
  'done',
  'cancelled',
] as const;
export type RecallTaskStatus = (typeof RECALL_TASK_STATUSES)[number];

@Entity('recall_task')
@Check(
  'CHK_recall_task_action_type',
  "action_type IN ('quarantine_stock','customer_notify','supplier_notify','inspect_stock','rework','destroy','document')",
)
@Check(
  'CHK_recall_task_status',
  "status IN ('pending','in_progress','blocked','done','cancelled')",
)
@Index('UQ_recall_task_number', ['organization_id', 'task_number'], {
  unique: true,
})
@Index('IDX_recall_task_org_case', ['organization_id', 'case_id', 'status'])
export class RecallTask {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @Column('uuid')
  case_id: string;

  @Column({ length: 40 })
  task_number: string;

  @Column({ type: 'varchar', length: 24 })
  action_type: RecallTaskAction;

  @Column({ length: 240 })
  title: string;

  @Column('uuid', { nullable: true })
  assignee_user_id: string | null;

  @Column({ type: Date, nullable: true })
  due_date: string | null;

  @Column({ type: 'varchar', length: 16, default: 'pending' })
  status: RecallTaskStatus;

  @Column({ type: 'text', default: '' })
  result_notes: string;

  @Column({ nullable: true })
  completed_at: Date | null;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}
