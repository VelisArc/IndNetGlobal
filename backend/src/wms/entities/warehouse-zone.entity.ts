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
import { Warehouse } from './warehouse.entity';
import { Location } from './location.entity';

export enum ZoneType {
  RECEIVING = 'receiving',
  PUTAWAY = 'putaway',
  STORAGE = 'storage',
  PICKING = 'picking',
  PACKING = 'packing',
  SHIPPING = 'shipping',
  QUALITY = 'quality',
  RETURNS = 'returns',
  VALUE_ADDED = 'value_added',
  KITTING = 'kitting',
  COLD = 'cold',
  HAZMAT = 'hazmat',
  QUARANTINE = 'quarantine',
  STAGING = 'staging',
  OTHER = 'other',
}

@Entity('warehouse_zones')
@Index(['warehouse_id', 'code'], { unique: true })
@Index(['warehouse_id', 'type'])
export class WarehouseZone {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', length: 50 })
  code: string;

  @Column({ type: 'varchar', length: 255 })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({
    type: 'enum',
    enum: ZoneType,
  })
  type: ZoneType;

  @Column({ type: 'decimal', precision: 10, scale: 2, default: 0 })
  area_sqft: number;

  @Column({ type: 'decimal', precision: 10, scale: 2, default: 0 })
  capacity_cubic_ft: number;

  @Column({ type: 'int', default: 0 })
  max_locations: number;

  @Column({ type: 'boolean', default: true })
  is_active: boolean;

  @Column({ type: 'boolean', default: false })
  is_pickable: boolean;

  @Column({ type: 'boolean', default: false })
  is_replenishment_zone: boolean;

  @Column({ type: 'jsonb', nullable: true })
  allowed_product_types: string[];

  @Column({ type: 'jsonb', nullable: true })
  restricted_product_types: string[];

  @Column({ type: 'jsonb', nullable: true })
  metadata: Record<string, any>;

  @Column({ type: 'uuid' })
  @Index()
  warehouse_id: string;

  @ManyToOne(() => Warehouse, (warehouse) => warehouse.zones)
  @JoinColumn({ name: 'warehouse_id' })
  warehouse: Warehouse;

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

  @OneToMany(() => Location, (location) => location.zone)
  locations: Location[];
}

// Compatibility name used by the warehouse-advanced module.
export { WarehouseZone as WarehouseZoneEntity };
