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
import { User } from '../../iam/entities/user.entity';
import { SupplierProfile } from '../../public-profile/entities/supplier-profile.entity';
import { Warehouse } from '../../wms/entities/warehouse.entity';

export enum VehicleType {
  TRUCK = 'truck',
  VAN = 'van',
  CAR = 'car',
  MOTORCYCLE = 'motorcycle',
  TRAILER = 'trailer',
  CONTAINER = 'container',
  REEFER = 'reefer',
  FLATBED = 'flatbed',
  TANKER = 'tanker',
  OTHER = 'other',
}

export enum VehicleStatus {
  ACTIVE = 'active',
  INACTIVE = 'inactive',
  MAINTENANCE = 'maintenance',
  REPAIR = 'repair',
  RETIRED = 'retired',
  SOLD = 'sold',
  LEASED = 'leased',
}

export enum FuelType {
  DIESEL = 'diesel',
  PETROL = 'petrol',
  ELECTRIC = 'electric',
  HYBRID = 'hybrid',
  CNG = 'cng',
  LNG = 'lng',
  HYDROGEN = 'hydrogen',
}

export enum DriverStatus {
  ACTIVE = 'active',
  INACTIVE = 'inactive',
  ON_LEAVE = 'on_leave',
  SUSPENDED = 'suspended',
  TERMINATED = 'terminated',
}

export enum LicenseClass {
  A = 'A',
  B = 'B',
  C = 'C',
  D = 'D',
  E = 'E',
  M = 'M',
}

export enum TripStatus {
  PLANNED = 'planned',
  IN_PROGRESS = 'in_progress',
  COMPLETED = 'completed',
  CANCELLED = 'cancelled',
  DELAYED = 'delayed',
}

export enum MaintenanceType {
  PREVENTIVE = 'preventive',
  CORRECTIVE = 'corrective',
  INSPECTION = 'inspection',
  REPAIR = 'repair',
  TIRE_CHANGE = 'tire_change',
  OIL_CHANGE = 'oil_change',
  BRAKE_SERVICE = 'brake_service',
  OTHER = 'other',
}

export enum MaintenanceStatus {
  SCHEDULED = 'scheduled',
  IN_PROGRESS = 'in_progress',
  COMPLETED = 'completed',
  CANCELLED = 'cancelled',
  OVERDUE = 'overdue',
}

export enum FuelTransactionType {
  PURCHASE = 'purchase',
  CONSUMPTION = 'consumption',
  ADJUSTMENT = 'adjustment',
}

@Entity('fm_vehicles')
@Index(['organization_id', 'status'])
@Index(['vehicle_number', 'organization_id'], { unique: true })
@Index(['vin', 'organization_id'], { unique: true })
@Index(['license_plate', 'organization_id'], { unique: true })
export class Vehicle {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', length: 50 })
  @Index()
  vehicle_number: string;

  @Column({ type: 'varchar', length: 100 })
  name: string;

  @Column({ type: 'enum', enum: VehicleType })
  vehicle_type: VehicleType;

  @Column({ type: 'enum', enum: VehicleStatus, default: VehicleStatus.ACTIVE })
  status: VehicleStatus;

  @Column({ type: 'varchar', length: 100, nullable: true })
  @Index()
  vin: string;

  @Column({ type: 'varchar', length: 50, nullable: true })
  @Index()
  license_plate: string;

  @Column({ type: 'varchar', length: 100, nullable: true })
  make: string;

  @Column({ type: 'varchar', length: 100, nullable: true })
  model: string;

  @Column({ type: 'int', nullable: true })
  year: number;

  @Column({ type: 'enum', enum: FuelType, default: FuelType.DIESEL })
  fuel_type: FuelType;

  @Column({ type: 'decimal', precision: 10, scale: 2, default: 0 })
  fuel_capacity: number;

  @Column({ type: 'decimal', precision: 10, scale: 2, default: 0 })
  fuel_efficiency: number;

  @Column({ type: 'decimal', precision: 10, scale: 2, default: 0 })
  max_payload: number;

