import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
  ManyToOne,
  JoinColumn,
  OneToMany,
} from 'typeorm';
import { WarehouseEntity } from '../../wms/entities/warehouse.entity';
import { WarehouseZoneEntity } from '../../wms/entities/warehouse-zone.entity';

export enum EmployeeType {
  FULL_TIME = 'full_time',
  PART_TIME = 'part_time',
  TEMPORARY = 'temporary',
  CONTRACTOR = 'contractor',
  SEASONAL = 'seasonal',
}

export enum ShiftType {
  DAY = 'day',
  NIGHT = 'night',
  SWING = 'swing',
  ROTATING = 'rotating',
  ON_CALL = 'on_call',
}

export enum TaskType {
  RECEIVING = 'receiving',
  PUTAWAY = 'putaway',
  PICKING = 'picking',
  PACKING = 'packing',
  SHIPPING = 'shipping',
  REPLENISHMENT = 'replenishment',
  CYCLE_COUNT = 'cycle_count',
  SLOTTING = 'slotting',
  MAINTENANCE = 'maintenance',
  CLEANING = 'cleaning',
  SUPERVISION = 'supervision',
  TRAINING = 'training',
  BREAK = 'break',
  MEETING = 'meeting',
  ADMIN = 'admin',
}

export enum TaskStatus {
  ASSIGNED = 'assigned',
  IN_PROGRESS = 'in_progress',
  PAUSED = 'paused',
  COMPLETED = 'completed',
  CANCELLED = 'cancelled',
  OVERDUE = 'overdue',
}

export enum PerformanceMetric {
  UNITS_PER_HOUR = 'units_per_hour',
  LINES_PER_HOUR = 'lines_per_hour',
  ORDERS_PER_HOUR = 'orders_per_hour',
  ACCURACY_RATE = 'accuracy_rate',
  UTILIZATION_RATE = 'utilization_rate',
  OVERTIME_HOURS = 'overtime_hours',
  IDLE_TIME = 'idle_time',
  TRAVEL_DISTANCE = 'travel_distance',
}

export interface EmployeeProfile {
  employeeId: string;
  firstName: string;
  lastName: string;
  email: string;
  phone?: string;
  hireDate: Date;
  employeeType: EmployeeType;
  certifications: string[];
  skills: string[];
  preferredZones: string[];
  maxWeightCapacity?: number;
  equipmentCertifications: string[];
  emergencyContact?: {
    name: string;
    phone: string;
    relationship: string;
  };
}

export interface ShiftSchedule {
  shiftId: string;
  name: string;
  type: ShiftType;
  startTime: string; // HH:mm
  endTime: string; // HH:mm
  daysOfWeek: number[]; // 0-6
  timezone: string;
  breakSchedule: Array<{
    startTime: string;
    durationMinutes: number;
    paid: boolean;
  }>;
  assignedZones: string[];
  requiredSkills: string[];
  minEmployees: number;
  maxEmployees: number;
}

export interface TaskAssignment {
  taskId: string;
  employeeId: string;
  taskType: TaskType;
  zoneId?: string;
  locationId?: string;
  priority: number;
  estimatedDurationMinutes: number;
  actualDurationMinutes?: number;
  startTime?: Date;
  endTime?: Date;
  status: TaskStatus;
  dependencies?: string[];
  metrics: Record<PerformanceMetric, number>;
}

export interface LaborStandard {
  taskType: TaskType;
  standardTimePerUnit: number; // minutes
  standardUnitsPerHour: number;
  complexityFactors: Record<string, number>;
  equipmentRequired: string[];
  skillLevelRequired: number; // 1-5
}

export interface PerformanceSnapshot {
  employeeId: string;
  date: Date;
  shiftId: string;
  hoursWorked: number;
  overtimeHours: number;
  tasksCompleted: number;
  unitsProcessed: number;
  accuracyRate: number;
  utilizationRate: number;
  metrics: Record<PerformanceMetric, number>;
}

@Entity('warehouse_labor_management')
@Index(['warehouseId', 'date'])
@Index(['employeeId', 'date'])
export class LaborManagementEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'warehouse_id' })
  warehouseId: string;

  @Column({ name: 'zone_id', nullable: true })
  zoneId: string;

  @Column({ name: 'employee_id' })
  employeeId: string;

  @Column({ name: 'employee_profile', type: 'jsonb' })
  employeeProfile: EmployeeProfile;

  @Column({ name: 'shift_schedule', type: 'jsonb', nullable: true })
  shiftSchedule: ShiftSchedule;

  @Column({ name: 'date', type: 'date' })
  date: Date;

  @Column({ name: 'tasks', type: 'jsonb', default: [] })
  tasks: TaskAssignment[];

  @Column({ name: 'labor_standards', type: 'jsonb', nullable: true })
  laborStandards: LaborStandard[];

  @Column({ name: 'performance', type: 'jsonb', nullable: true })
  performance: PerformanceSnapshot;

  @Column({ name: 'attendance_status', nullable: true })
  attendanceStatus: 'present' | 'absent' | 'late' | 'early_leave' | 'on_leave';

  @Column({ name: 'clock_in_time', type: 'timestamptz', nullable: true })
  clockInTime: Date;

  @Column({ name: 'clock_out_time', type: 'timestamptz', nullable: true })
  clockOutTime: Date;

  @Column({ name: 'break_minutes', default: 0 })
  breakMinutes: number;

  @Column({ name: 'overtime_minutes', default: 0 })
  overtimeMinutes: number;

  @Column({ name: 'notes', type: 'text', nullable: true })
  notes: string;

  @Column({ name: 'created_by' })
  createdBy: string;

  @Column({ name: 'updated_by', nullable: true })
  updatedBy: string;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;

  @ManyToOne(() => WarehouseEntity)
  @JoinColumn({ name: 'warehouse_id' })
  warehouse: WarehouseEntity;

  @ManyToOne(() => WarehouseZoneEntity)
  @JoinColumn({ name: 'zone_id' })
  zone: WarehouseZoneEntity;
}
