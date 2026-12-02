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
  'maintenance',
  'repair',
  'cleaning',
  'installation',
  'inspection',
  'relocation',
  'other',
] as const;
export type WorkOrderType = (typeof WORK_ORDER_TYPES)[number];

export const WORK_ORDER_PRIORITIES = ['low', 'medium', 'high', 'urgent'] as const;
export type WorkOrderPriority = (typeof WORK_ORDER_PRIORITIES)[number];

export const WORK_ORDER_STATUSES = [
  'open',
  'assigned',
  'in_progress',
  'pending_parts',
  'resolved',
  'closed',
  'cancelled',
] as const;
export type WorkOrderStatus = (typeof WORK_ORDER_STATUSES)[number];

/**
 * A work order for maintenance, repair or service work inside a facility.
 *
 * Canonical table: `facility_work_orders`.
 */
@Entity('facility_work_orders')
@Check(
  'CHK_facility_wo_type',
  "work_order_type IN ('maintenance','repair','cleaning','installation','inspection','relocation','other')",
)
@Check(
  'CHK_facility_wo_priority',
  "priority IN ('low','medium','high','urgent')",
)
@Check(
  'CHK_facility_wo_status',
  "status IN ('open','assigned','in_progress','pending_parts','resolved','closed','cancelled')",
)
@Index('UQ_facility_work_order_number', ['organization_id', 'work_order_number'], {
  unique: true,
})
@Index('IDX_facility_work_orders_org_facility', ['organization_id', 'facility_id'])
@Index('IDX_facility_work_orders_org_status', ['organization_id', 'status'])
@Index('IDX_facility_work_orders_org_priority', ['organization_id', 'priority'])
@Index('IDX_facility_work_orders_assignee', ['organization_id', 'assigned_to'])
export class FacilityWorkOrder {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'organization_id', length: 100 })
  organizationId: string;

  @Column({ name: 'facility_id', type: 'uuid' })
  facilityId: string;

  @Column({ name: 'room_id', type: 'uuid', nullable: true })
  roomId?: string | null;

  @Column({ name: 'desk_id', type: 'uuid', nullable: true })
  deskId?: string | null;

  @Column({ name: 'work_order_number', length: 40 })
  workOrderNumber: string;

  @Column({ length: 200 })
  title: string;

  @Column({ type: 'text', nullable: true })
  description?: string | null;

  @Column({ name: 'work_order_type', type: 'varchar', length: 30, default: 'maintenance' })
  type: WorkOrderType;

  @Column({ type: 'varchar', length: 10, default: 'medium' })
  priority: WorkOrderPriority;

  @Column({ type: 'varchar', length: 20, default: 'open' })
  status: WorkOrderStatus;

  @Column({ name: 'reported_by', length: 160, nullable: true })
  reportedBy?: string | null;

  @Column({ name: 'reported_by_email', length: 160, nullable: true })
  reportedByEmail?: string | null;

  @Column({ name: 'assigned_to', length: 160, nullable: true })
  assignedTo?: string | null;

  @Column({ name: 'assigned_to_email', length: 160, nullable: true })
  assignedToEmail?: string | null;

  @Column({ name: 'assigned_at', type: 'timestamptz', nullable: true })
  assignedAt?: Date | null;

  @Column({ name: 'due_at', type: 'timestamptz', nullable: true })
  dueAt?: Date | null;

  @Column({ name: 'started_at', type: 'timestamptz', nullable: true })
  startedAt?: Date | null;

  @Column({ name: 'resolved_at', type: 'timestamptz', nullable: true })
  resolvedAt?: Date | null;

  @Column({ name: 'closed_at', type: 'timestamptz', nullable: true })
  closedAt?: Date | null;

  @Column({ name: 'estimated_hours', type: 'decimal', precision: 8, scale: 2, nullable: true })
  estimatedHours?: string | null;

  @Column({ name: 'actual_hours', type: 'decimal', precision: 8, scale: 2, nullable: true })
  actualHours?: string | null;

  @Column({ name: 'cost_estimate', type: 'decimal', precision: 14, scale: 2, nullable: true })
  costEstimate?: string | null;

  @Column({ name: 'cost_actual', type: 'decimal', precision: 14, scale: 2, nullable: true })
  costActual?: string | null;

  @Column({ name: 'resolution_notes', type: 'text', nullable: true })
  resolutionNotes?: string | null;

  @Column({ name: 'parts_required', type: 'text', nullable: true })
  partsRequired?: string | null;

  @Column({ name: 'vendor_name', length: 160, nullable: true })
  vendorName?: string | null;

  @Column({ name: 'vendor_contact', length: 160, nullable: true })
  vendorContact?: string | null;

  @Column({ name: 'is_recurring', type: 'boolean', default: false })
  isRecurring: boolean;

  @Column({ name: 'recurrence_cron', length: 80, nullable: true })
  recurrenceCron?: string | null;

  @Column({ name: 'created_by', type: 'uuid', nullable: true })
  createdBy?: string | null;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}