  @Column({ type: 'decimal', precision: 10, scale: 2, default: 0 })
  max_volume: number;

  @Column({ type: 'decimal', precision: 10, scale: 2, default: 0 })
  tare_weight: number;

  @Column({ type: 'decimal', precision: 10, scale: 2, default: 0 })
  gross_vehicle_weight: number;

  @Column({ type: 'varchar', length: 100, nullable: true })
  color: string;

  @Column({ type: 'uuid', nullable: true })
  @Index()
  assigned_driver_id: string;

  @ManyToOne(() => User, { nullable: true })
  @JoinColumn({ name: 'assigned_driver_id' })
  assigned_driver: User;

  @Column({ type: 'uuid', nullable: true })
  @Index()
  home_base_id: string;

  @ManyToOne(() => Warehouse, { nullable: true })
  @JoinColumn({ name: 'home_base_id' })
  home_base: Warehouse;

  @Column({ type: 'jsonb', nullable: true })
  specifications: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  features: Record<string, any>;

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

  @Column({ type: 'timestamp', nullable: true })
  last_maintenance_at: Date;

  @Column({ type: 'timestamp', nullable: true })
  next_maintenance_at: Date;

  @Column({ type: 'decimal', precision: 10, scale: 2, default: 0 })
  odometer_reading: number;

  @Column({ type: 'decimal', precision: 10, scale: 2, default: 0 })
  total_distance_km: number;

  @Column({ type: 'decimal', precision: 10, scale: 2, default: 0 })
  total_fuel_consumed: number;

  @Column({ type: 'decimal', precision: 10, scale: 2, default: 0 })
  total_cost: number;

  @OneToMany(() => VehicleMaintenance, (m) => m.vehicle)
  maintenance_records: VehicleMaintenance[];

  @OneToMany(() => Trip, (t) => t.vehicle)
  trips: Trip[];

  @OneToMany(() => FuelTransaction, (f) => f.vehicle)
  fuel_transactions: FuelTransaction[];
}

@Entity('fm_drivers')
@Index(['organization_id', 'status'])
@Index(['driver_number', 'organization_id'], { unique: true })
@Index(['license_number', 'organization_id'], { unique: true })
@Index(['user_id', 'organization_id'], { unique: true })
export class Driver {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', length: 50 })
  @Index()
  driver_number: string;

  @Column({ type: 'uuid' })
  @Index()
  user_id: string;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'user_id' })
  user: User;

  @Column({ type: 'enum', enum: DriverStatus, default: DriverStatus.ACTIVE })
  status: DriverStatus;

  @Column({ type: 'varchar', length: 100, nullable: true })
  employee_id: string;

  @Column({ type: 'varchar', length: 50, nullable: true })
  @Index()
  license_number: string;

  @Column({ type: 'enum', enum: LicenseClass, nullable: true })
  license_class: LicenseClass;

  @Column({ type: 'date', nullable: true })
  license_expiry: Date;

  @Column({ type: 'jsonb', nullable: true })
  license_endorsements: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  certifications: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  medical_certificate: Record<string, any>;

  @Column({ type: 'date', nullable: true })
  medical_expiry: Date;

  @Column({ type: 'jsonb', nullable: true })
  driving_record: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  violations: Record<string, any>;

  @Column({ type: 'decimal', precision: 5, scale: 2, default: 0 })
  safety_score: number;

  @Column({ type: 'decimal', precision: 10, scale: 2, default: 0 })
  hourly_rate: number;

  @Column({ type: 'decimal', precision: 10, scale: 2, default: 0 })
  per_mile_rate: number;

  @Column({ type: 'decimal', precision: 10, scale: 2, default: 0 })
  per_diem_rate: number;

  @Column({ type: 'jsonb', nullable: true })
  availability_schedule: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  preferred_vehicle_types: string[];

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

  @OneToMany(() => Trip, (t) => t.driver)
  trips: Trip[];

  @OneToMany(() => DriverLog, (l) => l.driver)
  logs: DriverLog[];
}

