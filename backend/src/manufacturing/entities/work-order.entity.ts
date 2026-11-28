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
import { Product } from '../../catalog/entities/product.entity';
import { Warehouse } from '../../wms/entities/warehouse.entity';
import { User } from '../../iam/entities/user.entity';
import { BomItem } from '../../procurement/entities/bom-item.entity';
import { WorkOrderOperation } from './work-order-operation.entity';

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
  PRODUCTION = 'production',
  REWORK = 'rework',
  REPAIR = 'repair',
  DISASSEMBLY = 'disassembly',
  PROTOTYPE = 'prototype',
  MAINTENANCE = 'maintenance',
}

export enum WorkOrderPriority {
  LOW = 'low',
  NORMAL = 'normal',
  HIGH = 'high',
  URGENT = 'urgent',
  CRITICAL = 'critical',
}

@Entity('mfg_work_orders')
@Index(['organization_id', 'status'])
@Index(['organization_id', 'product_id', 'status'])
@Index(['organization_id', 'planned_start_date'])
@Index(['organization_id', 'work_order_number'])
@Index(['warehouse_id', 'status'])
@Index(['assigned_to_id', 'status'])
export class WorkOrder {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', length: 50, unique: true })
  @Index()
  work_order_number: string;

  @Column({ type: 'enum', enum: WorkOrderType, default: WorkOrderType.PRODUCTION })
  type: WorkOrderType;

  @Column({ type: 'enum', enum: WorkOrderStatus, default: WorkOrderStatus.DRAFT })
  status: WorkOrderStatus;

  @Column({ type: 'enum', enum: WorkOrderPriority, default: WorkOrderPriority.NORMAL })
  priority: WorkOrderPriority;

  @Column({ type: 'uuid' })
  @Index()
  product_id: string;

  @ManyToOne(() => Product)
  @JoinColumn({ name: 'product_id' })
  product: Product;

  @Column({ type: 'varchar', length: 100, nullable: true })
  product_variant_id: string;

  @Column({ type: 'decimal', precision: 18, scale: 4 })
  planned_quantity: number;

  @Column({ type: 'decimal', precision: 18, scale: 4, default: 0 })
  produced_quantity: number;

  @Column({ type: 'decimal', precision: 18, scale: 4, default: 0 })
  scrap_quantity: number;

  @Column({ type: 'decimal', precision: 18, scale: 4, default: 0 })
  rework_quantity: number;

  @Column({ type: 'uuid' })
  @Index()
  warehouse_id: string;

  @ManyToOne(() => Warehouse)
  @JoinColumn({ name: 'warehouse_id' })
  warehouse: Warehouse;

  @Column({ type: 'uuid', nullable: true })
  @Index()
  bom_id: string;

  @ManyToOne(() => BomItem, { nullable: true })
  @JoinColumn({ name: 'bom_id' })
  bom: BomItem;

  @OneToMany(() => WorkOrderOperation, (operation) => operation.work_order)
  operations: WorkOrderOperation[];

  @Column({ type: 'int', nullable: true })
  bom_version: number;

  @Column({ type: 'timestamp', nullable: true })
  @Index()
  planned_start_date: Date;

  @Column({ type: 'timestamp', nullable: true })
  @Index()
  planned_end_date: Date;

  @Column({ type: 'timestamp', nullable: true })
  actual_start_date: Date;

  @Column({ type: 'timestamp', nullable: true })
  actual_end_date: Date;

  @Column({ type: 'uuid', nullable: true })
  @Index()
  assigned_to_id: string;

  @ManyToOne(() => User, { nullable: true })
  @JoinColumn({ name: 'assigned_to_id' })
  assigned_to: User;

  @Column({ type: 'uuid', nullable: true })
  @Index()
  created_by_id: string;

  @ManyToOne(() => User, { nullable: true })
  @JoinColumn({ name: 'created_by_id' })
  created_by: User;

  @Column({ type: 'uuid', nullable: true })
  @Index()
  released_by_id: string;

  @ManyToOne(() => User, { nullable: true })
  @JoinColumn({ name: 'released_by_id' })
  released_by: User;

  @Column({ type: 'uuid', nullable: true })
  @Index()
  completed_by_id: string;

  @ManyToOne(() => User, { nullable: true })
  @JoinColumn({ name: 'completed_by_id' })
  completed_by: User;

  @Column({ type: 'timestamp', nullable: true })
  released_at: Date;

  @Column({ type: 'timestamp', nullable: true })
  completed_at: Date;

  @Column({ type: 'uuid' })
  @Index()
  organization_id: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ type: 'text', nullable: true })
  notes: string;

  @Column({ type: 'jsonb', nullable: true })
  specifications: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  metadata: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  custom_fields: Record<string, any>;

  @Column({ type: 'decimal', precision: 18, scale: 4, default: 0 })
  estimated_cost: number;

  @Column({ type: 'decimal', precision: 18, scale: 4, default: 0 })
  actual_cost: number;

  @Column({ type: 'decimal', precision: 18, scale: 4, default: 0 })
  material_cost: number;

  @Column({ type: 'decimal', precision: 18, scale: 4, default: 0 })
  labor_cost: number;

  @Column({ type: 'decimal', precision: 18, scale: 4, default: 0 })
  overhead_cost: number;

  @Column({ type: 'int', default: 0 })
  total_operations: number;

  @Column({ type: 'int', default: 0 })
  completed_operations: number;

  @Column({ type: 'int', default: 0 })
  total_labor_hours: number;

  @Column({ type: 'int', default: 0 })
  actual_labor_hours: number;

  @Column({ type: 'boolean', default: false })
  is_make_to_order: boolean;

  @Column({ type: 'uuid', nullable: true })
  @Index()
  sales_order_id: string;

  @Column({ type: 'varchar', length: 100, nullable: true })
  sales_order_number: string;

  @Column({ type: 'uuid', nullable: true })
  @Index()
  parent_work_order_id: string;

  @ManyToOne(() => WorkOrder, { nullable: true })
  @JoinColumn({ name: 'parent_work_order_id' })
  parent_work_order: WorkOrder;

  @OneToMany(() => WorkOrder, (wo) => wo.parent_work_order)
  child_work_orders: WorkOrder[];

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;

  // Computed properties
  get progress_percentage(): number {
    if (this.planned_quantity === 0) return 0;
    return Math.round((this.produced_quantity / this.planned_quantity) * 100);
  }

  get is_overdue(): boolean {
    if (!this.planned_end_date || this.status === WorkOrderStatus.COMPLETED) return false;
    return new Date() > new Date(this.planned_end_date);
  }

  get yield_percentage(): number {
    const total = this.produced_quantity + this.scrap_quantity + this.rework_quantity;
    if (total === 0) return 0;
    return Math.round((this.produced_quantity / total) * 100 * 100) / 100;
  }

  get cost_variance(): number {
    return this.actual_cost - this.estimated_cost;
  }

  get cost_variance_percentage(): number {
    if (this.estimated_cost === 0) return 0;
    return Math.round((this.cost_variance / this.estimated_cost) * 100 * 100) / 100;
  }
}
