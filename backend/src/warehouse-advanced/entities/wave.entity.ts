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
import { Organization } from '../../iam/entities/organization.entity';
import { Warehouse } from '../../wms/entities/warehouse.entity';
import { User } from '../../iam/entities/user.entity';
import { WorkOrder } from '../../manufacturing/entities/work-order.entity';
import { Shipment } from '../../transportation/entities/shipment.entity';

export enum WaveStatus {
  DRAFT = 'draft',
  PLANNED = 'planned',
  RELEASED = 'released',
  IN_PROGRESS = 'in_progress',
  COMPLETED = 'completed',
  CANCELLED = 'cancelled',
}

export enum WaveType {
  OUTBOUND = 'outbound',
  INBOUND = 'inbound',
  REPLENISHMENT = 'replenishment',
  PICKING = 'picking',
  PACKING = 'packing',
  CROSS_DOCK = 'cross_dock',
  INVENTORY = 'inventory',
  MIXED = 'mixed',
}

export enum WavePriority {
  LOW = 'low',
  NORMAL = 'normal',
  HIGH = 'high',
  URGENT = 'urgent',
}

@Entity('wms_waves')
@Index(['organization_id', 'status'])
@Index(['organization_id', 'wave_type', 'status'])
@Index(['warehouse_id', 'status'])
@Index(['wave_number', 'organization_id'], { unique: true })
@Index(['planned_start_date', 'status'])
export class Wave {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', length: 50 })
  @Index()
  wave_number: string;

  @Column({ type: 'varchar', length: 255 })
  name: string;

  @Column({ type: 'enum', enum: WaveType })
  wave_type: WaveType;

  @Column({ type: 'enum', enum: WaveStatus, default: WaveStatus.DRAFT })
  status: WaveStatus;

  @Column({ type: 'enum', enum: WavePriority, default: WavePriority.NORMAL })
  priority: WavePriority;

  @Column({ type: 'uuid' })
  @Index()
  warehouse_id: string;

  @ManyToOne(() => Warehouse)
  @JoinColumn({ name: 'warehouse_id' })
  warehouse: Warehouse;

  @Column({ type: 'timestamp', nullable: true })
  @Index()
  planned_start_date: Date;

  @Column({ type: 'timestamp', nullable: true })
  planned_end_date: Date;

  @Column({ type: 'timestamp', nullable: true })
  actual_start_date: Date;

  @Column({ type: 'timestamp', nullable: true })
  actual_end_date: Date;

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

  @Column({ type: 'int', default: 0 })
  total_orders: number;

  @Column({ type: 'int', default: 0 })
  total_lines: number;

  @Column({ type: 'decimal', precision: 18, scale: 4, default: 0 })
  total_quantity: number;

  @Column({ type: 'decimal', precision: 18, scale: 4, default: 0 })
  total_weight: number;

  @Column({ type: 'decimal', precision: 18, scale: 4, default: 0 })
  total_volume: number;

  @Column({ type: 'int', default: 0 })
  completed_orders: number;

  @Column({ type: 'int', default: 0 })
  completed_lines: number;

  @Column({ type: 'decimal', precision: 18, scale: 4, default: 0 })
  completed_quantity: number;

  @Column({ type: 'jsonb', nullable: true })
  selection_criteria: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  metadata: Record<string, any>;

  @Column({ type: 'uuid' })
  @Index()
  organization_id: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;

  @OneToMany(() => WaveOrder, (wo) => wo.wave)
  orders: WaveOrder[];

  @OneToMany(() => WaveTask, (task) => task.wave)
  tasks: WaveTask[];

  get progress_percentage(): number {
    if (this.total_orders === 0) return 0;
    return Math.round((this.completed_orders / this.total_orders) * 100);
  }

  get is_overdue(): boolean {
    if (!this.planned_end_date || this.status === WaveStatus.COMPLETED) return false;
    return new Date() > new Date(this.planned_end_date);
  }
}

// Compatibility name used by the warehouse-advanced services and module.
export { Wave as WaveEntity };

@Entity('wms_wave_orders')
@Index(['wave_id', 'order_id'])
@Index(['organization_id', 'status'])
export class WaveOrder {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  @Index()
  wave_id: string;

  @ManyToOne(() => Wave, (w) => w.orders, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'wave_id' })
  wave: Wave;

  @Column({ type: 'uuid' })
  @Index()
  order_id: string;

  @Column({ type: 'varchar', length: 50 })
  order_type: string;

  @Column({ type: 'varchar', length: 100 })
  order_number: string;

  @Column({ type: 'enum', enum: ['PENDING', 'ALLOCATED', 'PICKING', 'PACKED', 'SHIPPED', 'COMPLETED', 'CANCELLED'], default: 'PENDING' })
  status: string;

  @Column({ type: 'int', default: 0 })
  total_lines: number;

  @Column({ type: 'int', default: 0 })
  completed_lines: number;

  @Column({ type: 'decimal', precision: 18, scale: 4, default: 0 })
  total_quantity: number;

  @Column({ type: 'decimal', precision: 18, scale: 4, default: 0 })
  completed_quantity: number;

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

