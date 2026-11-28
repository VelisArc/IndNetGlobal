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

export enum WorkCenterType {
  MACHINE = 'machine',
  WORKSTATION = 'workstation',
  ASSEMBLY_LINE = 'assembly_line',
  TEST_STATION = 'test_station',
  INSPECTION_STATION = 'inspection_station',
  PACKAGING_STATION = 'packaging_station',
  MATERIAL_HANDLING = 'material_handling',
  CELL = 'cell',
  GENERIC = 'generic',
}

export enum WorkCenterStatus {
  ACTIVE = 'active',
  INACTIVE = 'inactive',
  MAINTENANCE = 'maintenance',
  BREAKDOWN = 'breakdown',
  SETUP = 'setup',
  RETIRED = 'retired',
}

@Entity('mfg_work_centers')
@Index(['organization_id', 'status'])
@Index(['organization_id', 'code'])
@Index(['warehouse_id', 'status'])
@Index(['work_center_type', 'status'])
export class WorkCenter {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', length: 50 })
  @Index()
  code: string;

  @Column({ type: 'varchar', length: 255 })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ type: 'enum', enum: WorkCenterType, default: WorkCenterType.GENERIC })
  work_center_type: WorkCenterType;

  @Column({ type: 'enum', enum: WorkCenterStatus, default: WorkCenterStatus.ACTIVE })
  status: WorkCenterStatus;

  @Column({ type: 'uuid', nullable: true })
  @Index()
  warehouse_id: string;

  @ManyToOne(() => Warehouse, { nullable: true })
  @JoinColumn({ name: 'warehouse_id' })
  warehouse: Warehouse;

  @Column({ type: 'uuid', nullable: true })
  @Index()
  parent_work_center_id: string;

  @ManyToOne(() => WorkCenter, { nullable: true })
  @JoinColumn({ name: 'parent_work_center_id' })
  parent_work_center: WorkCenter;

  @OneToMany(() => WorkCenter, (wc) => wc.parent_work_center)
  child_work_centers: WorkCenter[];

  @Column({ type: 'int', default: 1 })
  capacity_units: number;

  @Column({ type: 'varchar', length: 20, default: 'HOURS' })
  capacity_uom: string;

  @Column({ type: 'decimal', precision: 18, scale: 4, default: 1 })
  efficiency_factor: number;

  @Column({ type: 'decimal', precision: 18, scale: 4, default: 1 })
  utilization_target: number;

  @Column({ type: 'decimal', precision: 18, scale: 4, default: 0 })
  setup_time_factor: number;

  @Column({ type: 'decimal', precision: 18, scale: 4, default: 0 })
  hourly_rate: number;

  @Column({ type: 'varchar', length: 3, default: 'USD' })
  currency: string;

  @Column({ type: 'decimal', precision: 18, scale: 4, default: 0 })
  overhead_rate_per_hour: number;

  @Column({ type: 'boolean', default: true })
  is_schedulable: boolean;

  @Column({ type: 'boolean', default: false })
  is_bottleneck: boolean;

  @Column({ type: 'boolean', default: false })
  requires_operator: boolean;

  @Column({ type: 'int', default: 1 })
  min_operators: number;

  @Column({ type: 'int', default: 1 })
  max_operators: number;

  @Column({ type: 'jsonb', nullable: true })
  capabilities: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  specifications: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  maintenance_schedule: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  calendar: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  shifts: Record<string, any>;

  @Column({ type: 'uuid', nullable: true })
  @Index()
  supervisor_id: string;

  @ManyToOne(() => User, { nullable: true })
  @JoinColumn({ name: 'supervisor_id' })
  supervisor: User;

  @Column({ type: 'uuid' })
  @Index()
  organization_id: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ type: 'jsonb', nullable: true })
  metadata: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  custom_fields: Record<string, any>;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;

  @OneToMany(() => WorkCenterCapacity, (cap) => cap.work_center)
  capacities: WorkCenterCapacity[];

  @OneToMany(() => WorkCenterMaintenance, (maint) => maint.work_center)
  maintenance_records: WorkCenterMaintenance[];

  // Computed properties
  get is_available(): boolean {
    return this.status === WorkCenterStatus.ACTIVE && this.is_schedulable;
  }

  get effective_capacity_per_day(): number {
    // Assuming 8-hour shifts, would be calculated from calendar
    return this.capacity_units * 8 * this.efficiency_factor;
  }
}

