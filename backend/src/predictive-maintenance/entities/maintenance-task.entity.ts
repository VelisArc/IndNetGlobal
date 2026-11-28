import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
  ManyToOne,
  JoinColumn,
} from 'typeorm';
import { EquipmentEntity } from './equipment.entity';

export enum MaintenanceType {
  PREVENTIVE = 'preventive',
  PREDICTIVE = 'predictive',
  CORRECTIVE = 'corrective',
  CONDITION_BASED = 'condition_based',
  EMERGENCY = 'emergency',
  INSPECTION = 'inspection',
  CALIBRATION = 'calibration',
  LUBRICATION = 'lubrication',
  REPLACEMENT = 'replacement',
  OVERHAUL = 'overhaul',
}

export enum MaintenanceStatus {
  SCHEDULED = 'scheduled',
  ASSIGNED = 'assigned',
  IN_PROGRESS = 'in_progress',
  ON_HOLD = 'on_hold',
  COMPLETED = 'completed',
  CANCELLED = 'cancelled',
  OVERDUE = 'overdue',
}

export enum MaintenancePriority {
  LOW = 1,
  MEDIUM = 2,
  HIGH = 3,
  URGENT = 4,
  EMERGENCY = 5,
}

@Entity('pm_maintenance_tasks')
@Index(['equipment_id', 'status'])
@Index(['assigned_to', 'status'])
@Index(['scheduled_at', 'status'])
@Index(['priority', 'scheduled_at'])
export class MaintenanceTaskEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  equipment_id: string;

  @ManyToOne(() => EquipmentEntity, (e) => e.maintenance_tasks, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'equipment_id' })
  equipment: EquipmentEntity;

  @Column({ type: 'uuid', nullable: true })
  schedule_id: string;

  @Column({ type: 'uuid', nullable: true })
  prediction_id: string;

  @Column({ length: 200 })
  title: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({
    type: 'enum',
    enum: MaintenanceType,
  })
  type: MaintenanceType;

  @Column({
    type: 'enum',
    enum: MaintenanceStatus,
    default: MaintenanceStatus.SCHEDULED,
  })
  status: MaintenanceStatus;

  @Column({
    type: 'enum',
    enum: MaintenancePriority,
    default: MaintenancePriority.MEDIUM,
  })
  priority: MaintenancePriority;

  @Column({ nullable: true })
  scheduled_at: Date;

  @Column({ nullable: true })
  started_at: Date;

  @Column({ nullable: true })
  completed_at: Date;

  @Column({ nullable: true })
  due_at: Date;

  @Column({ type: 'uuid', nullable: true })
  assigned_to: string;

  @Column({ length: 100, nullable: true })
  assigned_to_name: string;

  @Column({ type: 'uuid', nullable: true })
  created_by: string;

  @Column({ length: 100, nullable: true })
  created_by_name: string;

  @Column({ type: 'jsonb', nullable: true })
  checklist: Array<{
    id: string;
    item: string;
    required: boolean;
    completed: boolean;
    completed_at?: Date;
    completed_by?: string;
    notes?: string;
  }>;

  @Column({ type: 'jsonb', nullable: true })
  parts_required: Array<{
    part_number: string;
    part_name: string;
    quantity: number;
    unit: string;
    estimated_cost: number;
    vendor?: string;
    available: boolean;
  }>;

  @Column({ type: 'jsonb', nullable: true })
  parts_used: Array<{
    part_number: string;
    part_name: string;
    quantity: number;
    unit: string;
    actual_cost: number;
    lot_number?: string;
  }>;

  @Column({ type: 'jsonb', nullable: true })
  labor: {
    technicians: Array<{
      user_id: string;
      name: string;
      hours: number;
      rate: number;
    }>;
    total_hours: number;
    total_cost: number;
  };

  @Column({ type: 'jsonb', nullable: true })
  findings: {
    condition: 'good' | 'fair' | 'poor' | 'critical';
    observations: string[];
    measurements: Array<{ parameter: string; value: number; unit: string; spec_min?: number; spec_max?: number; passed: boolean }>;
    recommendations: string[];
    photos: string[];
  };

  @Column({ type: 'jsonb', nullable: true })
  downtime: {
    planned_hours: number;
    actual_hours: number;
    start_time: Date;
    end_time: Date;
    reason: string;
  };

  @Column({ default: 0 })
  estimated_cost: number;

  @Column({ default: 0 })
  actual_cost: number;

  @Column({ nullable: true })
  next_maintenance_due: Date;

  @Column({ type: 'jsonb', nullable: true })
  metadata: Record<string, any>;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}