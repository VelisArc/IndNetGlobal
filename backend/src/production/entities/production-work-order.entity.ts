import {
  Check,
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

export const WORK_ORDER_STATUSES = [
  'draft',
  'planned',
  'released',
  'in_progress',
  'completed',
  'closed',
  'cancelled',
] as const;
export type WorkOrderStatus = (typeof WORK_ORDER_STATUSES)[number];

export const WORK_ORDER_PRIORITIES = [
  'low',
  'normal',
  'high',
  'urgent',
] as const;
export type WorkOrderPriority = (typeof WORK_ORDER_PRIORITIES)[number];

/**
 * Explicit transition map. Draft is the only entry point, terminal states
 * (closed / cancelled) are never reopened, and in_progress can only move
 * forward to completed;
 */
export const WORK_ORDER_TRANSITIONS: Record<
  WorkOrderStatus,
  WorkOrderStatus[]
> = {
  draft: ['planned', 'cancelled'],
  planned: ['released', 'draft', 'cancelled'],
  released: ['in_progress', 'cancelled'],
  in_progress: ['completed'],
  completed: ['closed'],
  closed: [],
  cancelled: [],
};

/** Statuses that still hold unfinished demand for MRP netting. */
export const OPEN_WORK_ORDER_STATUSES: WorkOrderStatus[] = [
  'planned',
  'released',
  'in_progress',
];

@Entity('production_work_orders')
@Check(
  'CHK_production_wo_status',
  "status IN ('draft','planned','released','in_progress','completed','closed','cancelled')",
)
@Check(
  'CHK_production_wo_priority',
  "priority IN ('low','normal','high','urgent')",
)
@Check(
  'CHK_production_wo_quantities',
  'quantity > 0 AND produced_quantity >= 0 AND scrap_quantity >= 0 AND produced_quantity + scrap_quantity <= quantity',
)
@Index('UQ_production_wo_number', ['organization_id', 'work_order_number'], {
  unique: true,
})
@Index('IDX_production_wo_org_status', [
  'organization_id',
  'status',
  'created_at',
])
@Index('IDX_production_wo_org_sku', ['organization_id', 'output_sku'])
export class ProductionWorkOrder {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @Column({ length: 80 })
  work_order_number: string;

  /** Source blueprint (procurement_blueprints) when the order was exploded from a BOM. */
  @Column('uuid', { nullable: true })
  blueprint_id: string | null;

  @Column({ length: 80 })
  output_sku: string;

  @Column({ length: 300 })
  output_item_name: string;

  /** Planned output quantity. produced + scrap may never exceed it. */
  @Column('decimal', { precision: 14, scale: 3 })
  quantity: number;

  @Column('decimal', { precision: 14, scale: 3, default: 0 })
  produced_quantity: number;

  @Column('decimal', { precision: 14, scale: 3, default: 0 })
  scrap_quantity: number;

  @Column({ type: 'varchar', length: 20, default: 'draft' })
  status: WorkOrderStatus;

  @Column({ type: 'varchar', length: 10, default: 'normal' })
  priority: WorkOrderPriority;

  @Column({ type: Date, nullable: true })
  planned_start: string | null;

  @Column({ type: Date, nullable: true })
  planned_end: string | null;

  @Column({ type: Date, nullable: true })
  actual_start: Date | null;

  @Column({ type: Date, nullable: true })
  actual_end: Date | null;

  @Column({ length: 80, nullable: true })
  planned_lot_number: string | null;

  @Column({ length: 120, nullable: true })
  warehouse: string | null;

  @Column('decimal', { precision: 14, scale: 4, nullable: true })
  estimated_unit_cost: number | null;

  @Column('decimal', { precision: 14, scale: 4, nullable: true })
  actual_unit_cost: number | null;

  @Column({ length: 160, nullable: true })
  operator_name: string | null;

  @Column({ type: 'text', default: '' })
  notes: string;

  /** Upstream document that triggered this order (MRP run number or requisition). */
  @Column({ length: 80, nullable: true })
  linked_requisition: string | null;

  @Column('uuid', { nullable: true })
  created_by: string | null;

  @Column({ default: 1 })
  version: number;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}