@Entity('wms_wave_tasks')
@Index(['wave_id', 'task_type', 'status'])
@Index(['assigned_to_id', 'status'])
@Index(['organization_id', 'status'])
export class WaveTask {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  @Index()
  wave_id: string;

  @ManyToOne(() => Wave, (w) => w.tasks, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'wave_id' })
  wave: Wave;

  @Column({ type: 'enum', enum: ['PICK', 'PACK', 'REPLENISH', 'PUTAWAY', 'COUNT', 'MOVE', 'LOAD', 'UNLOAD', 'STAGE', 'LABEL'] })
  task_type: string;

  @Column({ type: 'varchar', length: 255 })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ type: 'enum', enum: ['PENDING', 'ASSIGNED', 'IN_PROGRESS', 'COMPLETED', 'FAILED', 'CANCELLED'], default: 'PENDING' })
  status: string;

  @Column({ type: 'int', default: 0 })
  sequence: number;

  @Column({ type: 'uuid', nullable: true })
  @Index()
  location_id: string;

  @Column({ type: 'uuid', nullable: true })
  @Index()
  to_location_id: string;

  @Column({ type: 'uuid', nullable: true })
  @Index()
  product_id: string;

  @Column({ type: 'decimal', precision: 18, scale: 4, default: 0 })
  quantity: number;

  @Column({ type: 'decimal', precision: 18, scale: 4, default: 0 })
  completed_quantity: number;

  @Column({ type: 'uuid', nullable: true })
  @Index()
  assigned_to_id: string;

  @ManyToOne(() => User, { nullable: true })
  @JoinColumn({ name: 'assigned_to_id' })
  assigned_to: User;

  @Column({ type: 'timestamp', nullable: true })
  started_at: Date;

  @Column({ type: 'timestamp', nullable: true })
  completed_at: Date;

  @Column({ type: 'decimal', precision: 18, scale: 4, default: 0 })
  estimated_duration_minutes: number;

  @Column({ type: 'decimal', precision: 18, scale: 4, default: 0 })
  actual_duration_minutes: number;

  @Column({ type: 'jsonb', nullable: true })
  instructions: Record<string, any>;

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

export { WaveTask as WaveTaskEntity };

export enum TaskInterleavingType {
  NONE = 'none',
  PICK_AND_PACK = 'pick_and_pack',
  PICK_AND_REPLENISH = 'pick_and_replenish',
  PICK_AND_PUTAWAY = 'pick_and_putaway',
  FULL_INTERLEAVING = 'full_interleaving',
}

export enum LaborType {
  DIRECT = 'direct',
  INDIRECT = 'indirect',
  OVERTIME = 'overtime',
  CONTRACT = 'contract',
  TEMPORARY = 'temporary',
}

@Entity('wms_labor_management')
@Index(['organization_id', 'user_id', 'date'])
@Index(['organization_id', 'date'])
@Index(['warehouse_id', 'date'])
export class LaborManagement {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  @Index()
  user_id: string;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'user_id' })
  user: User;

  @Column({ type: 'uuid' })
  @Index()
  warehouse_id: string;

  @ManyToOne(() => Warehouse)
  @JoinColumn({ name: 'warehouse_id' })
  warehouse: Warehouse;

  @Column({ type: 'date' })
  @Index()
  date: Date;

  @Column({ type: 'enum', enum: LaborType, default: LaborType.DIRECT })
  labor_type: LaborType;

  @Column({ type: 'decimal', precision: 18, scale: 2, default: 0 })
  scheduled_hours: number;

  @Column({ type: 'decimal', precision: 18, scale: 2, default: 0 })
  actual_hours: number;

  @Column({ type: 'decimal', precision: 18, scale: 2, default: 0 })
  overtime_hours: number;

  @Column({ type: 'decimal', precision: 18, scale: 2, default: 0 })
  break_hours: number;

  @Column({ type: 'decimal', precision: 18, scale: 2, default: 0 })
  productive_hours: number;

  @Column({ type: 'decimal', precision: 18, scale: 2, default: 0 })
  non_productive_hours: number;

  @Column({ type: 'decimal', precision: 18, scale: 2, default: 0 })
  hourly_rate: number;

  @Column({ type: 'decimal', precision: 18, scale: 4, default: 0 })
  total_cost: number;

  @Column({ type: 'jsonb', nullable: true })
  activity_breakdown: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  task_assignments: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  metadata: Record<string, any>;

  @Column({ type: 'uuid' })
  @Index()
  organization_id: string;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;

  get utilization_percentage(): number {
    if (this.scheduled_hours === 0) return 0;
    return Math.round((this.productive_hours / this.scheduled_hours) * 100 * 100) / 100;
  }

  get productivity_percentage(): number {
    if (this.actual_hours === 0) return 0;
    return Math.round((this.productive_hours / this.actual_hours) * 100 * 100) / 100;
  }
}