@Entity('mfg_work_center_capacity')
@Index(['work_center_id', 'date'])
@Index(['organization_id', 'date'])
export class WorkCenterCapacity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  @Index()
  work_center_id: string;

  @ManyToOne(() => WorkCenter, (wc) => wc.capacities)
  @JoinColumn({ name: 'work_center_id' })
  work_center: WorkCenter;

  @Column({ type: 'date' })
  @Index()
  date: Date;

  @Column({ type: 'decimal', precision: 18, scale: 4, default: 0 })
  available_hours: number;

  @Column({ type: 'decimal', precision: 18, scale: 4, default: 0 })
  planned_hours: number;

  @Column({ type: 'decimal', precision: 18, scale: 4, default: 0 })
  actual_hours: number;

  @Column({ type: 'decimal', precision: 18, scale: 4, default: 0 })
  maintenance_hours: number;

  @Column({ type: 'decimal', precision: 18, scale: 4, default: 0 })
  downtime_hours: number;

  @Column({ type: 'uuid' })
  @Index()
  organization_id: string;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;

  get utilization_percentage(): number {
    if (this.available_hours === 0) return 0;
    return Math.round((this.actual_hours / this.available_hours) * 100 * 100) / 100;
  }

  get oee(): number {
    if (this.available_hours === 0) return 0;
    const availability = (this.available_hours - this.downtime_hours) / this.available_hours;
    const performance = this.planned_hours > 0 ? this.actual_hours / this.planned_hours : 0;
    const quality = 1; // Would need quality data
    return Math.round(availability * performance * quality * 100 * 100) / 100;
  }
}

@Entity('mfg_work_center_maintenance')
@Index(['work_center_id', 'status'])
@Index(['organization_id', 'scheduled_date'])
export class WorkCenterMaintenance {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  @Index()
  work_center_id: string;

  @ManyToOne(() => WorkCenter, (wc) => wc.maintenance_records)
  @JoinColumn({ name: 'work_center_id' })
  work_center: WorkCenter;

  @Column({ type: 'varchar', length: 100 })
  title: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ type: 'enum', enum: ['PREVENTIVE', 'CORRECTIVE', 'PREDICTIVE', 'EMERGENCY', 'CALIBRATION'] })
  maintenance_type: string;

  @Column({ type: 'enum', enum: ['SCHEDULED', 'IN_PROGRESS', 'COMPLETED', 'CANCELLED', 'OVERDUE'], default: 'SCHEDULED' })
  status: string;

  @Column({ type: 'timestamp', nullable: true })
  @Index()
  scheduled_date: Date;

  @Column({ type: 'timestamp', nullable: true })
  started_at: Date;

  @Column({ type: 'timestamp', nullable: true })
  completed_at: Date;

  @Column({ type: 'decimal', precision: 18, scale: 4, default: 0 })
  estimated_duration_hours: number;

  @Column({ type: 'decimal', precision: 18, scale: 4, default: 0 })
  actual_duration_hours: number;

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

  @Column({ type: 'decimal', precision: 18, scale: 4, default: 0 })
  estimated_cost: number;

  @Column({ type: 'decimal', precision: 18, scale: 4, default: 0 })
  actual_cost: number;

  @Column({ type: 'jsonb', nullable: true })
  tasks: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  parts_used: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  notes: Record<string, any>;

  @Column({ type: 'uuid' })
  @Index()
  organization_id: string;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}