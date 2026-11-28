import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
  ManyToOne,
  JoinColumn,
  VersionColumn,
} from 'typeorm';
import { Organization } from '../../iam/entities/organization.entity';
import { Product } from '../../catalog/entities/product.entity';

@Entity('inventory_warehouses')
@Index(['organization_id'])
export class Warehouse {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @Column({ length: 300 })
  name: string;

  @Column({ length: 100 })
  code: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ length: 500, nullable: true })
  address: string;

  @Column({ nullable: true, length: 100 })
  city: string;

  @Column({ nullable: true, length: 100 })
  state: string;

  @Column({ nullable: true, length: 100 })
  country: string;

  @Column({ nullable: true, length: 20 })
  pin_code: string;

  @Column({ nullable: true, type: 'decimal', precision: 10, scale: 7 })
  latitude: number;

  @Column({ nullable: true, type: 'decimal', precision: 10, scale: 7 })
  longitude: number;

  @Column({ length: 50, default: 'active' })
  status: string;

  @Column({ length: 50, default: 'general' })
  warehouse_type: string; // general, cold_storage, hazmat, bonded

  @Column({ type: 'simple-json', nullable: true })
  capacity: {
    total_sqft: number;
    used_sqft: number;
    total_bins: number;
    used_bins: number;
  };

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}

@Entity('inventory_items')
@Index(['warehouse_id'])
@Index(['product_id'])
@Index(['sku'])
export class InventoryItem {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  warehouse_id: string;

  @ManyToOne(() => Warehouse)
  @JoinColumn({ name: 'warehouse_id' })
  warehouse: Warehouse;

  @Column({ nullable: true })
  product_id: string;

  @ManyToOne(() => Product, { nullable: true })
  @JoinColumn({ name: 'product_id' })
  product: Product;

  @Column({ length: 100 })
  sku: string;

  @Column({ length: 300 })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column('decimal', { precision: 12, scale: 4, default: 0 })
  quantity_on_hand: number;

  @Column('decimal', { precision: 12, scale: 4, default: 0 })
  quantity_reserved: number;

  @Column('decimal', { precision: 12, scale: 4, default: 0 })
  quantity_available: number;

  @Column('decimal', { precision: 12, scale: 4, default: 0 })
  quantity_on_order: number;

  @Column('decimal', { precision: 12, scale: 4, default: 0 })
  quantity_damaged: number;

  @Column('decimal', { precision: 12, scale: 2, nullable: true })
  unit_cost: number;

  @Column('decimal', { precision: 12, scale: 2, nullable: true })
  average_cost: number;

  @Column('decimal', { precision: 12, scale: 2, nullable: true })
  selling_price: number;

  @Column({ length: 20, default: 'in_stock' })
  status: string; // in_stock, low_stock, out_of_stock, reserved, damaged, in_transit

  @Column({ nullable: true })
  location_zone: string;

  @Column({ nullable: true })
  location_aisle: string;

  @Column({ nullable: true })
  location_bin: string;

  @Column({ nullable: true })
  location_shelf: string;

  @Column({ nullable: true, length: 50 })
  unit_of_measure: string;

  @Column({ default: 0 })
  reorder_point: number;

  @Column({ default: 0 })
  reorder_quantity: number;

  @Column({ default: true })
  is_active: boolean;

  @Column({ type: 'simple-json', nullable: true })
  batch_info: {
    batch_number: string;
    manufacturing_date: string;
    expiry_date: string;
    lot_number: string;
  };

  @VersionColumn()
  version: number;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}

@Entity('inventory_movements')
@Index(['item_id'])
@Index(['warehouse_id'])
export class InventoryMovement {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  item_id: string;

  @Column()
  warehouse_id: string;

  @ManyToOne(() => Warehouse)
  @JoinColumn({ name: 'warehouse_id' })
  warehouse: Warehouse;

  @Column({ length: 50 })
  movement_type: string; // in, out, transfer, adjustment, return, damage

  @Column('decimal', { precision: 12, scale: 4 })
  quantity: number;

  @Column({ nullable: true, length: 300 })
  reference: string; // PO number, SO number, etc;

  @Column({ length: 50, nullable: true })
  reference_type: string; // purchase_order, sales_order, transfer, adjustment

  @Column({ type: 'text', nullable: true })
  notes: string;

  @Column({ nullable: true })
  performed_by: string;

  @Column({ nullable: true })
  source_warehouse_id: string;

  @Column({ nullable: true })
  destination_warehouse_id: string;

  @Column({ default: 'completed', length: 50 })
  status: string;

  @CreateDateColumn()
  created_at: Date;
}

@Entity('inventory_adjustments')
@Index(['warehouse_id'])
export class InventoryAdjustment {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  warehouse_id: string;

  @Column({ type: 'simple-json' })
  adjustments: any[]; // [{item_id, quantity_change, reason}]

  @Column({ length: 200 })
  reason: string;

  @Column({ length: 50 })
  adjustment_type: string; // manual, cycle_count, shrinkage, damage

  @Column({ nullable: true })
  performed_by: string;

  @Column({ default: 'pending', length: 50 })
  status: string;

  @Column({ type: 'text', nullable: true })
  notes: string;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}

@Entity('inventory_lots')
@Index(['item_id'])
@Index(['lot_number'])
export class InventoryLot {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  item_id: string;

  @ManyToOne(() => InventoryItem, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'item_id' })
  item: InventoryItem;

  @Column({ length: 100 })
  lot_number: string;

  @Column({ length: 100, nullable: true })
  batch_number: string;

  @Column('decimal', { precision: 12, scale: 4, default: 0 })
  quantity: number;

  @Column({ nullable: true })
  manufacturing_date: Date;

  @Column({ nullable: true })
  expiry_date: Date;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}