@Entity('fm_trips')
@Index(['organization_id', 'status'])
@Index(['trip_number', 'organization_id'], { unique: true })
@Index(['organization_id', 'vehicle_id', 'status'])
@Index(['organization_id', 'driver_id', 'status'])
@Index(['organization_id', 'planned_start', 'status'])
export class Trip {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', length: 50 })
  @Index()
  trip_number: string;

  @Column({ type: 'enum', enum: TripStatus, default: TripStatus.PLANNED })
  status: TripStatus;

  @Column({ type: 'uuid' })
  @Index()
  vehicle_id: string;

  @ManyToOne(() => Vehicle, (v) => v.trips)
  @JoinColumn({ name: 'vehicle_id' })
  vehicle: Vehicle;

  @Column({ type: 'uuid' })
  @Index()
  driver_id: string;

  @ManyToOne(() => Driver, (d) => d.trips)
  @JoinColumn({ name: 'driver_id' })
  driver: Driver;

  @Column({ type: 'uuid', nullable: true })
  @Index()
  shipment_id: string;

  @Column({ type: 'uuid', nullable: true })
  @Index()
  route_id: string;

  @Column({ type: 'jsonb', nullable: true })
  route: Record<string, any>;

  @Column({ type: 'timestamp', nullable: true })
  @Index()
  planned_start: Date;

  @Column({ type: 'timestamp', nullable: true })
  planned_end: Date;

  @Column({ type: 'timestamp', nullable: true })
  actual_start: Date;

  @Column({ type: 'timestamp', nullable: true })
  actual_end: Date;

  @Column({ type: 'decimal', precision: 10, scale: 2, default: 0 })
  planned_distance_km: number;

  @Column({ type: 'decimal', precision: 10, scale: 2, default: 0 })
  actual_distance_km: number;

  @Column({ type: 'decimal', precision: 10, scale: 2, default: 0 })
  fuel_consumed: number;

  @Column({ type: 'decimal', precision: 10, scale: 2, default: 0 })
  fuel_cost: number;

  @Column({ type: 'decimal', precision: 10, scale: 2, default: 0 })
  toll_cost: number;

  @Column({ type: 'decimal', precision: 10, scale: 2, default: 0 })
  total_cost: number;

  @Column({ type: 'jsonb', nullable: true })
  stops: Record<string, any>[];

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

  @OneToMany(() => TripEvent, (e) => e.trip)
  events: TripEvent[];
}

@Entity('fm_trip_events')
@Index(['trip_id', 'timestamp'])
export class TripEvent {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  @Index()
  trip_id: string;

  @ManyToOne(() => Trip, (t) => t.events, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'trip_id' })
  trip: Trip;

  @Column({ type: 'enum', enum: ['START', 'STOP', 'ARRIVAL', 'DEPARTURE', 'BREAK', 'FUEL', 'INCIDENT', 'DELAY', 'CUSTOM'] })
  event_type: string;

  @Column({ type: 'timestamp' })
  timestamp: Date;

  @Column({ type: 'jsonb', nullable: true })
  location: Record<string, any>;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ type: 'jsonb', nullable: true })
  metadata: Record<string, any>;

  @Column({ type: 'uuid' })
  @Index()
  organization_id: string;

  @CreateDateColumn()
  created_at: Date;
}

@Entity('fm_vehicle_maintenance')
@Index(['organization_id', 'status'])
@Index(['maintenance_number', 'organization_id'], { unique: true })
@Index(['organization_id', 'vehicle_id', 'status'])
@Index(['organization_id', 'scheduled_date', 'status'])
export class VehicleMaintenance {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', length: 50 })
  @Index()
  maintenance_number: string;

  @Column({ type: 'uuid' })
  @Index()
  vehicle_id: string;

  @ManyToOne(() => Vehicle, (v) => v.maintenance_records)
  @JoinColumn({ name: 'vehicle_id' })
  vehicle: Vehicle;

  @Column({ type: 'enum', enum: MaintenanceType })
  maintenance_type: MaintenanceType;

