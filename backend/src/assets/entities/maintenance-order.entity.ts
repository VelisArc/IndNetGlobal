import {
  Check,
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
} from 'typeorm';

export const WORK_ORDER_TYPES = [
  'preventive',
  'corrective',
  'breakdown',
  'inspection',
  'calibration',
] as const;
export type WorkOrderType = (typeof WORK_ORDER_TYPES)[number];

export const WORK_ORDER_STATUSES = [
  'open',
  'in_progress',
  'waiting_parts',
  'completed',
  'verified',
  'cancelled',
] as const;
export type WorkOrderStatus = (typeof WORK_ORDER_STATUSES)[number];

export const WORK_ORDER_TRANSITIONS: Record<WorkOrderStatus, WorkOrderStatus[]> = {
  open: ['in_progress', 'waiting_parts', 'completed', 'cancelled'],
  in_progress: ['waiting_parts', 'completed', 'cancelled'],
  waiting_parts: ['in_progress', 'cancelled'],
  completed: ['verified'],
  verified: [],
  cancelled: [],
};

@Entity('maintenance_work_orders')
@Check(
  'CHK_mwo_type',
  "work_order_type IN ('preventive','corrective','breakdown','inspection','calibration')",
)
@Check(
  'CHK_mwo_status',
  "status IN ('open','in_progress','waiting_parts','completed','verified','cancelled')",
)
@Check('CHK_mwo_cost', 'actual_cost >= 0')
@Check('CHK_mwo_downtime', 'downtime_minutes >= 0')
@Index('UQ_mwo_number', ['organization_id', 'work_order_number'], { unique: true })
@Index('IDX_mwo_org_status', ['organization_id', 'status', 'created_at'])
@Index('IDX_mwo_org_asset', ['organization_id', 'asset_id', 'created_at'])
export class MaintenanceWorkOrder {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @Column({ length: 80 })
  work_order_number: string;

  @Column('uuid')
  asset_id: string;

  @Column({ length: 300, default: '' })
  asset_name: string;

  @Column({ length: 200, default: '' })
  asset_code: string;

  @Column('uuid', { nullable: true })
  plan_id: string | null;

  @Column({ type: 'varchar', length: 20, default: 'corrective' })
  work_order_type: WorkOrderType;

  @Column({ type: 'varchar', length: 20, default: 'open' })
  status: WorkOrderStatus;

  @Column({ length: 200, default: '' })
  title: string;

  @Column({ length: 500, default: '' })
  description: string;

  @Column({ length: 20, default: 'medium' })
  priority: string;

  @Column({ length: 200, default: '' })
  technician_name: string;

  @Column('uuid', { nullable: true })
  technician_id: string | null;

  @Column({ type: 'simple-json', default: '[]' })
  parts_used: { description: string; quantity: number; unit_cost: number; inventory_item_id?: string }[];

  @Column('decimal', { precision: 15, scale: 2, default: 0 })
  labour_hours: number;

  @Column('decimal', { precision: 15, scale: 2, default: 0 })
  labour_rate: number;

  @Column('decimal', { precision: 15, scale: 2, default: 0 })
  parts_cost: number;

  @Column('decimal', { precision: 15, scale: 2, default: 0 })
  estimated_cost: number;

  @Column('decimal', { precision: 15, scale: 2, default: 0 })
  actual_cost: number;

  @Column({ type: 'int', default: 0 })
  downtime_minutes: number;

  @Column({ type: Date, nullable: true })
  started_at: Date | null;

  @Column({ type: Date, nullable: true })
  completed_at: Date | null;

  @Column({ type: Date, nullable: true })
  verified_at: Date | null;

  @Column({ type: 'int', default: 0 })
  meter_at_completion: number;

  @Column({ type: 'text', default: '' })
  completion_notes: string;

  @Column({ type: 'text', default: '' })
  verification_notes: string;

  @Column('uuid', { nullable: true })
  verified_by: string | null;

  @Column('uuid', { nullable: true })
  created_by: string | null;

  @Column({ length: 200, default: '' })
  creator_name: string;

  @CreateDateColumn()
  created_at: Date;
}