import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  ManyToOne,
  JoinColumn,
  Index,
  OneToMany,
  OneToOne,
} from 'typeorm';
import { Organization } from '../../iam/entities/organization.entity';
import { User } from '../../iam/entities/user.entity';
import { Product } from '../../catalog/entities/product.entity';
import { Warehouse } from '../../inventory/entities';
import { InventoryItem } from '../../inventory/entities';

export enum WorkOrderStatus {
  DRAFT = 'draft',
  PLANNED = 'planned',
  RELEASED = 'released',
  IN_PROGRESS = 'in_progress',
  ON_HOLD = 'on_hold',
  COMPLETED = 'completed',
  CANCELLED = 'cancelled',
  CLOSED = 'closed',
}

export enum WorkOrderType {
  MANUFACTURING = 'manufacturing',
  REWORK = 'rework',
  REPAIR = 'repair',
  MAINTENANCE = 'maintenance',
  PROTOTYPE = 'prototype',
  KITTING = 'kitting',
}

export enum WorkOrderPriority {
  LOW = 'low',
  NORMAL = 'normal',
  HIGH = 'high',
  URGENT = 'urgent',
  CRITICAL = 'critical',
}

export enum RoutingStepStatus {
  PENDING = 'pending',
  QUEUED = 'queued',
  IN_PROGRESS = 'in_progress',
  WAITING = 'waiting',
  COMPLETED = 'completed',
  FAILED = 'failed',
  SKIPPED = 'skipped',
  ON_HOLD = 'on_hold',
}

export enum QualityGateStatus {
  PENDING = 'pending',
  IN_PROGRESS = 'in_progress',
  PASSED = 'passed',
  FAILED = 'failed',
  WAIVED = 'waived',
  SKIPPED = 'skipped',
}

export enum MachineStatus {
  IDLE = 'idle',
  RUNNING = 'running',
  SETUP = 'setup',
  MAINTENANCE = 'maintenance',
  BREAKDOWN = 'breakdown',
  OFFLINE = 'offline',
}

export enum MaterialTransactionType {
  ISSUE = 'issue',
  RETURN = 'return',
  SCRAP = 'scrap',
  TRANSFER = 'transfer',
  ADJUSTMENT = 'adjustment',
  BACKFLUSH = 'backflush',
}