  @Column({ type: 'enum', enum: MaintenanceStatus, default: MaintenanceStatus.SCHEDULED })
  status: MaintenanceStatus;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ type: 'timestamp', nullable: true })
  @Index()
  scheduled_date: Date;

  @Column({ type: 'timestamp', nullable: true })
  actual_start: Date;

  @Column({ type: 'timestamp', nullable: true })
  actual_end: Date;

  @Column({ type: 'uuid', nullable: true })
  @Index()
  service_provider_id: string;

  @ManyToOne(() => SupplierProfile, { nullable: true })
  @JoinColumn({ name: 'service_provider_id' })
  service_provider: SupplierProfile;

  @Column({ type: 'decimal', precision: 10, scale: 2, default: 0 })
  estimated_cost: number;

  @Column({ type: 'decimal', precision: 10, scale: 2, default: 0 })
  actual_cost: number;

  @Column({ type: 'decimal', precision: 10, scale: 2, default: 0 })
  parts_cost: number;

  @Column({ type: 'decimal', precision: 10, scale: 2, default: 0 })
  labor_cost: number;

  @Column({ type: 'decimal', precision: 10, scale: 2, default: 0 })
  odometer_at_service: number;

  @Column({ type: 'jsonb', nullable: true })
  parts_used: Record<string, any>[];

  @Column({ type: 'jsonb', nullable: true })
  labor_details: Record<string, any>[];

  @Column({ type: 'jsonb', nullable: true })
  findings: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  recommendations: Record<string, any>;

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

  @OneToMany(() => MaintenancePart, (p) => p.maintenance)
  parts: MaintenancePart[];
}

@Entity('fm_maintenance_parts')
@Index(['maintenance_id', 'part_number'])
export class MaintenancePart {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  @Index()
  maintenance_id: string;

  @ManyToOne(() => VehicleMaintenance, (m) => m.parts, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'maintenance_id' })
  maintenance: VehicleMaintenance;

  @Column({ type: 'varchar', length: 100 })
  part_number: string;

  @Column({ type: 'varchar', length: 255 })
  part_name: string;

  @Column({ type: 'decimal', precision: 10, scale: 2, default: 0 })
  quantity: number;

  @Column({ type: 'decimal', precision: 10, scale: 2, default: 0 })
  unit_cost: number;

  @Column({ type: 'decimal', precision: 10, scale: 2, default: 0 })
  total_cost: number;

  @Column({ type: 'uuid', nullable: true })
  @Index()
  supplier_id: string;

  @ManyToOne(() => SupplierProfile, { nullable: true })
  @JoinColumn({ name: 'supplier_id' })
  supplier: SupplierProfile;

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

@Entity('fm_driver_logs')
@Index(['organization_id', 'driver_id', 'log_date'])
@Index(['log_number', 'organization_id'], { unique: true })
export class DriverLog {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', length: 50 })
  @Index()
  log_number: string;

  @Column({ type: 'uuid' })
  @Index()
  driver_id: string;

  @ManyToOne(() => Driver, (d) => d.logs)
  @JoinColumn({ name: 'driver_id' })
  driver: Driver;

  @Column({ type: 'date' })
  @Index()
  log_date: Date;

  @Column({ type: 'decimal', precision: 10, scale: 2, default: 0 })
  driving_hours: number;

  @Column({ type: 'decimal', precision: 10, scale: 2, default: 0 })
  on_duty_hours: number;

  @Column({ type: 'decimal', precision: 10, scale: 2, default: 0 })
  off_duty_hours: number;

  @Column({ type: 'decimal', precision: 10, scale: 2, default: 0 })
  sleeper_hours: number;

  @Column({ type: 'decimal', precision: 10, scale: 2, default: 0 })
  distance_km: number;

  @Column({ type: 'jsonb', nullable: true })
  duty_status_changes: Record<string, any>[];

  @Column({ type: 'jsonb', nullable: true })
  violations: Record<string, any>[];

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

@Entity('fm_fuel_transactions')
@Index(['organization_id', 'vehicle_id', 'transaction_date'])
@Index(['transaction_number', 'organization_id'], { unique: true })
export class FuelTransaction {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', length: 50 })
  @Index()
  transaction_number: string;

