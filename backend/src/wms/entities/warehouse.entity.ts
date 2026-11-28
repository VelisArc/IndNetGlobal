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
import { User } from '../../iam/entities/user.entity';
import { Location } from './location.entity';
import { WarehouseZone } from './warehouse-zone.entity';

export enum WarehouseType {
  DISTRIBUTION = 'distribution',
  FULFILLMENT = 'fulfillment',
  COLD_STORAGE = 'cold_storage',
  HAZMAT = 'hazmat',
  BONDED = 'bonded',
  CONSOLIDATION = 'consolidation',
  CROSS_DOCK = 'cross_dock',
  MANUFACTURING = 'manufacturing',
  RETAIL = 'retail',
  OTHER = 'other',
}

export enum WarehouseStatus {
  ACTIVE = 'active',
  INACTIVE = 'inactive',
  MAINTENANCE = 'maintenance',
  CLOSED = 'closed',
}

@Entity('warehouses')
@Index(['organization_id', 'code'], { unique: true })
@Index(['organization_id', 'status'])
@Index(['organization_id', 'type'])
export class Warehouse {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', length: 50 })
  @Index()
  code: string;

  @Column({ type: 'varchar', length: 255 })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({
    type: 'enum',
    enum: WarehouseType,
    default: WarehouseType.DISTRIBUTION,
  })
  type: WarehouseType;

  @Column({
    type: 'enum',
    enum: WarehouseStatus,
    default: WarehouseStatus.ACTIVE,
  })
  status: WarehouseStatus;

  @Column({ type: 'text', nullable: true })
  address: string;

  @Column({ type: 'varchar', length: 100, nullable: true })
  city: string;

  @Column({ type: 'varchar', length: 100, nullable: true })
  state: string;

  @Column({ type: 'varchar', length: 20, nullable: true })
  postal_code: string;

  @Column({ type: 'varchar', length: 2, nullable: true })
  country: string;

  @Column({ type: 'varchar', length: 100, nullable: true })
  phone: string;

  @Column({ type: 'varchar', length: 100, nullable: true })
  email: string;

  @Column({ type: 'varchar', length: 100, nullable: true })
  manager_name: string;

  @Column({ type: 'uuid', nullable: true })
  manager_id: string;

  @ManyToOne(() => User, { nullable: true })
  @JoinColumn({ name: 'manager_id' })
  manager: User;

  @Column({ type: 'decimal', precision: 10, scale: 2, default: 0 })
  total_area_sqft: number;

  @Column({ type: 'decimal', precision: 10, scale: 2, default: 0 })
  usable_area_sqft: number;

  @Column({ type: 'decimal', precision: 10, scale: 2, default: 0 })
  clear_height_ft: number;

  @Column({ type: 'int', default: 0 })
  number_of_docks: number;

  @Column({ type: 'int', default: 0 })
  number_of_doors: number;

  @Column({ type: 'boolean', default: false })
  has_cold_storage: boolean;

  @Column({ type: 'boolean', default: false })
  has_hazmat_area: boolean;

  @Column({ type: 'boolean', default: false })
  has_bonded_area: boolean;

  @Column({ type: 'boolean', default: false })
  is_wms_enabled: boolean;

  @Column({ type: 'varchar', length: 100, nullable: true })
  wms_system: string;

  @Column({ type: 'jsonb', nullable: true })
  operating_hours: Record<string, { open: string; close: string; is_closed: boolean }>;

  @Column({ type: 'jsonb', nullable: true })
  capabilities: string[];

  @Column({ type: 'jsonb', nullable: true })
  certifications: Array<{
    name: string;
    issued_date: Date;
    expiry_date: Date;
    certificate_number: string;
  }>;

  @Column({ type: 'jsonb', nullable: true })
  metadata: Record<string, any>;

  @Column({ type: 'uuid' })
  @Index()
  organization_id: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ type: 'uuid', nullable: true })
  created_by_id: string;

  @ManyToOne(() => User, { nullable: true })
  @JoinColumn({ name: 'created_by_id' })
  created_by: User;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;

  @OneToMany(() => Location, (location) => location.warehouse)
  locations: Location[];

  @OneToMany(() => WarehouseZone, (zone) => zone.warehouse)
  zones: WarehouseZone[];

  // Computed properties
  get utilization_percentage(): number {
    if (this.total_area_sqft === 0) return 0;
    return (this.usable_area_sqft / this.total_area_sqft) * 100;
  }

  get is_active(): boolean {
    return this.status === WarehouseStatus.ACTIVE;
  }
}

// Compatibility name used by the warehouse-advanced module.
export { Warehouse as WarehouseEntity };
