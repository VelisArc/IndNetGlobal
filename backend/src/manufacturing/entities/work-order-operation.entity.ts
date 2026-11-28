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
} from 'typeorm';
import { WorkOrder } from './work-order.entity';
import { User } from '../../iam/entities/user.entity';
import { WorkCenter } from './work-center.entity';
import { Product } from '../../catalog/entities/product.entity';

export enum OperationStatus {
  PENDING = 'pending',
  QUEUED = 'queued',
  IN_PROGRESS = 'in_progress',
  ON_HOLD = 'on_hold',
  COMPLETED = 'completed',
  SKIPPED = 'skipped',
  CANCELLED = 'cancelled',
}

export enum OperationType {
  SETUP = 'setup',
  PROCESS = 'process',
  MOVE = 'move',
  WAIT = 'wait',
  INSPECTION = 'inspection',
  REWORK = 'rework',
}

@Entity('mfg_work_order_operations')
@Index(['work_order_id', 'sequence'])
@Index(['work_order_id', 'status'])
@Index(['work_center_id', 'status', 'planned_start_date'])
@Index(['assigned_to_id', 'status'])
@Index(['organization_id', 'status'])
export class WorkOrderOperation {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  @Index()
  work_order_id: string;

  @ManyToOne(() => WorkOrder, (wo) => wo.operations, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'work_order_id' })
  work_order: WorkOrder;

  @Column({ type: 'int' })
  sequence: number;

  @Column({ type: 'varchar', length: 255 })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ type: 'enum', enum: OperationType, default: OperationType.PROCESS })
  type: OperationType;

  @Column({ type: 'enum', enum: OperationStatus, default: OperationStatus.PENDING })
  status: OperationStatus;

  @Column({ type: 'uuid', nullable: true })
  @Index()
  work_center_id: string;

  @ManyToOne(() => WorkCenter, { nullable: true })
  @JoinColumn({ name: 'work_center_id' })
  work_center: WorkCenter;

  @Column({ type: 'uuid', nullable: true })
  @Index()
  assigned_to_id: string;

  @ManyToOne(() => User, { nullable: true })
  @JoinColumn({ name: 'assigned_to_id' })
  assigned_to: User;

  @Column({ type: 'decimal', precision: 18, scale: 4, default: 0 })
  planned_setup_time_minutes: number;

  @Column({ type: 'decimal', precision: 18, scale: 4, default: 0 })
  planned_run_time_per_unit_minutes: number;

  @Column({ type: 'decimal', precision: 18, scale: 4, default: 0 })
  planned_queue_time_minutes: number;

  @Column({ type: 'decimal', precision: 18, scale: 4, default: 0 })
  planned_move_time_minutes: number;

  @Column({ type: 'decimal', precision: 18, scale: 4, default: 0 })
  planned_wait_time_minutes: number;

  @Column({ type: 'decimal', precision: 18, scale: 4, default: 0 })
  actual_setup_time_minutes: number;

  @Column({ type: 'decimal', precision: 18, scale: 4, default: 0 })
  actual_run_time_minutes: number;

  @Column({ type: 'decimal', precision: 18, scale: 4, default: 0 })
  actual_queue_time_minutes: number;

  @Column({ type: 'decimal', precision: 18, scale: 4, default: 0 })
  actual_move_time_minutes: number;

  @Column({ type: 'decimal', precision: 18, scale: 4, default: 0 })
  actual_wait_time_minutes: number;

  @Column({ type: 'decimal', precision: 18, scale: 4, default: 0 })
  planned_quantity: number;

  @Column({ type: 'decimal', precision: 18, scale: 4, default: 0 })
  completed_quantity: number;

  @Column({ type: 'decimal', precision: 18, scale: 4, default: 0 })
  scrap_quantity: number;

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
  started_by_id: string;

  @ManyToOne(() => User, { nullable: true })
  @JoinColumn({ name: 'started_by_id' })
  started_by: User;

  @Column({ type: 'uuid', nullable: true })
  @Index()
  completed_by_id: string;

  @ManyToOne(() => User, { nullable: true })
  @JoinColumn({ name: 'completed_by_id' })
  completed_by: User;

  @Column({ type: 'uuid' })
  @Index()
  organization_id: string;

  @Column({ type: 'decimal', precision: 18, scale: 4, default: 0 })
  estimated_labor_cost: number;

  @Column({ type: 'decimal', precision: 18, scale: 4, default: 0 })
  actual_labor_cost: number;

  @Column({ type: 'decimal', precision: 18, scale: 4, default: 0 })
  estimated_overhead_cost: number;

  @Column({ type: 'decimal', precision: 18, scale: 4, default: 0 })
  actual_overhead_cost: number;

  @Column({ type: 'jsonb', nullable: true })
  setup_instructions: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  process_instructions: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  quality_checkpoints: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  tooling_requirements: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  metadata: Record<string, any>;

  @Column({ type: 'boolean', default: false })
  is_critical_path: boolean;

  @Column({ type: 'boolean', default: false })
  is_milestone: boolean;

  @Column({ type: 'int', default: 0 })
  dependency_count: number;

  @Column({ type: 'jsonb', nullable: true })
  dependencies: string[];

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;

  @OneToMany(() => WorkOrderOperationLabor, (labor) => labor.operation)
  labor_entries: WorkOrderOperationLabor[];

  @OneToMany(() => WorkOrderOperationMaterial, (material) => material.operation)
  material_entries: WorkOrderOperationMaterial[];

  // Computed properties
  get total_planned_time_minutes(): number {
    return (
      this.planned_setup_time_minutes +
      this.planned_run_time_per_unit_minutes * this.planned_quantity +
      this.planned_queue_time_minutes +
      this.planned_move_time_minutes +
      this.planned_wait_time_minutes
    );
  }

  get total_actual_time_minutes(): number {
    return (
      this.actual_setup_time_minutes +
      this.actual_run_time_minutes +
      this.actual_queue_time_minutes +
      this.actual_move_time_minutes +
      this.actual_wait_time_minutes
    );
  }

  get progress_percentage(): number {
    if (this.planned_quantity === 0) return 0;
    return Math.round((this.completed_quantity / this.planned_quantity) * 100);
  }

  get efficiency_percentage(): number {
    if (this.total_planned_time_minutes === 0) return 0;
    return Math.round((this.total_planned_time_minutes / this.total_actual_time_minutes) * 100 * 100) / 100;
  }

  get is_overdue(): boolean {
    if (!this.planned_end_date || this.status === OperationStatus.COMPLETED) return false;
    return new Date() > new Date(this.planned_end_date);
  }

  get can_start(): boolean {
    return this.status === OperationStatus.PENDING && this.dependencies?.every((dep) => {
      // Would check if dependency is completed
      return true;
    });
  }
}