export enum SlottingStrategy {
  RANDOM = 'random',
  ABC = 'abc',
  VELOCITY = 'velocity',
  FAMILY = 'family',
  WEIGHT_BASED = 'weight_based',
  CUBE_BASED = 'cube_based',
  HYBRID = 'hybrid',
  AI_OPTIMIZED = 'ai_optimized',
}

@Entity('wms_slotting')
@Index(['organization_id', 'warehouse_id', 'product_id'])
@Index(['location_id'])
export class Slotting {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  @Index()
  warehouse_id: string;

  @ManyToOne(() => Warehouse)
  @JoinColumn({ name: 'warehouse_id' })
  warehouse: Warehouse;

  @Column({ type: 'uuid' })
  @Index()
  product_id: string;

  @Column({ type: 'uuid', nullable: true })
  @Index()
  location_id: string;

  @Column({ type: 'uuid', nullable: true })
  @Index()
  preferred_zone_id: string;

  @Column({ type: 'enum', enum: SlottingStrategy, default: SlottingStrategy.ABC })
  strategy: SlottingStrategy;

  @Column({ type: 'varchar', length: 10, nullable: true })
  abc_class: string;

  @Column({ type: 'decimal', precision: 18, scale: 4, default: 0 })
  velocity_rank: number;

  @Column({ type: 'decimal', precision: 18, scale: 4, default: 0 })
  annual_picks: number;

  @Column({ type: 'decimal', precision: 18, scale: 4, default: 0 })
  annual_quantity: number;

  @Column({ type: 'decimal', precision: 18, scale: 4, default: 0 })
  cube_per_unit: number;

  @Column({ type: 'decimal', precision: 18, scale: 4, default: 0 })
  weight_per_unit: number;

  @Column({ type: 'decimal', precision: 18, scale: 4, default: 0 })
  optimal_quantity: number;

  @Column({ type: 'decimal', precision: 18, scale: 4, default: 0 })
  current_quantity: number;

  @Column({ type: 'decimal', precision: 18, scale: 4, default: 0 })
  travel_distance_reduction: number;

  @Column({ type: 'boolean', default: false })
  is_optimal: boolean;

  @Column({ type: 'jsonb', nullable: true })
  constraints: Record<string, any>;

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

export enum VoiceCommandType {
  NAVIGATE = 'navigate',
  PICK = 'pick',
  CONFIRM = 'confirm',
  SHORT_PICK = 'short_pick',
  OVER_PICK = 'over_pick',
  DAMAGE = 'damage',
  SKIP = 'skip',
  REPEAT = 'repeat',
  HELP = 'help',
  EMERGENCY = 'emergency',
}

@Entity('wms_voice_directed')
@Index(['organization_id', 'user_id', 'session_start'])
export class VoiceDirectedSession {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  @Index()
  user_id: string;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'user_id' })
  user: User;

  @Column({ type: 'uuid' })
  @Index()
  warehouse_id: string;

  @ManyToOne(() => Warehouse)
  @JoinColumn({ name: 'warehouse_id' })
  warehouse: Warehouse;

  @Column({ type: 'uuid', nullable: true })
  @Index()
  task_id: string;

  @Column({ type: 'timestamp' })
  session_start: Date;

  @Column({ type: 'timestamp', nullable: true })
  session_end: Date;

  @Column({ type: 'int', default: 0 })
  total_commands: number;

  @Column({ type: 'int', default: 0 })
  successful_commands: number;

  @Column({ type: 'int', default: 0 })
  failed_commands: number;

  @Column({ type: 'int', default: 0 })
  retries: number;

  @Column({ type: 'decimal', precision: 18, scale: 4, default: 0 })
  total_duration_seconds: number;

  @Column({ type: 'decimal', precision: 18, scale: 4, default: 0 })
  productive_duration_seconds: number;

  @Column({ type: 'jsonb', nullable: true })
  command_log: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  error_log: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  metadata: Record<string, any>;

  @Column({ type: 'uuid' })
  @Index()
  organization_id: string;

  @CreateDateColumn()
  created_at: Date;

  get accuracy_percentage(): number {
    if (this.total_commands === 0) return 0;
    return Math.round((this.successful_commands / this.total_commands) * 100 * 100) / 100;
  }
}
