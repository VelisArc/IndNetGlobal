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
import { Product } from '../../catalog/entities/product.entity';
import { Location } from './location.entity';
import { Warehouse } from './warehouse.entity';

export enum InventoryStatus {
  AVAILABLE = 'available',
  RESERVED = 'reserved',
  ALLOCATED = 'allocated',
  PICKED = 'picked',
  PACKED = 'packed',
  SHIPPED = 'shipped',
  ON_HOLD = 'on_hold',
  QUARANTINE = 'quarantine',
  DAMAGED = 'damaged',
  EXPIRED = 'expired',
  IN_TRANSIT = 'in_transit',
}

export enum InventoryOwnership {
  OWNED = 'owned',
  CONSIGNMENT = 'consignment',
  VENDOR_MANAGED = 'vendor_managed',
  CUSTOMER_OWNED = 'customer_owned',
  THIRD_PARTY = 'third_party',
}

@Entity('wms_inventory')
@Index(['warehouse_id', 'product_id', 'location_id', 'lot_number', 'status'])
@Index(['warehouse_id', 'product_id'])
@Index(['warehouse_id', 'location_id'])
@Index(['warehouse_id', 'lot_number'])
@Index(['warehouse_id', 'status'])
@Index(['warehouse_id', 'expiry_date'])
@Index(['organization_id', 'product_id', 'status'])
export class WMSInventory {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'decimal', precision: 18, scale: 4, default: 0 })
  quantity_on_hand: number;

  @Column({ type: 'decimal', precision: 18, scale: 4, default: 0 })
  quantity_available: number;

  @Column({ type: 'decimal', precision: 18, scale: 4, default: 0 })
  quantity_reserved: number;

  @Column({ type: 'decimal', precision: 18, scale: 4, default: 0 })
  quantity_allocated: number;

  @Column({ type: 'decimal', precision: 18, scale: 4, default: 0 })
  quantity_picked: number;

  @Column({ type: 'decimal', precision: 18, scale: 4, default: 0 })
  quantity_in_transit: number;

  @Column({
    type: 'enum',
    enum: InventoryStatus,
    default: InventoryStatus.AVAILABLE,
  })
  status: InventoryStatus;

  @Column({
    type: 'enum',
    enum: InventoryOwnership,
    default: InventoryOwnership.OWNED,
  })
  ownership: InventoryOwnership;

  @Column({ type: 'varchar', length: 100, nullable: true })
  @Index()
  lot_number: string;

  @Column({ type: 'varchar', length: 100, nullable: true })
  serial_number: string;

  @Column({ type: 'date', nullable: true })
  @Index()
  manufacture_date: Date;

  @Column({ type: 'date', nullable: true })
  @Index()
  expiry_date: Date;

  @Column({ type: 'date', nullable: true })
  received_date: Date;

  @Column({ type: 'varchar', length: 100, nullable: true })
  @Index()
  vendor_lot_number: string;

  @Column({ type: 'decimal', precision: 18, scale: 4, default: 0 })
  unit_cost: number;

  @Column({ type: 'varchar', length: 3, default: 'USD' })
  currency: string;

  @Column({ type: 'uuid', nullable: true })
  @Index()
  vendor_id: string;

  @Column({ type: 'varchar', length: 255, nullable: true })
  vendor_name: string;

  @Column({ type: 'uuid', nullable: true })
  @Index()
  purchase_order_id: string;

  @Column({ type: 'varchar', length: 50, nullable: true })
  purchase_order_number: string;

  @Column({ type: 'uuid', nullable: true })
  @Index()
  receipt_id: string;

  @Column({ type: 'jsonb', nullable: true })
  attributes: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  metadata: Record<string, any>;

  @Column({ type: 'uuid' })
  @Index()
  product_id: string;

  @ManyToOne(() => Product)
  @JoinColumn({ name: 'product_id' })
  product: Product;

  @Column({ type: 'uuid', nullable: true })
  @Index()
  location_id: string;

  @ManyToOne(() => Location, { nullable: true })
  @JoinColumn({ name: 'location_id' })
  location: Location;

  @Column({ type: 'uuid' })
  @Index()
  warehouse_id: string;

  @ManyToOne(() => Warehouse)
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

  // Computed properties
  get is_expired(): boolean {
    if (!this.expiry_date) return false;
    return new Date(this.expiry_date) < new Date();
  }

  get days_until_expiry(): number | null {
    if (!this.expiry_date) return null;
    const diffTime = new Date(this.expiry_date).getTime() - new Date().getTime();
    return Math.ceil(diffTime / (1000 * 60 * 60 * 24));
  }

  get total_value(): number {
    return this.quantity_on_hand * this.unit_cost;
  }

  get is_low_stock(): boolean {
    // This would need a reorder point from product
    return this.quantity_available <= 0;
  }
}

// Compatibility name used by the warehouse-advanced module.
export { WMSInventory as InventoryEntity };