@Entity('mfg_work_order_operation_labor')
@Index(['operation_id', 'user_id'])
@Index(['organization_id', 'date'])
export class WorkOrderOperationLabor {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  @Index()
  operation_id: string;

  @ManyToOne(() => WorkOrderOperation, (op) => op.labor_entries)
  @JoinColumn({ name: 'operation_id' })
  operation: WorkOrderOperation;

  @Column({ type: 'uuid' })
  @Index()
  user_id: string;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'user_id' })
  user: User;

  @Column({ type: 'date' })
  @Index()
  date: Date;

  @Column({ type: 'decimal', precision: 18, scale: 2, default: 0 })
  hours: number;

  @Column({ type: 'decimal', precision: 18, scale: 4, default: 0 })
  hourly_rate: number;

  @Column({ type: 'decimal', precision: 18, scale: 4, default: 0 })
  total_cost: number;

  @Column({ type: 'varchar', length: 50, nullable: true })
  labor_type: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ type: 'uuid' })
  @Index()
  organization_id: string;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}

@Entity('mfg_work_order_operation_material')
@Index(['operation_id', 'product_id'])
@Index(['organization_id', 'status'])
export class WorkOrderOperationMaterial {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  @Index()
  operation_id: string;

  @ManyToOne(() => WorkOrderOperation, (op) => op.material_entries)
  @JoinColumn({ name: 'operation_id' })
  operation: WorkOrderOperation;

  @Column({ type: 'uuid' })
  @Index()
  product_id: string;

  @ManyToOne(() => Product)
  @JoinColumn({ name: 'product_id' })
  product: Product;

  @Column({ type: 'decimal', precision: 18, scale: 4 })
  planned_quantity: number;

  @Column({ type: 'decimal', precision: 18, scale: 4, default: 0 })
  issued_quantity: number;

  @Column({ type: 'decimal', precision: 18, scale: 4, default: 0 })
  consumed_quantity: number;

  @Column({ type: 'decimal', precision: 18, scale: 4, default: 0 })
  returned_quantity: number;

  @Column({ type: 'decimal', precision: 18, scale: 4, default: 0 })
  scrap_quantity: number;

  @Column({ type: 'varchar', length: 20, default: 'EA' })
  unit_of_measure: string;

  @Column({ type: 'decimal', precision: 18, scale: 4, default: 0 })
  unit_cost: number;

  @Column({ type: 'decimal', precision: 18, scale: 4, default: 0 })
  total_cost: number;

  @Column({ type: 'varchar', length: 50, default: 'DIRECT' })
  material_type: string;

  @Column({ type: 'enum', enum: ['PLANNED', 'ISSUED', 'CONSUMED', 'RETURNED', 'SCRAPPED'], default: 'PLANNED' })
  status: string;

  @Column({ type: 'uuid', nullable: true })
  @Index()
  lot_id: string;

  @Column({ type: 'jsonb', nullable: true })
  metadata: Record<string, any>;

  @Column({ type: 'uuid' })
  @Index()
  organization_id: string;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}