@Entity('mes_work_orders')
@Index(['organization_id', 'status'])
@Index(['organization_id', 'product_id'])
@Index(['organization_id', 'planned_start_date'])
@Index(['work_order_number'], { unique: true })
export class WorkOrder {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ length: 50, unique: true })
  work_order_number: string;

  @Column({ length: 255 })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({
    type: 'simple-enum',
    enum: WorkOrderType,
    default: WorkOrderType.MANUFACTURING,
  })
  type: WorkOrderType;

  @Column({
    type: 'simple-enum',
    enum: WorkOrderStatus,
    default: WorkOrderStatus.DRAFT,
  })
  status: WorkOrderStatus;

  @Column({
    type: 'simple-enum',
    enum: WorkOrderPriority,
    default: WorkOrderPriority.NORMAL,
  })
  priority: WorkOrderPriority;

  @ManyToOne(() => Product)
  @JoinColumn({ name: 'product_id' })
  product: Product;

  @Column({ type: 'uuid' })
  product_id: string;

  @Column({ type: 'varchar', length: 50, nullable: true })
  product_variant_id: string;

  @Column({ type: 'decimal', precision: 15, scale: 4 })
  planned_quantity: number;

  @Column({ type: 'decimal', precision: 15, scale: 4, default: 0 })
  started_quantity: number;

  @Column({ type: 'decimal', precision: 15, scale: 4, default: 0 })
  completed_quantity: number;

  @Column({ type: 'decimal', precision: 15, scale: 4, default: 0 })
  scrapped_quantity: number;

  @Column({ type: 'decimal', precision: 15, scale: 4, default: 0 })
  rework_quantity: number;

  @Column({ type: Date, nullable: true })
  planned_start_date: Date;

  @Column({ type: Date, nullable: true })
  planned_end_date: Date;

  @Column({ type: Date, nullable: true })
  actual_start_date: Date;

  @Column({ type: Date, nullable: true })
  actual_end_date: Date;

  @ManyToOne(() => Warehouse)
  @JoinColumn({ name: 'warehouse_id' })
  warehouse: Warehouse;

  @Column({ type: 'uuid', nullable: true })
  warehouse_id: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ type: 'uuid' })
  organization_id: string;

  @ManyToOne(() => User, { nullable: true })
  @JoinColumn({ name: 'created_by_id' })
  createdBy: User;

  @Column({ type: 'uuid' })
  created_by_id: string;

  @ManyToOne(() => User, { nullable: true })
  @JoinColumn({ name: 'released_by_id' })
  releasedBy: User;

  @Column({ type: 'uuid', nullable: true })
  released_by_id: string;

  @ManyToOne(() => User, { nullable: true })
  @JoinColumn({ name: 'closed_by_id' })
  closedBy: User;

  @Column({ type: 'uuid', nullable: true })
  closed_by_id: string;

  @Column({ type: 'simple-json', nullable: true })
  metadata: Record<string, any>;

  @Column({ type: 'simple-json', nullable: true })
  custom_fields: Record<string, any>;

  @CreateDateColumn({ type: Date })
  created_at: Date;

  @UpdateDateColumn({ type: Date })
  updated_at: Date;

  @OneToMany(() => WorkOrderRouting, (r) => r.workOrder)
  routings: WorkOrderRouting[];

  @OneToMany(() => WorkOrderMaterial, (m) => m.workOrder)
  materials: WorkOrderMaterial[];

  @OneToMany(() => WorkOrderOperation, (o) => o.workOrder)
  operations: WorkOrderOperation[];

  @OneToMany(() => WorkOrderLabor, (l) => l.workOrder)
  labor: WorkOrderLabor[];

  @OneToMany(() => QualityInspection, (q) => q.workOrder)
  qualityInspections: QualityInspection[];
}

@Entity('mes_routings')
@Index(['organization_id', 'product_id'])
@Index(['organization_id', 'is_active'])
export class Routing {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ length: 50 })
  routing_number: string;

  @Column({ length: 255 })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @ManyToOne(() => Product)
  @JoinColumn({ name: 'product_id' })
  product: Product;

  @Column({ type: 'uuid' })
  product_id: string;

  @Column({ type: 'varchar', length: 50, nullable: true })
  product_variant_id: string;

  @Column({ type: 'int', default: 1 })
  version: number;

  @Column({ type: 'boolean', default: true })
  is_active: boolean;

  @Column({ type: 'decimal', precision: 10, scale: 4, default: 1 })
  base_quantity: number;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ type: 'uuid' })
  organization_id: string;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'created_by_id' })
  createdBy: User;

  @Column({ type: 'uuid' })
  created_by_id: string;

  @ManyToOne(() => User, { nullable: true })
  @JoinColumn({ name: 'approved_by_id' })
  approvedBy: User;

  @Column({ type: 'uuid', nullable: true })
  approved_by_id: string;

  @Column({ type: Date, nullable: true })
  approved_at: Date;

  @Column({ type: 'simple-json', nullable: true })
  metadata: Record<string, any>;

  @CreateDateColumn({ type: Date })
  created_at: Date;

  @UpdateDateColumn({ type: Date })
  updated_at: Date;

  @OneToMany(() => RoutingStep, (s) => s.routing)
  steps: RoutingStep[];
}

