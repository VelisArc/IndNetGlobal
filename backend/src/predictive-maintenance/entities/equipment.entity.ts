import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
  OneToMany,
} from 'typeorm';
import { SensorReadingEntity } from './sensor-reading.entity';
import { MaintenanceTaskEntity } from './maintenance-task.entity';
import { FailurePredictionEntity } from './failure-prediction.entity';

export enum EquipmentType {
  FORKLIFT = 'forklift',
  CONVEYOR = 'conveyor',
  PALLET_JACK = 'pallet_jack',
  REACH_TRUCK = 'reach_truck',
  ORDER_PICKER = 'order_picker',
  AUTOMATED_GUIDED_VEHICLE = 'agv',
  CONVEYOR_BELT = 'conveyor_belt',
  SORTER = 'sorter',
  PACKAGING_MACHINE = 'packaging_machine',
  LABELING_MACHINE = 'labeling_machine',
  WEIGHING_SCALE = 'weighing_scale',
  DIMENSIONING_SYSTEM = 'dimensioning_system',
  HVAC = 'hvac',
  LIGHTING = 'lighting',
  SECURITY_SYSTEM = 'security_system',
  FIRE_SUPPRESSION = 'fire_suppression',
  RACKING_SYSTEM = 'racking_system',
  MEZZANINE = 'mezzanine',
  DOCK_LEVELER = 'dock_leveler',
  DOOR = 'door',
  OTHER = 'other',
}

export enum EquipmentStatus {
  OPERATIONAL = 'operational',
  WARNING = 'warning',
  CRITICAL = 'critical',
  MAINTENANCE = 'maintenance',
  OFFLINE = 'offline',
  DECOMMISSIONED = 'decommissioned',
}

export enum EquipmentCriticality {
  LOW = 'low',
  MEDIUM = 'medium',
  HIGH = 'high',
  CRITICAL = 'critical',
}

@Entity('pm_equipment')
@Index(['organization_id', 'status'])
@Index(['warehouse_id', 'type'])
@Index(['asset_tag'], { unique: true })
@Index(['serial_number'])
export class EquipmentEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organization_id: string;

  @Column({ type: 'uuid', nullable: true })
  warehouse_id: string;

  @Column({ length: 100, unique: true })
  asset_tag: string;

  @Column({ length: 200 })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({
    type: 'enum',
    enum: EquipmentType,
  })
  type: EquipmentType;

  @Column({ length: 100, nullable: true })
  manufacturer: string;

  @Column({ length: 100, nullable: true })
  model: string;

  @Column({ length: 100, nullable: true })
  serial_number: string;

  @Column({ nullable: true })
  manufacture_date: Date;

  @Column({ nullable: true })
  installation_date: Date;

  @Column({ nullable: true })
  warranty_expiry: Date;

  @Column({
    type: 'enum',
    enum: EquipmentStatus,
    default: EquipmentStatus.OPERATIONAL,
  })
  status: EquipmentStatus;

  @Column({
    type: 'enum',
    enum: EquipmentCriticality,
    default: EquipmentCriticality.MEDIUM,
  })
  criticality: EquipmentCriticality;

  @Column({ type: 'jsonb', nullable: true })
  location: {
    zone: string;
    aisle?: string;
    position?: string;
    coordinates?: { x: number; y: number; z: number };
  };

  @Column({ type: 'jsonb', nullable: true })
  specifications: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  operating_parameters: {
    max_load_kg?: number;
    max_speed_mps?: number;
    operating_temperature_min_c?: number;
    operating_temperature_max_c?: number;
    voltage_v?: number;
    current_a?: number;
    power_kw?: number;
    duty_cycle_percent?: number;
  };

  @Column({ type: 'jsonb', nullable: true })
  sensor_config: {
    sensors: Array<{
      sensor_id: string;
      type: string;
      location: string;
      unit: string;
      sampling_rate_hz: number;
      thresholds: {
        warning_min?: number;
        warning_max?: number;
        critical_min?: number;
        critical_max?: number;
      };
    }>;
  };

  @Column({ type: 'jsonb', nullable: true })
  maintenance_config: {
    preventive_interval_days?: number;
    preventive_interval_hours?: number;
    lubrication_interval_days?: number;
    inspection_checklist?: string[];
    required_skills?: string[];
    estimated_duration_hours?: number;
    preferred_vendor?: string;
  };

  @Column({ nullable: true })
  last_maintenance_at: Date;

  @Column({ nullable: true })
  next_maintenance_due: Date;

  @Column({ default: 0 })
  total_operating_hours: number;

  @Column({ default: 0 })
  hours_since_maintenance: number;

  @Column({ default: 0 })
  total_failures: number;

  @Column({ default: 0 })
  mtbf_hours: number; // Mean Time Between Failures

  @Column({ default: 0 })
  mttr_hours: number; // Mean Time To Repair

  @Column({ type: 'jsonb', nullable: true })
  health_score: {
    overall: number; // 0-100
    mechanical: number;
    electrical: number;
    software: number;
    last_calculated: Date;
  };

  @Column({ type: 'jsonb', nullable: true })
  metadata: Record<string, any>;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;

  @OneToMany(() => SensorReadingEntity, (s) => s.equipment)
  sensor_readings: SensorReadingEntity[];

  @OneToMany(() => MaintenanceTaskEntity, (m) => m.equipment)
  maintenance_tasks: MaintenanceTaskEntity[];

  @OneToMany(() => FailurePredictionEntity, (f) => f.equipment)
  failure_predictions: FailurePredictionEntity[];
}