import {
  Check,
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

export const ASSET_STATUSES = [
  'in_stock',
  'allocated',
  'in_service',
  'scrapped',
] as const;
export type AssetStatus = (typeof ASSET_STATUSES)[number];

// A unit committed to a customer/order (allocated) is first returned to stock
// or placed into service; scrapping committed stock directly is not allowed, so
// a deallocation decision is always explicit;
export const ASSET_STATUS_TRANSITIONS: Record<AssetStatus, AssetStatus[]> = {
  in_stock: ['allocated', 'scrapped'],
  allocated: ['in_stock', 'in_service'],
  in_service: ['in_stock', 'scrapped'],
  scrapped: [],
};

export const ASSET_SOURCES = ['manual', 'production', 'purchase', 'import'] as const;
export type AssetSource = (typeof ASSET_SOURCES)[number];

/**
 * A serialised unit of a finished good. Serials are the join point between
 * production output, stock, warranty registration and field service: the same
 * row is referenced by a production order, a warranty registration and every
 * service ticket raised against the unit;
 */
@Entity('asset_serials')
@Check(
  'CHK_asset_serial_status',
  "status IN ('in_stock','allocated','in_service','scrapped')",
)
@Index('UQ_asset_serial_number', ['organization_id', 'serial_number'], {
  unique: true,
})
@Index('IDX_asset_serials_org_status', [
  'organization_id',
  'status',
  'created_at',
])
@Index('IDX_asset_serials_sku', ['organization_id', 'sku'])
export class AssetSerial {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @Column({ length: 120 })
  serial_number: string;

  @Column({ length: 120, default: '' })
  sku: string;

  @Column({ length: 300 })
  item_name: string;

  @Column({ nullable: true })
  product_id: string | null;

  /** Where the unit physically sits (last known warehouse). */
  @Column({ nullable: true })
  warehouse_id: string | null;

  @Column({ length: 200, default: '' })
  warehouse_name: string;

  /** Production order that produced this unit, when applicable. */
  @Column({ nullable: true })
  production_order_id: string | null;

  @Column({ length: 80, default: '' })
  production_order_number: string;

  @Column({ type: 'varchar', length: 20, default: 'manual' })
  source: AssetSource;

  @Column({ type: 'varchar', length: 20, default: 'in_stock' })
  status: AssetStatus;

  @Column({ nullable: true })
  inventory_item_id: string | null;

  /** Current custodian: an organisation, customer or employee label. */
  @Column({ length: 300, default: '' })
  current_holder: string;

  @Column({ length: 200, default: '' })
  customer_name: string;

  @Column({ length: 120, default: '' })
  customer_reference: string;

  @Column({ type: Date, nullable: true })
  manufactured_date: string | null;

  @Column({ type: Date, nullable: true })
  warranty_expiry: string | null;

  @Column({ type: Date, nullable: true })
  scrapped_at: string | null;

  @Column({ length: 300, default: '' })
  scrap_reason: string;

  @Column({ type: 'text', default: '' })
  notes: string;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}

/**
 * Lifecycle ledger for one serial: creation transitions, allocation to customer
 * or order, warranty claims and scrapping;
 */
@Entity('asset_serial_events')
@Index('IDX_asset_serial_events', ['serial_id', 'created_at'])
export class AssetSerialEvent {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @Column()
  serial_id: string;

  @Column({ length: 40 })
  kind: string;

  @Column({ length: 500 })
  message: string;

  @Column({ length: 40, default: '' })
  from_status: string;

  @Column({ length: 40, default: '' })
  to_status: string;

  @Column({ nullable: true })
  actor_id: string | null;

  @Column({ length: 200, default: '' })
  actor_name: string;

  @Column({ type: 'simple-json', nullable: true })
  metadata: Record<string, unknown> | null;

  @CreateDateColumn()
  created_at: Date;
}
