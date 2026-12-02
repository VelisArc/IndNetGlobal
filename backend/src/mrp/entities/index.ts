import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

export type LotRule = 'l4l' | 'foq' | 'eoq';
export type DemandSource = 'sales_order' | 'forecast' | 'manual';
export type DemandStatus = 'open' | 'consumed' | 'cancelled';
export type RunStatus = 'calculated' | 'released' | 'archived';
export type PlannedOrderStatus = 'planned' | 'released' | 'converted' | 'cancelled';

/** Item master with planning parameters used by the MRP engine. */
@Entity('mrp_items')
@Index(['organizationId'])
@Index(['organizationId', 'itemCode'], { unique: true })
@Index(['organizationId', 'active'])
export class MrpItem {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ name: 'organization_id', length: 100 })
  organizationId!: string;

  @Column({ name: 'item_code', length: 60 })
  itemCode!: string;

  @Column({ length: 240 })
  description!: string;

  @Column({ name: 'lead_time_days', default: 0 })
  leadTimeDays!: number;

  @Column({ name: 'safety_stock', type: 'decimal', precision: 16, scale: 4, default: 0 })
  safetyStock!: number;

  @Column({ name: 'on_hand_qty', type: 'decimal', precision: 16, scale: 4, default: 0 })
  onHandQty!: number;

  @Column({ name: 'lot_rule', type: 'varchar', length: 10, default: 'l4l' })
  lotRule!: LotRule;

  @Column({ name: 'fixed_order_qty', type: 'decimal', precision: 16, scale: 4, default: 0 })
  fixedOrderQty!: number;

  @Column({ name: 'eoq_qty', type: 'decimal', precision: 16, scale: 4, default: 0 })
  eoqQty!: number;

  @Column({ name: 'moq', type: 'decimal', precision: 16, scale: 4, default: 0 })
  moq!: number;

  @Column({ name: 'unit_cost', type: 'decimal', precision: 16, scale: 4, default: 0 })
  unitCost!: number;

  @Column({ name: 'annual_demand', type: 'decimal', precision: 16, scale: 2, default: 0 })
  annualDemand!: number;

  @Column({ name: 'ordering_cost', type: 'decimal', precision: 12, scale: 2, default: 0 })
  orderingCost!: number;

  @Column({ name: 'holding_cost_per_unit_year', type: 'decimal', precision: 12, scale: 4, default: 0 })
  holdingCostPerUnitYear!: number;

  @Column({ default: true })
  active!: boolean;

  @CreateDateColumn({ name: 'created_at' })
  createdAt!: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt!: Date;
}

/** Bill-of-materials line: parent -> component with scrap allowance. */
@Entity('mrp_boms')
@Index(['organizationId'])
@Index(['organizationId', 'parentItemCode'])
@Index(['organizationId', 'componentItemCode'])
@Index(['organizationId', 'parentItemCode', 'componentItemCode', 'revision'], {
  unique: true,
})
export class MrpBom {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ name: 'organization_id', length: 100 })
  organizationId!: string;

  @Column({ name: 'parent_item_code', length: 60 })
  parentItemCode!: string;

  @Column({ name: 'component_item_code', length: 60 })
  componentItemCode!: string;

  @Column({ name: 'qty_per', type: 'decimal', precision: 16, scale: 4 })
  qtyPer!: number;

  @Column({ name: 'scrap_pct', type: 'decimal', precision: 6, scale: 3, default: 0 })
  scrapPct!: number;

  @Column({ length: 20, default: 'A' })
  revision!: string;

  @Column({ default: true })
  active!: boolean;

  @CreateDateColumn({ name: 'created_at' })
  createdAt!: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt!: Date;
}

/** Independent demand: sales orders, forecasts or manual entries. */
@Entity('mrp_demands')
@Index(['organizationId'])
@Index(['organizationId', 'itemCode'])
@Index(['organizationId', 'status'])
@Index(['organizationId', 'dueDate'])
export class MrpDemand {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ name: 'organization_id', length: 100 })
  organizationId!: string;

  @Column({ type: 'varchar', length: 20 })
  source!: DemandSource;

  @Column({ name: 'ref_number', length: 60 })
  refNumber!: string;

  @Column({ name: 'item_code', length: 60 })
  itemCode!: string;

  @Column({ type: 'decimal', precision: 16, scale: 4 })
  qty!: number;

  @Column({ name: 'due_date', type: Date })
  dueDate!: string;

  @Column({ default: 5 })
  priority!: number;

  @Column({ type: 'varchar', length: 20, default: 'open' })
  status!: DemandStatus;

  @CreateDateColumn({ name: 'created_at' })
  createdAt!: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt!: Date;
}