@Entity('mes_work_centers')
@Index(['organization_id', 'status'])
@Index(['organization_id', 'type'])
export class WorkCenter {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ length: 50 })
  code: string;

  @Column({ length: 255 })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ length: 50, nullable: true })
  type: string;

  @Column({ type: 'simple-enum', enum: MachineStatus, default: MachineStatus.IDLE })
  status: MachineStatus;

  @Column({ type: 'decimal', precision: 10, scale: 2, default: 1 })
  capacity_per_hour: number;

  @Column({ type: 'decimal', precision: 10, scale: 2, default: 1 })
  efficiency_factor: number;

  @Column({ type: 'decimal', precision: 10, scale: 2, default: 1 })
  utilization_target: number;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ type: 'uuid' })
  organization_id: string;

  @ManyToOne(() => Warehouse, { nullable: true })
  @JoinColumn({ name: 'warehouse_id' })
  warehouse: Warehouse;

  @Column({ type: 'uuid', nullable: true })
  warehouse_id: string;

  @Column({ type: 'simple-json', nullable: true })
  capabilities: Record<string, any>;

  @Column({ type: 'simple-json', nullable: true })
  schedule: Record<string, any>;

  @Column({ type: 'simple-json', nullable: true })
  metadata: Record<string, any>;

  @CreateDateColumn({ type: Date })
  created_at: Date;

  @UpdateDateColumn({ type: Date })
  updated_at: Date;

  @OneToMany(() => WorkCenterCalendar, (c) => c.workCenter)
  calendars: WorkCenterCalendar[];
}

@Entity('mes_routing_steps')
@Index(['routing_id', 'sequence'])
@Index(['routing_id', 'work_center_id'])
export class RoutingStep {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @ManyToOne(() => Routing)
  @JoinColumn({ name: 'routing_id' })
  routing: Routing;

  @Column({ type: 'uuid' })
  routing_id: string;

  @Column({ type: 'int' })
  sequence: number;

  @Column({ length: 100 })
  step_number: string;

  @Column({ length: 255 })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @ManyToOne(() => WorkCenter)
  @JoinColumn({ name: 'work_center_id' })
  workCenter: WorkCenter;

  @Column({ type: 'uuid' })
  work_center_id: string;

  @Column({ type: 'decimal', precision: 10, scale: 4, default: 0 })
  setup_time_minutes: number;

  @Column({ type: 'decimal', precision: 10, scale: 4, default: 0 })
  run_time_per_unit_minutes: number;

  @Column({ type: 'decimal', precision: 10, scale: 4, default: 0 })
  queue_time_minutes: number;

  @Column({ type: 'decimal', precision: 10, scale: 4, default: 0 })
  move_time_minutes: number;

  @Column({ type: 'decimal', precision: 10, scale: 4, default: 0 })
  wait_time_minutes: number;

  @Column({ type: 'boolean', default: false })
  is_parallel: boolean;

  @Column({ type: 'uuid', nullable: true })
  parallel_group_id: string;

  @Column({ type: 'simple-json', nullable: true })
  instructions: Record<string, any>;

  @Column({ type: 'simple-json', nullable: true })
  quality_requirements: Record<string, any>;

  @Column({ type: 'simple-json', nullable: true })
  tooling_requirements: Record<string, any>;

  @Column({ type: 'simple-json', nullable: true })
  metadata: Record<string, any>;

  @CreateDateColumn({ type: Date })
  created_at: Date;

  @UpdateDateColumn({ type: Date })
  updated_at: Date;
}


@Entity('mes_work_center_calendars')
@Index(['work_center_id', 'date'])
export class WorkCenterCalendar {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @ManyToOne(() => WorkCenter)
  @JoinColumn({ name: 'work_center_id' })
  workCenter: WorkCenter;

  @Column({ type: 'uuid' })
  work_center_id: string;

  @Column({ type: Date })
  date: Date;

  @Column({ type: 'decimal', precision: 10, scale: 2, default: 0 })
  available_hours: number;

  @Column({ type: 'decimal', precision: 10, scale: 2, default: 0 })
  scheduled_hours: number;

  @Column({ type: 'decimal', precision: 10, scale: 2, default: 0 })
  maintenance_hours: number;

  @Column({ type: 'simple-json', nullable: true })
  shifts: Record<string, any>;

  @CreateDateColumn({ type: Date })
  created_at: Date;
}

@Entity('mes_work_order_routings')
@Index(['work_order_id', 'routing_id'])
export class WorkOrderRouting {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @ManyToOne(() => WorkOrder)
  @JoinColumn({ name: 'work_order_id' })
  workOrder: WorkOrder;

  @Column({ type: 'uuid' })
  work_order_id: string;

  @ManyToOne(() => Routing)
  @JoinColumn({ name: 'routing_id' })
  routing: Routing;

