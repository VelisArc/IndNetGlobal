import {
  Check,
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

export const WORK_ORDER_TYPES = [
  'preventive',
  'corrective',
  'calibration',
  'inspection',
  'breakdown',
] as const;
export type WorkOrderType = (typeof WORK_ORDER_TYPES)[number];

export const WORK_ORDER_STATUSES = [
  'open',
  'scheduled',
  'in_progress',
  'completed',
  'deferred',
  'cancelled',
] as const;
export type WorkOrderStatus = (typeof WORK_ORDER_STATUSES)[number];

export const WORK_ORDER_PRIORITIES = [
  'low',
  'medium',
  'high',
  'emergency',
] as const;
export type WorkOrderPriority = (typeof WORK_ORDER_PRIORITIES)[number];

export const WORK_ORDER_TERMINAL_STATUSES = ['completed', 'cancelled'] as const;

/**
 * Explicit state machine for a work order. Terminal states are never reopened;
 * every other transition below is allowed exactly once it is listed here;
 */
export const WORK_ORDER_TRANSITIONS: Record<
  WorkOrderStatus,
  WorkOrderStatus[]
> = {
  open: ['scheduled', 'in_progress', 'deferred', 'cancelled', 'completed'],
  scheduled: ['in_progress', 'deferred', 'cancelled', 'completed'],
  in_progress: ['completed', 'deferred', 'cancelled'],
  completed: [],
  deferred: ['scheduled', 'in_progress', 'cancelled', 'completed'],
  cancelled: [],
};

export interface WorkOrderChecklistResult {
  task: string;
  passed: boolean;
  notes: string;
}

/**
 * One maintenance job against an asset. `work_order_number` is generated
 * server-side and unique per organisation; breakdown work orders drive the
 * reliability metrics (MTBF / MTTR / availability);
 */
@Entity('asset_work_orders')
@Check(
  'CHK_asset_wo_type',
  "work_type IN ('preventive','corrective','calibration','inspection','breakdown')",
)
@Check(
  'CHK_asset_wo_status',
  "status IN ('open','scheduled','in_progress','completed','deferred','cancelled')",
)
@Check(
  'CHK_asset_wo_priority',
  "priority IN ('low','medium','high','emergency')",
)
@Check('CHK_asset_wo_downtime', 'downtime_minutes >= 0')
@Check('CHK_asset_wo_labor', 'labor_hours >= 0')
@Check('CHK_asset_wo_parts', 'parts_cost >= 0')
@Check('CHK_asset_wo_total', 'total_cost >= 0')
@Index('UQ_asset_wo_number', ['organization_id', 'work_order_number'], {
  unique: true,
})
@Index('IDX_asset_wo_org_status', [
  'organization_id',
  'status',
  'work_type',
  'created_at',
])
@Index('IDX_asset_wo_org_asset', ['organization_id', 'asset_id', 'created_at'])
export class AssetWorkOrder {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @Column({ length: 80 })
  work_order_number: string;

  @Column('uuid')
  asset_id: string;

  @Column('uuid', { nullable: true })
  plan_id: string | null;

  @Column({ type: 'varchar', length: 20, default: 'corrective' })
  work_type: WorkOrderType;

  @Column({ type: 'varchar', length: 20, default: 'open' })
  status: WorkOrderStatus;

  @Column({ type: 'varchar', length: 20, default: 'medium' })
  priority: WorkOrderPriority;

  @Column({ type: 'text', nullable: true })
  description: string | null;

  @Column({ length: 160, nullable: true })
  reported_by: string | null;

  @Column({ length: 160, nullable: true })
  assigned_to: string | null;

  @Column({ nullable: true })
  scheduled_at: Date | null;

  @Column({ nullable: true })
  started_at: Date | null;

  @Column({ nullable: true })
  completed_at: Date | null;

  @Column({ type: 'int', default: 0 })
  downtime_minutes: number;

  @Column('decimal', { precision: 8, scale: 2, default: 0 })
  labor_hours: number;

  @Column('decimal', { precision: 15, scale: 2, default: 0 })
  parts_cost: number;

  @Column('decimal', { precision: 15, scale: 2, default: 0 })
  total_cost: number;

  @Column({ type: 'text', nullable: true })
  resolution: string | null;

  @Column({ type: 'simple-json', default: '[]' })
  checklist_results: WorkOrderChecklistResult[];

  @Column({ default: 1 })
  version: number;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}
