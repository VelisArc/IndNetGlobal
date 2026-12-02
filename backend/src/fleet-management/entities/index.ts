import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

export type VehicleStatus = 'active' | 'idle' | 'maintenance' | 'retired';
export type DepreciationMethod = 'straight_line' | 'declining_balance';
export type FuelType = 'diesel' | 'petrol' | 'cng' | 'electric' | 'hybrid';
export type TripStatus = 'planned' | 'in_progress' | 'completed' | 'cancelled';
export type MaintenanceStatus = 'scheduled' | 'in_progress' | 'completed' | 'skipped';

/** A fleet vehicle with its acquisition, depreciation and operating baseline. */
@Entity('fleet_vehicles')
@Index(['organizationId'])
@Index(['organizationId', 'code'], { unique: true })
@Index(['organizationId', 'status'])
export class FleetVehicle {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ name: 'organization_id', length: 100 })
  organizationId!: string;

  @Column({ length: 40 })
  code!: string;

  @Column({ length: 120 })
  name!: string;

  @Column({ name: 'registration_number', length: 60 })
  registrationNumber!: string;

  @Column({ length: 40, nullable: true })
  vin?: string | null;

  @Column({ length: 40, default: 'truck' })
  vehicleType!: string;

  @Column({ type: 'varchar', length: 20, default: 'diesel' })
  fuelType!: FuelType;

  @Column({ name: 'acquisition_cost', type: 'decimal', precision: 16, scale: 2, default: 0 })
  acquisitionCost!: number;

  @Column({ name: 'acquisition_date', type: Date })
  acquisitionDate!: string;

  @Column({ name: 'salvage_value', type: 'decimal', precision: 16, scale: 2, default: 0 })
  salvageValue!: number;

  @Column({ name: 'useful_life_months', default: 60 })
  usefulLifeMonths!: number;

  @Column({ type: 'varchar', name: 'depreciation_method', length: 24, default: 'straight_line' })
  depreciationMethod!: DepreciationMethod;

  @Column({ name: 'declining_rate_pct', type: 'decimal', precision: 7, scale: 4, default: 0 })
  decliningRatePct!: number;

  @Column({ name: 'odometer_km', type: 'decimal', precision: 14, scale: 2, default: 0 })
  odometerKm!: number;

  @Column({ name: 'avg_monthly_km', type: 'decimal', precision: 14, scale: 2, default: 0 })
  avgMonthlyKm!: number;

  @Column({ name: 'service_interval_km', type: 'decimal', precision: 14, scale: 2, default: 0 })
  serviceIntervalKm!: number;

  @Column({ length: 10, default: 'INR' })
  currency!: string;

  @Column({ type: 'varchar', length: 20, default: 'active' })
  status!: VehicleStatus;

  @Column({ type: 'text', nullable: true })
  notes?: string | null;

  @CreateDateColumn({ name: 'created_at' })
  createdAt!: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt!: Date;
}

/** A driver assigned to operate fleet vehicles. */
@Entity('fleet_drivers')
@Index(['organizationId'])
@Index(['organizationId', 'code'], { unique: true })
export class FleetDriver {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ name: 'organization_id', length: 100 })
  organizationId!: string;

  @Column({ length: 40 })
  code!: string;

  @Column({ length: 160 })
  name!: string;

  @Column({ name: 'license_number', length: 80 })
  licenseNumber!: string;

  @Column({ name: 'phone', length: 40, nullable: true })
  phone?: string | null;

  @Column({ type: 'varchar', length: 20, default: 'active' })
  status!: 'active' | 'inactive';

  @CreateDateColumn({ name: 'created_at' })
  createdAt!: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt!: Date;
}

/** A trip that consumes distance and fuel and feeds operating analytics. */
@Entity('fleet_trips')
@Index(['organizationId'])
@Index(['organizationId', 'vehicleId'])
@Index(['organizationId', 'status'])
export class FleetTrip {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ name: 'organization_id', length: 100 })
  organizationId!: string;

  @Column({ name: 'vehicle_id', type: 'uuid' })
  vehicleId!: string;

  @Column({ name: 'driver_id', type: 'uuid', nullable: true })
  driverId?: string | null;

  @Column({ name: 'start_date', type: Date })
  startDate!: string;

  @Column({ name: 'end_date', type: Date, nullable: true })
  endDate?: string | null;

  @Column({ name: 'distance_km', type: 'decimal', precision: 14, scale: 2, default: 0 })
  distanceKm!: number;

  @Column({ name: 'fuel_liters', type: 'decimal', precision: 12, scale: 2, default: 0 })
  fuelLiters!: number;

  @Column({ name: 'fuel_cost', type: 'decimal', precision: 14, scale: 2, default: 0 })
  fuelCost!: number;

  @Column({ type: 'varchar', length: 20, default: 'planned' })
  status!: TripStatus;

  @CreateDateColumn({ name: 'created_at' })
  createdAt!: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt!: Date;
}

/** A scheduled or completed maintenance event for a vehicle. */
@Entity('fleet_maintenance')
@Index(['organizationId'])
@Index(['organizationId', 'vehicleId'])
@Index(['organizationId', 'status'])
export class FleetMaintenance {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ name: 'organization_id', length: 100 })
  organizationId!: string;

  @Column({ name: 'vehicle_id', type: 'uuid' })
  vehicleId!: string;

  @Column({ length: 120 })
  description!: string;

  @Column({ name: 'due_date', type: Date })
  dueDate!: string;

  @Column({ name: 'due_odometer_km', type: 'decimal', precision: 14, scale: 2, default: 0 })
  dueOdometerKm!: number;

  @Column({ name: 'cost', type: 'decimal', precision: 14, scale: 2, default: 0 })
  cost!: number;

  @Column({ type: 'varchar', length: 20, default: 'scheduled' })
  status!: MaintenanceStatus;

  @Column({ name: 'completed_date', type: Date, nullable: true })
  completedDate?: string | null;

  @CreateDateColumn({ name: 'created_at' })
  createdAt!: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt!: Date;
}

/** Append-only lifecycle events for vehicles, trips and maintenance. */
@Entity('fleet_events')
@Index(['organizationId'])
@Index(['organizationId', 'vehicleId'])
export class FleetEvent {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ name: 'organization_id', length: 100 })
  organizationId!: string;

  @Column({ name: 'vehicle_id', type: 'uuid', nullable: true })
  vehicleId?: string | null;

  @Column({ length: 80 })
  action!: string;

  @Column({ type: 'text', nullable: true })
  detail?: string | null;

  @Column({ name: 'actor_id', length: 100, nullable: true })
  actorId?: string | null;

  @CreateDateColumn({ name: 'created_at' })
  createdAt!: Date;
}