  @Column({ type: 'uuid' })
  routing_id: string;

  @Column({ type: 'int' })
  routing_version: number;

  @CreateDateColumn({ type: Date })
  created_at: Date;

  @OneToMany(() => WorkOrderOperation, (o) => o.workOrderRouting)
  operations: WorkOrderOperation[];
}

@Entity('mes_work_order_operations')
@Index(['work_order_id', 'status'])
@Index(['work_order_id', 'routing_step_id'])
@Index(['work_center_id', 'status', 'planned_start_date'])
export class WorkOrderOperation {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @ManyToOne(() => WorkOrder)
  @JoinColumn({ name: 'work_order_id' })
  workOrder: WorkOrder;

  @Column({ type: 'uuid' })
  work_order_id: string;

  @ManyToOne(() => WorkOrderRouting, { nullable: true })
  @JoinColumn({ name: 'work_order_routing_id' })
  workOrderRouting: WorkOrderRouting;

  @Column({ type: 'uuid', nullable: true })
  work_order_routing_id: string;

  @ManyToOne(() => RoutingStep)
  @JoinColumn({ name: 'routing_step_id' })
  routingStep: RoutingStep;

  @Column({ type: 'uuid' })
  routing_step_id: string;

  @Column({ type: 'int' })
  sequence: number;

  @Column({ length: 100 })
  operation_number: string;

  @Column({ length: 255 })
  name: string;

  @ManyToOne(() => WorkCenter)
  @JoinColumn({ name: 'work_center_id' })
  workCenter: WorkCenter;

  @Column({ type: 'uuid' })
  work_center_id: string;

  @Column({
    type: 'simple-enum',
    enum: RoutingStepStatus,
    default: RoutingStepStatus.PENDING,
  })
  status: RoutingStepStatus;

  @Column({ type: 'decimal', precision: 10, scale: 4, default: 0 })
  planned_setup_time: number;

  @Column({ type: 'decimal', precision: 10, scale: 4, default: 0 })
  planned_run_time: number;

  @Column({ type: 'decimal', precision: 10, scale: 4, default: 0 })
  actual_setup_time: number;

  @Column({ type: 'decimal', precision: 10, scale: 4, default: 0 })
  actual_run_time: number;

  @Column({ type: Date, nullable: true })
  planned_start_date: Date;

  @Column({ type: Date, nullable: true })
  planned_end_date: Date;

  @Column({ type: Date, nullable: true })
  actual_start_date: Date;

  @Column({ type: Date, nullable: true })
  actual_end_date: Date;

  @Column({ type: 'decimal', precision: 15, scale: 4, default: 0 })
  quantity_completed: number;

  @Column({ type: 'decimal', precision: 15, scale: 4, default: 0 })
  quantity_scrapped: number;

  @Column({ type: 'decimal', precision: 15, scale: 4, default: 0 })
  quantity_rework: number;

  @Column({ type: 'text', nullable: true })
  notes: string;

  @ManyToOne(() => User, { nullable: true })
  @JoinColumn({ name: 'assigned_to_id' })
  assignedTo: User;

  @Column({ type: 'uuid', nullable: true })
  assigned_to_id: string;

  @Column({ type: 'simple-json', nullable: true })
  metadata: Record<string, any>;

  @CreateDateColumn({ type: Date })
  created_at: Date;

  @UpdateDateColumn({ type: Date })
  updated_at: Date;

  @OneToMany(() => OperationLabor, (l) => l.operation)
  labor: OperationLabor[];

  @OneToMany(() => OperationMaterial, (m) => m.operation)
  materials: OperationMaterial[];

  @OneToMany(() => QualityInspection, (q) => q.operation)
  qualityInspections: QualityInspection[];
}

@Entity('mes_work_order_materials')
@Index(['work_order_id', 'product_id'])
export class WorkOrderMaterial {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @ManyToOne(() => WorkOrder)
  @JoinColumn({ name: 'work_order_id' })
  workOrder: WorkOrder;

  @Column({ type: 'uuid' })
  work_order_id: string;

  @ManyToOne(() => Product)
  @JoinColumn({ name: 'product_id' })
  product: Product;