/** A calculation run of the MRP engine with its summary counters. */
@Entity('mrp_runs')
@Index(['organizationId'])
@Index(['organizationId', 'runNumber'], { unique: true })
@Index(['organizationId', 'status'])
export class MrpRun {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ name: 'organization_id', length: 100 })
  organizationId!: string;

  @Column({ name: 'run_number', length: 30 })
  runNumber!: string;

  @Column({ name: 'horizon_days', default: 90 })
  horizonDays!: number;

  @Column({ type: 'varchar', length: 20, default: 'calculated' })
  status!: RunStatus;

  @Column({ name: 'requirement_count', default: 0 })
  requirementCount!: number;

  @Column({ name: 'planned_order_count', default: 0 })
  plannedOrderCount!: number;

  @Column({ name: 'warning_count', default: 0 })
  warningCount!: number;

  @Column({ name: 'bom_cycle_count', default: 0 })
  bomCycleCount!: number;

  @Column({ name: 'calculated_at', type: 'timestamptz', nullable: true })
  calculatedAt?: Date | null;

  @CreateDateColumn({ name: 'created_at' })
  createdAt!: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt!: Date;
}

/** Netted requirement row produced by a run for one item. */
@Entity('mrp_requirements')
@Index(['organizationId'])
@Index(['organizationId', 'runId'])
@Index(['organizationId', 'runId', 'itemCode'])
@Index(['organizationId', 'itemCode', 'dueDate'])
export class MrpRequirement {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ name: 'organization_id', length: 100 })
  organizationId!: string;

  @Column({ name: 'run_id', type: 'uuid' })
  runId!: string;

  @Column({ name: 'item_code', length: 60 })
  itemCode!: string;

  @Column({ name: 'due_date', type: Date })
  dueDate!: string;

  @Column({ name: 'gross_qty', type: 'decimal', precision: 16, scale: 4 })
  grossQty!: number;

  @Column({ name: 'on_hand_applied', type: 'decimal', precision: 16, scale: 4, default: 0 })
  onHandApplied!: number;

  @Column({ name: 'scheduled_receipts', type: 'decimal', precision: 16, scale: 4, default: 0 })
  scheduledReceipts!: number;

  @Column({ name: 'net_qty', type: 'decimal', precision: 16, scale: 4, default: 0 })
  netQty!: number;

  @Column({ name: 'planned_order_qty', type: 'decimal', precision: 16, scale: 4, default: 0 })
  plannedOrderQty!: number;

  @Column({ name: 'pegged_demand', type: 'text', nullable: true })
  peggedDemand?: string | null;

  @Column({ name: 'warning', type: 'text', nullable: true })
  warning?: string | null;

  @CreateDateColumn({ name: 'created_at' })
  createdAt!: Date;
}

/** Planned order generated from a requirement, releasable to a PO. */
@Entity('mrp_planned_orders')
@Index(['organizationId'])
@Index(['organizationId', 'runId'])
@Index(['organizationId', 'itemCode'])
@Index(['organizationId', 'status'])
export class MrpPlannedOrder {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ name: 'organization_id', length: 100 })
  organizationId!: string;

  @Column({ name: 'run_id', type: 'uuid' })
  runId!: string;

  @Column({ name: 'requirement_id', type: 'uuid', nullable: true })
  requirementId?: string | null;

  @Column({ name: 'item_code', length: 60 })
  itemCode!: string;

  @Column({ type: 'decimal', precision: 16, scale: 4 })
  qty!: number;

  @Column({ name: 'order_date', type: Date })
  orderDate!: string;

  @Column({ name: 'due_date', type: Date })
  dueDate!: string;

  @Column({ name: 'lot_rule', type: 'varchar', length: 10, default: 'l4l' })
  lotRule!: string;

  @Column({ type: 'varchar', length: 20, default: 'planned' })
  status!: PlannedOrderStatus;

  @Column({ name: 'released_po_ref', length: 60, nullable: true })
  releasedPoRef?: string | null;

  @Column({ name: 'released_at', type: 'timestamptz', nullable: true })
  releasedAt?: Date | null;

  @CreateDateColumn({ name: 'created_at' })
  createdAt!: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt!: Date;
}

/** Append-only MRP lifecycle events. */
@Entity('mrp_events')
@Index(['organizationId'])
@Index(['organizationId', 'runId'])
export class MrpEvent {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ name: 'organization_id', length: 100 })
  organizationId!: string;

  @Column({ name: 'run_id', type: 'uuid', nullable: true })
  runId?: string | null;

  @Column({ length: 80 })
  action!: string;

  @Column({ type: 'text', nullable: true })
  detail?: string | null;

  @Column({ name: 'actor_id', length: 100, nullable: true })
  actorId?: string | null;

  @CreateDateColumn({ name: 'created_at' })
  createdAt!: Date;
}
