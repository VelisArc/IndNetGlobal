import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

export const VEHICLE_STATUS = [
  'active',
  'maintenance',
  'idle',
  'in_transit',
  'retired',
] as const;
export type VehicleStatus = (typeof VEHICLE_STATUS)[number];

export const VEHICLE_TYPE = [
  'truck',
  'van',
  'car',
  'motorcycle',
  'trailer',
  'specialty',
] as const;
export type VehicleType = (typeof VEHICLE_TYPE)[number];

export interface VehicleLocation {
  latitude: number;
  longitude: number;
  timestamp: string;
  speed?: number;
  heading?: number;
}

export interface VehicleMaintenanceRecord {
  record_id: string;
  maintenance_type: string;
  service_date: string;
  cost: number;
  provider: string;
  next_service_due: string | null;
  notes: string;
}

@Entity('fleet_vehicles')
@Index('IDX_fleet_vehicle_org_status', [
  'organization_id',
  'status',
  'created_at',
])
@Index('IDX_fleet_vehicle_org_type', [
  'organization_id',
  'vehicle_type',
])
export class FleetVehicle {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @Column({ length: 100 })
  vehicle_id: string;

  @Column({ length: 200 })
  vehicle_name: string;

  @Column({ type: 'varchar', length: 40 })
  vehicle_type: VehicleType;

  @Column({ type: 'varchar', length: 40, default: 'active' })
  status: VehicleStatus;

  @Column({ length: 100, nullable: true })
  license_plate: string | null;

  @Column({ length: 100, nullable: true })
  vin: string | null;

  @Column({ length: 200, nullable: true })
  make: string | null;

  @Column({ length: 200, nullable: true })
  model: string | null;

  @Column({ type: 'int', nullable: true })
  year: number | null;

  @Column({ type: 'decimal', precision: 10, scale: 2, default: 0 })
  purchase_cost: number;

  @Column({ type: 'decimal', precision: 10, scale: 2, default: 0 })
  current_value: number;

  @Column({ type: 'decimal', precision: 10, scale: 1, default: 0 })
  odometer_reading: number;

  @Column({ type: 'simple-json', default: '[]' })
  locations: VehicleLocation[];

  @Column({ type: 'simple-json', default: '[]' })
  maintenance_history: VehicleMaintenanceRecord[];

  @Column({ type: Date, nullable: true })
  last_service_date: string | null;

  @Column({ type: Date, nullable: true })
  next_service_due: string | null;

  @Column({ type: 'simple-json', default: '{}' })
  specifications: Record<string, unknown>;

  @Column({ type: 'simple-json', default: '{}' })
  metadata: Record<string, unknown>;

  @Column({ default: 1 })
  version: number;

  @Column({ nullable: true })
  created_by: string | null;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}