  @Column({ type: 'uuid' })
  product_id: string;

  @Column({ type: 'varchar', length: 50, nullable: true })
  product_variant_id: string;

  @Column({ type: 'decimal', precision: 15, scale: 4 })
  planned_quantity: number;

  @Column({ type: 'decimal', precision: 15, scale: 4, default: 0 })
  issued_quantity: number;

  @Column({ type: 'decimal', precision: 15, scale: 4, default: 0 })
  consumed_quantity: number;

  @Column({ type: 'decimal', precision: 15, scale: 4, default: 0 })
  returned_quantity: number;

  @Column({ type: 'decimal', precision: 15, scale: 4, default: 0 })
  scrapped_quantity: number;

  @Column({ type: 'varchar', length: 50, nullable: true })
  reference_designator: string;

  @Column({ type: 'simple-json', nullable: true })
  metadata: Record<string, any>;

  @CreateDateColumn({ type: Date })
  created_at: Date;

  @UpdateDateColumn({ type: Date })
  updated_at: Date;
}

@Entity('mes_operation_materials')
@Index(['operation_id', 'work_order_material_id'])
export class OperationMaterial {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @ManyToOne(() => WorkOrderOperation)
  @JoinColumn({ name: 'operation_id' })
  operation: WorkOrderOperation;

  @Column({ type: 'uuid' })
  operation_id: string;

  @ManyToOne(() => WorkOrderMaterial)
  @JoinColumn({ name: 'work_order_material_id' })
  workOrderMaterial: WorkOrderMaterial;

  @Column({ type: 'uuid' })
  work_order_material_id: string;

  @Column({ type: 'decimal', precision: 15, scale: 4, default: 0 })
  consumed_quantity: number;

  @Column({ type: Date, nullable: true })
  consumed_at: Date;

  @Column({ type: 'uuid', nullable: true })
  consumed_by_id: string;

  @Column({ type: 'simple-json', nullable: true })
  metadata: Record<string, any>;

  @CreateDateColumn({ type: Date })
  created_at: Date;
}

@Entity('mes_material_transactions')
@Index(['organization_id', 'transaction_date'])
@Index(['organization_id', 'work_order_id'])
@Index(['organization_id', 'product_id'])
@Index(['organization_id', 'transaction_type'])
export class MaterialTransaction {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ type: 'uuid' })
  organization_id: string;

  @ManyToOne(() => WorkOrder, { nullable: true })
  @JoinColumn({ name: 'work_order_id' })
  workOrder: WorkOrder;

  @Column({ type: 'uuid', nullable: true })
  work_order_id: string;

  @ManyToOne(() => WorkOrderOperation, { nullable: true })
  @JoinColumn({ name: 'operation_id' })
  operation: WorkOrderOperation;

  @Column({ type: 'uuid', nullable: true })
  operation_id: string;

  @ManyToOne(() => Product)
  @JoinColumn({ name: 'product_id' })
  product: Product;

  @Column({ type: 'uuid' })
  product_id: string;

  @Column({ type: 'varchar', length: 50, nullable: true })
  product_variant_id: string;

  @ManyToOne(() => InventoryItem, { nullable: true })
  @JoinColumn({ name: 'inventory_item_id' })
  inventoryItem: InventoryItem;

  @Column({ type: 'uuid', nullable: true })
  inventory_item_id: string;

  @ManyToOne(() => Warehouse)
  @JoinColumn({ name: 'warehouse_id' })
  warehouse: Warehouse;

  @Column({ type: 'uuid' })
  warehouse_id: string;

  @ManyToOne(() => Warehouse, { nullable: true })
  @JoinColumn({ name: 'to_warehouse_id' })
  toWarehouse: Warehouse;

  @Column({ type: 'uuid', nullable: true })
  to_warehouse_id: string;

  @Column({
    type: 'simple-enum',
    enum: MaterialTransactionType,
  })
  transaction_type: MaterialTransactionType;

  @Column({ type: 'decimal', precision: 15, scale: 4 })
  quantity: number;

  @Column({ type: 'decimal', precision: 15, scale: 4, nullable: true })
  unit_cost: number;

  @Column({ type: 'decimal', precision: 15, scale: 4, nullable: true })
  total_cost: number;

  @Column({ type: Date })
  transaction_date: Date;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'created_by_id' })
  createdBy: User;

  @Column({ type: 'uuid' })
  created_by_id: string;

  @Column({ type: 'text', nullable: true })
  reference_number: string;

  @Column({ type: 'text', nullable: true })
  notes: string;

  @Column({ type: 'simple-json', nullable: true })
  metadata: Record<string, any>;

  @CreateDateColumn({ type: Date })
  created_at: Date;
}

