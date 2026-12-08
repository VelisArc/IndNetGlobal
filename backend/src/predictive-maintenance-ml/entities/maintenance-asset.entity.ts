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

export enum AssetType {
  VEHICLE = 'vehicle',
  MACHINERY = 'machinery',
  EQUIPMENT = 'equipment',
  HVAC = 'hvac',
  ELEVATOR = 'elevator',
  GENERATOR = 'generator',
  PUMP = 'pump',
  COMPRESSOR = 'compressor',
  ROBOT = 'robot',
  CONVEYOR = 'conveyor',
}

export enum AssetStatus {
  ACTIVE = 'active',
  INACTIVE = 'inactive',
  MAINTENANCE = 'maintenance',
  RETIRED = 'retired',
  DECOMMISSIONED = 'decommissioned',
}

export enum MaintenanceType {
  PREVENTIVE = 'preventive',
  PREDICTIVE = 'predictive',
  CORRECTIVE = 'corrective',
  INSPECTION = 'inspection',
  CALIBRATION = 'calibration',
}

export enum MaintenanceStatus {
  SCHEDULED = 'scheduled',
  IN_PROGRESS = 'in_progress',
  COMPLETED = 'completed',
  CANCELLED = 'cancelled',
  OVERDUE = 'overdue',
}

export enum HealthStatus {
  HEALTHY = 'healthy',
  WARNING = 'warning',
  CRITICAL = 'critical',
  FAILED = 'failed',
}

@Entity('maintenance_assets')
@Index(['organization_id', 'status'])
@Index(['asset_type'])
@Index(['health_status'])
@Index(['created_at'])
export class MaintenanceAsset {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organization_id: string;

  @Column({ type: 'uuid', nullable: true })
  created_by_id: string;

  @Column({ type: 'varchar' })
  asset_name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ type: 'enum', enum: AssetType })
  asset_type: AssetType;

  @Column({ type: 'enum', enum: AssetStatus, default: AssetStatus.ACTIVE })
  status: AssetStatus;

  @Column({ type: 'text', nullable: true })
  serial_number: string;

  @Column({ type: 'text', nullable: true })
  model_number: string;

  @Column({ type: 'text', nullable: true })
  manufacturer: string;

  @Column({ type: 'date', nullable: true })
  installation_date: Date;

  @Column({ type: 'text', nullable: true })
  location: string;

  @Column({ type: 'text', nullable: true })
  department: string;

  @Column({ type: 'enum', enum: HealthStatus, default: HealthStatus.HEALTHY })
  health_status: HealthStatus;

  @Column({ type: 'decimal', precision: 5, scale: 2, default: 0 })
  health_score: number;

  @Column({ type: 'jsonb', default: {} })
  specifications: any;

  @Column({ type: 'jsonb', default: [] })
  sensors: any[];

  @Column({ type: 'jsonb', default: {} })
  maintenance_history: any;

  @Column({ type: 'integer', default: 0 })
  total_maintenance_events: number;

  @Column({ type: 'integer', default: 0 })
  total_downtime_hours: number;

  @Column({ type: 'decimal', precision: 12, scale: 2, default: 0 })
  total_maintenance_cost: number;

  @Column({ type: 'timestamp with time zone', nullable: true })
  last_maintenance_at: Date;

  @Column({ type: 'timestamp with time zone', nullable: true })
  next_maintenance_due: Date;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'created_by_id' })
  created_by: User;
}

@Entity('maintenance_events')
@Index(['organization_id', 'asset_id'])
@Index(['maintenance_type'])
@Index(['maintenance_status'])
@Index(['scheduled_date'])
export class MaintenanceEvent {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organization_id: string;

  @Column({ type: 'uuid' })
  asset_id: string;

  @Column({ type: 'enum', enum: MaintenanceType })
  maintenance_type: MaintenanceType;

  @Column({ type: 'enum', enum: MaintenanceStatus, default: MaintenanceStatus.SCHEDULED })
  maintenance_status: MaintenanceStatus;

  @Column({ type: 'text', nullable: true })
  title: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ type: 'date' })
  scheduled_date: Date;

  @Column({ type: 'date', nullable: true })
  completed_date: Date;

  @Column({ type: 'text', nullable: true })
  assigned_to: string;

  @Column({ type: 'decimal', precision: 12, scale: 2, default: 0 })
  estimated_cost: number;

  @Column({ type: 'decimal', precision: 12, scale: 2, default: 0 })
  actual_cost: number;

  @Column({ type: 'integer', default: 0 })
  estimated_duration_hours: number;

  @Column({ type: 'integer', default: 0 })
  actual_duration_hours: number;

  @Column({ type: 'jsonb', default: {} })
  parts_used: any;

  @Column({ type: 'jsonb', default: {} })
  work_performed: any;

  @Column({ type: 'text', nullable: true })
  findings: string;

  @Column({ type: 'text', nullable: true })
  recommendations: string;

  @Column({ type: 'jsonb', default: {} })
  metadata: any;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;
}