  @Column({ type: 'uuid' })
  @Index()
  vehicle_id: string;

  @ManyToOne(() => Vehicle, (v) => v.fuel_transactions)
  @JoinColumn({ name: 'vehicle_id' })
  vehicle: Vehicle;

  @Column({ type: 'enum', enum: FuelTransactionType, default: FuelTransactionType.PURCHASE })
  transaction_type: FuelTransactionType;

  @Column({ type: 'date' })
  @Index()
  transaction_date: Date;

  @Column({ type: 'decimal', precision: 10, scale: 2, default: 0 })
  quantity_liters: number;

  @Column({ type: 'decimal', precision: 10, scale: 2, default: 0 })
  price_per_liter: number;

  @Column({ type: 'decimal', precision: 10, scale: 2, default: 0 })
  total_cost: number;

  @Column({ type: 'uuid', nullable: true })
  @Index()
  fuel_station_id: string;

  @ManyToOne(() => SupplierProfile, { nullable: true })
  @JoinColumn({ name: 'fuel_station_id' })
  fuel_station: SupplierProfile;

  @Column({ type: 'jsonb', nullable: true })
  location: Record<string, any>;

  @Column({ type: 'decimal', precision: 10, scale: 2, default: 0 })
  odometer_reading: number;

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
}

@Entity('fm_routes')
@Index(['organization_id', 'status'])
@Index(['route_number', 'organization_id'], { unique: true })
export class Route {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', length: 50 })
  @Index()
  route_number: string;

  @Column({ type: 'varchar', length: 255 })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ type: 'enum', enum: ['ACTIVE', 'INACTIVE', 'ARCHIVED'], default: 'ACTIVE' })
  status: string;

  @Column({ type: 'jsonb', nullable: true })
  waypoints: Record<string, any>[];

  @Column({ type: 'decimal', precision: 10, scale: 2, default: 0 })
  total_distance_km: number;

  @Column({ type: 'decimal', precision: 10, scale: 2, default: 0 })
  estimated_duration_hours: number;

  @Column({ type: 'jsonb', nullable: true })
  restrictions: Record<string, any>;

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
}

@Entity('fm_geofences')
@Index(['organization_id', 'name'])
export class Geofence {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', length: 100 })
  @Index()
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ type: 'enum', enum: ['CIRCLE', 'POLYGON', 'RECTANGLE'] })
  geometry_type: string;

  @Column({ type: 'jsonb' })
  coordinates: Record<string, any>;

  @Column({ type: 'decimal', precision: 10, scale: 2, nullable: true })
  radius_meters: number;

  @Column({ type: 'jsonb', nullable: true })
  metadata: Record<string, any>;

  @Column({ type: 'boolean', default: true })
  is_active: boolean;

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
}

@Entity('fm_vehicle_tracking')
@Index(['organization_id', 'vehicle_id', 'timestamp'])
export class VehicleTracking {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  @Index()
  vehicle_id: string;

  @ManyToOne(() => Vehicle, { nullable: true })
  @JoinColumn({ name: 'vehicle_id' })
  vehicle: Vehicle;

  @Column({ type: 'timestamp' })
  @Index()
  timestamp: Date;

  @Column({ type: 'jsonb' })
  location: Record<string, any>;

  @Column({ type: 'decimal', precision: 10, scale: 2, default: 0 })
  speed_kmh: number;

  @Column({ type: 'decimal', precision: 10, scale: 2, default: 0 })
  heading: number;

  @Column({ type: 'decimal', precision: 10, scale: 2, default: 0 })
  altitude: number;

  @Column({ type: 'decimal', precision: 10, scale: 2, default: 0 })
  fuel_level: number;

  @Column({ type: 'decimal', precision: 10, scale: 2, default: 0 })
  engine_hours: number;

  @Column({ type: 'decimal', precision: 10, scale: 2, default: 0 })
  odometer: number;

  @Column({ type: 'jsonb', nullable: true })
  metadata: Record<string, any>;

  @Column({ type: 'uuid' })
  @Index()
  organization_id: string;

  @CreateDateColumn()
  created_at: Date;
}