@Entity('mes_work_order_labor')
@Index(['work_order_id', 'user_id'])
@Index(['work_order_id', 'date'])
export class WorkOrderLabor {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @ManyToOne(() => WorkOrder)
  @JoinColumn({ name: 'work_order_id' })
  workOrder: WorkOrder;

  @Column({ type: 'uuid' })
  work_order_id: string;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'user_id' })
  user: User;

  @Column({ type: 'uuid' })
  user_id: string;

  @Column({ type: Date })
  date: Date;

  @Column({ type: 'decimal', precision: 10, scale: 2, default: 0 })
  hours_worked: number;

  @Column({ type: 'decimal', precision: 10, scale: 2, default: 0 })
  overtime_hours: number;

  @Column({ type: 'decimal', precision: 15, scale: 4, nullable: true })
  hourly_rate: number;

  @Column({ type: 'text', nullable: true })
  activity: string;

  @Column({ type: 'simple-json', nullable: true })
  metadata: Record<string, any>;

  @CreateDateColumn({ type: Date })
  created_at: Date;

  @UpdateDateColumn({ type: Date })
  updated_at: Date;
}

@Entity('mes_operation_labor')
@Index(['operation_id', 'user_id'])
@Index(['operation_id', 'date'])
export class OperationLabor {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @ManyToOne(() => WorkOrderOperation)
  @JoinColumn({ name: 'operation_id' })
  operation: WorkOrderOperation;

  @Column({ type: 'uuid' })
  operation_id: string;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'user_id' })
  user: User;

  @Column({ type: 'uuid' })
  user_id: string;

  @Column({ type: Date })
  date: Date;

  @Column({ type: 'decimal', precision: 10, scale: 2, default: 0 })
  hours_worked: number;

  @Column({ type: 'decimal', precision: 10, scale: 2, default: 0 })
  overtime_hours: number;

  @Column({ type: 'decimal', precision: 15, scale: 4, nullable: true })
  hourly_rate: number;

  @Column({ type: 'text', nullable: true })
  activity: string;

  @Column({ type: 'simple-json', nullable: true })
  metadata: Record<string, any>;

  @CreateDateColumn({ type: Date })
  created_at: Date;

  @UpdateDateColumn({ type: Date })
  updated_at: Date;
}

@Entity('mes_quality_inspections')
@Index(['organization_id', 'status'])
@Index(['organization_id', 'work_order_id'])
@Index(['organization_id', 'operation_id'])
@Index(['organization_id', 'inspection_date'])
export class QualityInspection {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ type: 'uuid' })
  organization_id: string;

  @ManyToOne(() => WorkOrder, { nullable: true })
  @JoinColumn({ name: 'work_order_id' })
  workOrder: WorkOrder;

  @Column({ type: 'uuid', nullable: true })
  work_order_id: string;

  @ManyToOne(() => WorkOrderOperation, { nullable: true })
  @JoinColumn({ name: 'operation_id' })
  operation: WorkOrderOperation;

  @Column({ type: 'uuid', nullable: true })
  operation_id: string;

  @Column({ length: 100 })
  inspection_number: string;

  @Column({ length: 255 })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({
    type: 'simple-enum',
    enum: QualityGateStatus,
    default: QualityGateStatus.PENDING,
  })
  status: QualityGateStatus;

  @Column({ type: 'simple-json', nullable: true })
  criteria: Record<string, any>;

  @Column({ type: 'simple-json', nullable: true })
  results: Record<string, any>;

  @Column({ type: 'decimal', precision: 15, scale: 4, default: 0 })
  sample_size: number;

  @Column({ type: 'decimal', precision: 15, scale: 4, default: 0 })
  passed_quantity: number;

  @Column({ type: 'decimal', precision: 15, scale: 4, default: 0 })
  failed_quantity: number;

  @Column({ type: Date, nullable: true })
  inspection_date: Date;

  @ManyToOne(() => User, { nullable: true })
  @JoinColumn({ name: 'inspector_id' })
  inspector: User;

  @Column({ type: 'uuid', nullable: true })
  inspector_id: string;

  @Column({ type: 'text', nullable: true })
  notes: string;

  @Column({ type: 'simple-json', nullable: true })
  metadata: Record<string, any>;

  @CreateDateColumn({ type: Date })
  created_at: Date;

  @UpdateDateColumn({ type: Date })
  updated_at: Date;
}

