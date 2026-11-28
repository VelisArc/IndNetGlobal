import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  ManyToOne,
  JoinColumn,
  Index,
} from 'typeorm';
import { Organization } from '../../iam/entities/organization.entity';
import { User } from '../../iam/entities/user.entity';
import { Wave } from './wave.entity';
import { Location } from './location.entity';
import { Product } from '../../catalog/entities/product.entity';
import { WMSInventory } from './inventory.entity';

export enum WaveTaskType {
  PICK = 'pick',
  PUTAWAY = 'putaway',
  REPLENISH = 'replenish',
  PACK = 'pack',
  STAGE = 'stage',
  LOAD = 'load',
  COUNT = 'count',
  KIT = 'kit',
  MOVE = 'move',
}

export enum WaveTaskStatus {
  PENDING = 'pending',
  ASSIGNED = 'assigned',
  IN_PROGRESS = 'in_progress',
  COMPLETED = 'completed',
  CANCELLED = 'cancelled',
  ON_HOLD = 'on_hold',
  FAILED = 'failed',
}

export enum WaveTaskPriority {
  LOW = 'low',
  NORMAL = 'normal',
  HIGH = 'high',
  URGENT = 'urgent',
}

@Entity('wave_tasks')
@Index(['wave_id', 'task_number'])
@Index(['wave_id', 'status'])
@Index(['wave_id', 'assigned_to_id'])
@Index(['wave_id', 'type'])
@Index(['organization_id', 'assigned_to_id', 'status'])
export class WaveTask {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', length: 50 })
  task_number: string;

  @Column({ type: 'varchar', length: 255 })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({
    type: 'enum',
    enum: WaveTaskType,
  })
  type: WaveTaskType;

  @Column({
    type: 'enum',
    enum: WaveTaskStatus,
    default: WaveTaskStatus.PENDING,
  })
  status: WaveTaskStatus;

  @Column({
    type: 'enum',
    enum: WaveTaskPriority,
    default: WaveTaskPriority.NORMAL,
  })
  priority: WaveTaskPriority;

  @Column({ type: 'uuid', nullable: true })
  @Index()
  wave_id: string;

  @ManyToOne(() => Wave, (wave) => wave.tasks, { nullable: true })
  @JoinColumn({ name: 'wave_id' })
  wave: Wave;

  @Column({ type: 'uuid', nullable: true })
  @Index()
  order_id: string;

  @Column({ type: 'varchar', length: 50, nullable: true })
  order_number: string;

  @Column({ type: 'uuid', nullable: true })
  @Index()
  order_line_id: string;

  @Column({ type: 'int', nullable: true })
  order_line_number: number;

  @Column({ type: 'uuid', nullable: true })
  @Index()
  product_id: string;

  @ManyToOne(() => Product, { nullable: true })
  @JoinColumn({ name: 'product_id' })
  product: Product;

  @Column({ type: 'varchar', length: 100, nullable: true })
  product_name: string;

  @Column({ type: 'varchar', length: 100, nullable: true })
  product_sku: string;

  @Column({ type: 'decimal', precision: 18, scale: 4, default: 0 })
  quantity: number;

  @Column({ type: 'decimal', precision: 18, scale: 4, default: 0 })
  quantity_completed: number;

  @Column({ type: 'varchar', length: 50, nullable: true })
  unit_of_measure: string;

  @Column({ type: 'uuid', nullable: true })
  @Index()
  source_location_id: string;

  @ManyToOne(() => Location, { nullable: true })
  @JoinColumn({ name: 'source_location_id' })
  source_location: Location;

  @Column({ type: 'uuid', nullable: true })
  @Index()
  destination_location_id: string;

  @ManyToOne(() => Location, { nullable: true })
  @JoinColumn({ name: 'destination_location_id' })
  destination_location: Location;

  @Column({ type: 'uuid', nullable: true })
  @Index()
  inventory_id: string;

  @ManyToOne(() => WMSInventory, { nullable: true })
  @JoinColumn({ name: 'inventory_id' })
  inventory: WMSInventory;

  @Column({ type: 'varchar', length: 100, nullable: true })
  lot_number: string;

  @Column({ type: 'varchar', length: 100, nullable: true })
  serial_number: string;

  @Column({ type: 'uuid', nullable: true })
  @Index()
  assigned_to_id: string;

  @ManyToOne(() => User, { nullable: true })
  @JoinColumn({ name: 'assigned_to_id' })
  assigned_to: User;

  @Column({ type: 'timestamp', nullable: true })
  assigned_at: Date;

  @Column({ type: 'timestamp', nullable: true })
  started_at: Date;

  @Column({ type: 'timestamp', nullable: true })
  completed_at: Date;

  @Column({ type: 'int', nullable: true })
  estimated_duration_minutes: number;

  @Column({ type: 'int', nullable: true })
  actual_duration_minutes: number;

  @Column({ type: 'text', nullable: true })
  instructions: string;

  @Column({ type: 'text', nullable: true })
  notes: string;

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

  // Computed properties
  get quantity_remaining(): number {
    return this.quantity - this.quantity_completed;
  }

  get completion_percentage(): number {
    if (this.quantity === 0) return 0;
    return (this.quantity_completed / this.quantity) * 100;
  }

  get is_completed(): boolean {
    return this.status === WaveTaskStatus.COMPLETED;
  }

  get is_overdue(): boolean {
    if (!this.wave?.planned_end_time || this.is_completed) return false;
    return new Date() > new Date(this.wave.planned_end_time);
  }
}

// Compatibility name used by the warehouse-advanced module.
export { WaveTask as WaveTaskEntity };
