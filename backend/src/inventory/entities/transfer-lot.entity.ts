import { Check, Column, CreateDateColumn, Entity, Index, PrimaryColumn } from 'typeorm';

/** Physical lot provenance for a transfer movement, retained through receipt. */
@Entity('inventory_transfer_lots')
@Index('IDX_transfer_lot_source', ['source_lot_id'])
@Index('IDX_transfer_lot_destination', ['destination_lot_id'])
@Check('CHK_transfer_lot_received', 'quantity > 0 AND ((destination_lot_id IS NULL AND received_at IS NULL) OR (destination_lot_id IS NOT NULL AND received_at IS NOT NULL))')
export class InventoryTransferLot {
  @PrimaryColumn('uuid') movement_id: string;
  @Column('uuid') source_lot_id: string;
  @Column('uuid', { nullable: true }) destination_lot_id: string;
  @Column({ length: 100 }) lot_number: string;
  @Column({ length: 100, nullable: true }) batch_number: string;
  @Column({ nullable: true }) manufacturing_date: Date;
  @Column({ nullable: true }) expiry_date: Date;
  @Column('decimal', { precision: 12, scale: 4 }) quantity: number;
  @CreateDateColumn() created_at: Date;
  @Column({ nullable: true }) received_at: Date;
}