@Entity('mes_oee_records')
@Index(['organization_id', 'work_center_id', 'date'])
@Index(['organization_id', 'date'])
export class OeeRecord {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ type: 'uuid' })
  organization_id: string;

  @ManyToOne(() => WorkCenter)
  @JoinColumn({ name: 'work_center_id' })
  workCenter: WorkCenter;

  @Column({ type: 'uuid' })
  work_center_id: string;

  @Column({ type: Date })
  date: Date;

  @Column({ type: 'decimal', precision: 10, scale: 2, default: 0 })
  planned_production_time: number;

  @Column({ type: 'decimal', precision: 10, scale: 2, default: 0 })
  actual_production_time: number;

  @Column({ type: 'decimal', precision: 10, scale: 2, default: 0 })
  downtime: number;

  @Column({ type: 'decimal', precision: 10, scale: 2, default: 0 })
  ideal_run_time: number;

  @Column({ type: 'decimal', precision: 10, scale: 2, default: 0 })
  total_count: number;

  @Column({ type: 'decimal', precision: 10, scale: 2, default: 0 })
  good_count: number;

  @Column({ type: 'decimal', precision: 10, scale: 2, default: 0 })
  quality_count: number;

  @Column({ type: 'decimal', precision: 5, scale: 2, default: 0 })
  availability: number;

  @Column({ type: 'decimal', precision: 5, scale: 2, default: 0 })
  performance: number;

  @Column({ type: 'decimal', precision: 5, scale: 2, default: 0 })
  quality: number;

  @Column({ type: 'decimal', precision: 5, scale: 2, default: 0 })
  oee: number;

  @Column({ type: 'simple-json', nullable: true })
  downtime_reasons: Record<string, any>;

  @Column({ type: 'simple-json', nullable: true })
  metadata: Record<string, any>;

  @CreateDateColumn({ type: Date })
  created_at: Date;

  @UpdateDateColumn({ type: Date })
  updated_at: Date;
}

@Entity('mes_downtime_events')
@Index(['organization_id', 'work_center_id', 'start_time'])
export class DowntimeEvent {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ type: 'uuid' })
  organization_id: string;

  @ManyToOne(() => WorkCenter)
  @JoinColumn({ name: 'work_center_id' })
  workCenter: WorkCenter;

  @Column({ type: 'uuid' })
  work_center_id: string;

  @ManyToOne(() => WorkOrderOperation, { nullable: true })
  @JoinColumn({ name: 'operation_id' })
  operation: WorkOrderOperation;

  @Column({ type: 'uuid', nullable: true })
  operation_id: string;

  @Column({ length: 100 })
  reason_code: string;

  @Column({ length: 255 })
  reason_description: string;

  @Column({ type: 'text', nullable: true })
  notes: string;

  @Column({ type: Date })
  start_time: Date;

  @Column({ type: Date, nullable: true })
  end_time: Date;

  @Column({ type: 'decimal', precision: 10, scale: 2, nullable: true })
  duration_minutes: number;

  @Column({ type: 'boolean', default: false })
  is_planned: boolean;

  @Column({ type: 'simple-json', nullable: true })
  metadata: Record<string, any>;

  @CreateDateColumn({ type: Date })
  created_at: Date;

  @UpdateDateColumn({ type: Date })
  updated_at: Date;
}
