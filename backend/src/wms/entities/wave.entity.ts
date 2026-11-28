import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  ManyToOne,
  JoinColumn,
  OneToMany,
  Index,
} from 'typeorm';
import { Organization } from '../../iam/entities/organization.entity';
import { User } from '../../iam/entities/user.entity';
import { Warehouse } from './warehouse.entity';
import { WaveTask } from './wave-task.entity';

export enum WaveType {
  PICKING = 'picking',
  REPLENISHMENT = 'replenishment',
  PUTAWAY = 'putaway',
  LOADING = 'loading',
  CYCLE_COUNT = 'cycle_count',
  KITTING = 'kitting',
}

export enum WaveStatus {
  PLANNED = 'planned',
  RELEASED = 'released',
  IN_PROGRESS = 'in_progress',
  COMPLETED = 'completed',
  CANCELLED = 'cancelled',
  ON_HOLD = 'on_hold',
}

export enum WavePriority {
  LOW = 'low',
  NORMAL = 'normal',
  HIGH = 'high',
  URGENT = 'urgent',
  CRITICAL = 'critical',
}

@Entity('waves')
@Index(['organization_id', 'wave_number'], { unique: true })
@Index(['organization_id', 'status'])
@Index(['organization_id', 'type'])
@Index(['organization_id', 'warehouse_id'])
@Index(['organization_id', 'planned_start_time'])
export class Wave {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', length: 50 })
  @Index()
  wave_number: string;

  @Column({ type: 'varchar', length: 255 })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({
    type: 'enum',
    enum: WaveType,
  })
  type: WaveType;

  @Column({
    type: 'enum',
    enum: WaveStatus,
    default: WaveStatus.PLANNED,
  })
  status: WaveStatus;

  @Column({
    type: 'enum',
    enum: WavePriority,
    default: WavePriority.NORMAL,
  })
  priority: WavePriority;

  @Column({ type: 'uuid', nullable: true })
  @Index()
  warehouse_id: string;

  @ManyToOne(() => Warehouse, { nullable: true })
  @JoinColumn({ name: 'warehouse_id' })
  warehouse: Warehouse;

  @Column({ type: 'timestamp', nullable: true })
  planned_start_time: Date;

  @Column({ type: 'timestamp', nullable: true })
  planned_end_time: Date;

  @Column({ type: 'timestamp', nullable: true })
  actual_start_time: Date;

  @Column({ type: 'timestamp', nullable: true })
  actual_end_time: Date;

  @Column({ type: 'uuid', nullable: true })
  @Index()
  created_by_id: string;

  @ManyToOne(() => User, { nullable: true })
  @JoinColumn({ name: 'created_by_id' })
  created_by: User;

  @Column({ type: 'uuid', nullable: true })
  released_by_id: string;

  @ManyToOne(() => User, { nullable: true })
  @JoinColumn({ name: 'released_by_id' })
  released_by: User;

  @Column({ type: 'timestamp', nullable: true })
  released_at: Date;

  @Column({ type: 'int', default: 0 })
  total_orders: number;

  @Column({ type: 'int', default: 0 })
  total_lines: number;

  @Column({ type: 'int', default: 0 })
  total_units: number;

  @Column({ type: 'int', default: 0 })
  completed_orders: number;

  @Column({ type: 'int', default: 0 })
  completed_lines: number;

  @Column({ type: 'int', default: 0 })
  completed_units: number;

  @Column({ type: 'decimal', precision: 5, scale: 2, default: 0 })
  completion_percentage: number;

  @Column({ type: 'jsonb', nullable: true })
  selection_criteria: {
    order_types?: string[];
    priorities?: string[];
    customers?: string[];
    carriers?: string[];
    shipping_methods?: string[];
    date_range?: { start: Date; end: Date };
  };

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

  @OneToMany(() => WaveTask, (task) => task.wave)
  tasks: WaveTask[];

  // Computed properties
  get duration_minutes(): number | null {
    if (!this.actual_start_time || !this.actual_end_time) return null;
    const diffTime = new Date(this.actual_end_time).getTime() - new Date(this.actual_start_time).getTime();
    return Math.ceil(diffTime / (1000 * 60));
  }

  get is_completed(): boolean {
    return this.status === WaveStatus.COMPLETED;
  }

  get is_active(): boolean {
    return this.status === WaveStatus.RELEASED || this.status === WaveStatus.IN_PROGRESS;
  }
}