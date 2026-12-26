import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

export const TASK_STATUSES = [
  'todo',
  'in_progress',
  'blocked',
  'done',
  'cancelled',
] as const;
export const TASK_PRIORITIES = ['low', 'normal', 'high', 'critical'] as const;
export const RESOURCE_TYPES = [
  'purchase_order',
  'shipment',
  'inventory',
  'inventory_lot',
  'variant_stock',
  'stocktake',
  'inbound_plan',
  'inbound_return',
  'invoice',
  'geo_lead',
  'compliance_checklist',
  'shipment_incident',
  'dispute_case',
  'dispute_settlement',
] as const;
export type TaskStatus = (typeof TASK_STATUSES)[number];
export type TaskPriority = (typeof TASK_PRIORITIES)[number];
export type ResourceType = (typeof RESOURCE_TYPES)[number];
export interface ChecklistItem {
  id: string;
  text: string;
  done: boolean;
}

@Entity('operations_tasks')
@Index('IDX_operations_tasks_reminders', ['overdue_notified_at', 'due_at'])
@Index('IDX_operations_tasks_status_due', [
  'organization_id',
  'status',
  'due_at',
])
@Index('IDX_operations_tasks_assignee', ['organization_id', 'assignee_id'])
@Index('UQ_operations_tasks_source', ['organization_id', 'source_key'], {
  unique: true,
})
export class OperationTask {
  @PrimaryGeneratedColumn('uuid') id: string;
  @Column() organization_id: string;
  @Column('uuid') creator_id: string;
  @Column({ length: 200 }) title: string;
  @Column({ type: 'text', default: '' }) description: string;
  @Column('varchar', { length: 20, default: 'todo' }) status: TaskStatus;
  @Column('varchar', { length: 20, default: 'normal' }) priority: TaskPriority;
  @Column('uuid', { nullable: true }) assignee_id: string;
  @Column({ nullable: true }) due_at: Date;
  @Column({ nullable: true }) completed_at: Date;
  @Column({ nullable: true }) overdue_notified_at: Date;
  @Column('uuid', { nullable: true }) blocked_by_id: string;
  @Column('varchar', { length: 30, nullable: true }) resource_type: ResourceType;
  @Column('uuid', { nullable: true }) resource_id: string;
  @Column({ length: 100, nullable: true }) source_key: string;
  @Column({ type: 'simple-json', default: '[]' }) checklist: ChecklistItem[];
  @Column({ default: 1 }) version: number;
  @CreateDateColumn() created_at: Date;
  @UpdateDateColumn() updated_at: Date;
}

@Entity('operations_task_events')
@Index('IDX_operations_events_timeline', [
  'organization_id',
  'task_id',
  'created_at',
])
export class OperationTaskEvent {
  @PrimaryGeneratedColumn('uuid') id: string;
  @Column() organization_id: string;
  @Column('uuid') task_id: string;
  @Column('uuid') actor_id: string;
  @Column({ length: 200 }) actor_name: string;
  @Column({ length: 30 }) kind: string;
  @Column({ type: 'text' }) message: string;
  @Column({ type: 'simple-json', nullable: true }) changes: Record<
    string,
    unknown
  >;
  @CreateDateColumn() created_at: Date;
}
