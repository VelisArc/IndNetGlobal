import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  ManyToOne,
  JoinColumn,
  Index,
  Unique,
} from 'typeorm';
import { Organization } from '../../iam/entities/organization.entity';
import { Warehouse } from './warehouse.entity';
import { WarehouseZone } from './warehouse-zone.entity';

export enum LocationType {
  RECEIVING = 'receiving',
  PUTAWAY = 'putaway',
  BULK_STORAGE = 'bulk_storage',
  PICK_FACE = 'pick_face',
  OVERFLOW = 'overflow',
  PACKING = 'packing',
  SHIPPING = 'shipping',
  QUALITY_HOLD = 'quality_hold',
  QUARANTINE = 'quarantine',
  RETURNS = 'returns',
  KITTING = 'kitting',
  VALUE_ADDED = 'value_added',
  STAGING = 'staging',
  TRANSIT = 'transit',
  OTHER = 'other',
}

export enum LocationStatus {
  ACTIVE = 'active',
  INACTIVE = 'inactive',
  BLOCKED = 'blocked',
  MAINTENANCE = 'maintenance',
  FULL = 'full',
}

@Entity('locations')
@Unique(['warehouse_id', 'zone_id', 'code'])
@Index(['warehouse_id', 'zone_id'])
@Index(['warehouse_id', 'type'])
@Index(['warehouse_id', 'status'])
@Index(['warehouse_id', 'aisle', 'rack', 'level', 'position'])
export class Location {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', length: 50 })
  code: string;

  @Column({ type: 'varchar', length: 255, nullable: true })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({
    type: 'enum',
    enum: LocationType,
  })
  type: LocationType;

  @Column({
    type: 'enum',
    enum: LocationStatus,
    default: LocationStatus.ACTIVE,
  })
  status: LocationStatus;

  @Column({ type: 'varchar', length: 20, nullable: true })
  aisle: string;

  @Column({ type: 'varchar', length: 20, nullable: true })
  rack: string;

  @Column({ type: 'varchar', length: 20, nullable: true })
  level: string;

  @Column({ type: 'varchar', length: 20, nullable: true })
  position: string;

  @Column({ type: 'decimal', precision: 10, scale: 2, default: 0 })
  length_cm: number;

  @Column({ type: 'decimal', precision: 10, scale: 2, default: 0 })
  width_cm: number;

  @Column({ type: 'decimal', precision: 10, scale: 2, default: 0 })
  height_cm: number;

  @Column({ type: 'decimal', precision: 10, scale: 2, default: 0 })
  max_weight_kg: number;

  @Column({ type: 'decimal', precision: 10, scale: 2, default: 0 })
  max_volume_cubic_m: number;

  @Column({ type: 'decimal', precision: 10, scale: 2, default: 0 })
  current_weight_kg: number;

  @Column({ type: 'decimal', precision: 10, scale: 2, default: 0 })
  current_volume_cubic_m: number;

  @Column({ type: 'boolean', default: true })
  is_pickable: boolean;

  @Column({ type: 'boolean', default: true })
  is_putaway_allowed: boolean;

  @Column({ type: 'boolean', default: false })
  is_replenishment_source: boolean;

  @Column({ type: 'int', default: 0 })
  priority: number;

  @Column({ type: 'jsonb', nullable: true })
  allowed_product_types: string[];

  @Column({ type: 'jsonb', nullable: true })
  restricted_product_types: string[];

  @Column({ type: 'jsonb', nullable: true })
  metadata: Record<string, any>;

  @Column({ type: 'uuid' })
  @Index()
  warehouse_id: string;

  @ManyToOne(() => Warehouse, (warehouse) => warehouse.locations)
  @JoinColumn({ name: 'warehouse_id' })
  warehouse: Warehouse;

  @Column({ type: 'uuid', nullable: true })
  @Index()
  zone_id: string;

  @ManyToOne(() => WarehouseZone, (zone) => zone.locations, { nullable: true })
  @JoinColumn({ name: 'zone_id' })
  zone: WarehouseZone;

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
  get full_address(): string {
    const parts = [this.aisle, this.rack, this.level, this.position].filter(Boolean);
    return parts.join('-');
  }

  get volume_utilization_percentage(): number {
    if (this.max_volume_cubic_m === 0) return 0;
    return (this.current_volume_cubic_m / this.max_volume_cubic_m) * 100;
  }

  get weight_utilization_percentage(): number {
    if (this.max_weight_kg === 0) return 0;
    return (this.current_weight_kg / this.max_weight_kg) * 100;
  }

  get is_full(): boolean {
    return this.volume_utilization_percentage >= 95 || this.weight_utilization_percentage >= 95;
  }

  get available_volume(): number {
    return Math.max(0, this.max_volume_cubic_m - this.current_volume_cubic_m);
  }

  get available_weight(): number {
    return Math.max(0, this.max_weight_kg - this.current_weight_kg);
  }
}

// Compatibility name used by the warehouse-advanced module.
export { Location as LocationEntity };
