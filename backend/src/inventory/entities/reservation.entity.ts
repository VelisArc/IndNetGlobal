import { Check, Column, CreateDateColumn, Entity, Index, JoinColumn, ManyToOne, PrimaryGeneratedColumn } from 'typeorm';
import { InventoryItem, Warehouse } from './index';

/** A reference owns a portion of an item's reserved balance. */
@Entity('inventory_reservations')
@Index('UQ_inventory_reservation_reference', ['item_id', 'reference_type', 'reference'], { unique: true })
@Check('CHK_inventory_reservation_quantity', '"quantity" > 0 AND "released_quantity" >= 0 AND "released_quantity" <= "quantity"')
export class InventoryReservation {
  @PrimaryGeneratedColumn('uuid') id: string;
  @Column('uuid') item_id: string;
  @ManyToOne(() => InventoryItem, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'item_id' }) item: InventoryItem;
  @Column({ length: 50 }) reference_type: string;
  @Column({ length: 200 }) reference: string;
  @Column('decimal', { precision: 12, scale: 4 }) quantity: number;
  @Column('decimal', { precision: 12, scale: 4, default: 0 }) released_quantity: number;
  @Column({ length: 20, default: 'managed' }) origin: 'managed' | 'legacy';
  @Column({ nullable: true }) created_by: string;
  @CreateDateColumn() created_at: Date;
}

@Entity('inventory_reservation_releases')
@Index('UQ_inventory_reservation_release_request', ['reservation_id', 'request_id'], { unique: true })
@Check('CHK_inventory_reservation_release_quantity', '"quantity" > 0')
export class InventoryReservationRelease {
  @PrimaryGeneratedColumn('uuid') id: string;
  @Column('uuid') reservation_id: string;
  @ManyToOne(() => InventoryReservation, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'reservation_id' }) reservation: InventoryReservation;
  @Column('uuid') request_id: string;
  @Column('decimal', { precision: 12, scale: 4 }) quantity: number;
  @Column({ nullable: true }) created_by: string;
  @CreateDateColumn() created_at: Date;
}

/** Transfer metadata is retained independently of individual movement lines. */
@Entity('inventory_transfers')
@Index('UQ_inventory_transfer_reference', ['reference'], { unique: true })
@Index('UQ_inventory_transfer_request', ['organization_id', 'request_id'], { unique: true })
export class InventoryTransfer {
  @PrimaryGeneratedColumn('uuid') id: string;
  @Column() organization_id: string;
  @Column({ length: 100 }) reference: string;
  @Column('uuid', { nullable: true }) request_id: string;
  @Column({ length: 64 }) payload_hash: string;
  @Column('uuid') from_warehouse_id: string;
  @Column('uuid') to_warehouse_id: string;
  @ManyToOne(() => Warehouse, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'from_warehouse_id' }) from_warehouse: Warehouse;
  @ManyToOne(() => Warehouse, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'to_warehouse_id' }) to_warehouse: Warehouse;
  @Column({ length: 40, nullable: true }) expected_arrival: string;
  @Column({ length: 100, nullable: true }) carrier: string;
  @Column({ length: 200, nullable: true }) tracking_number: string;
  @Column({ type: 'text', nullable: true }) notes: string;
  @Column({ nullable: true }) created_by: string;
  @CreateDateColumn() created_at: Date;
}
