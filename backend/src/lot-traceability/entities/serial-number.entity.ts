import {
  Check,
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

export const SERIAL_STATUSES = [
  'in_stock',
  'shipped',
  'sold',
  'returned',
  'scrapped',
] as const;
export type SerialStatus = (typeof SERIAL_STATUSES)[number];

/** A serial number belonging to a lot, optionally tracked to a customer. */
@Entity('serial_numbers')
@Check('CHK_serial_status', "status IN ('in_stock','shipped','sold','returned','scrapped')")
@Index('UQ_serial_number', ['organization_id', 'serial_number'], { unique: true })
@Index('IDX_serial_lot', ['organization_id', 'lot_id'])
export class SerialNumber {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @Column({ length: 120 })
  serial_number: string;

  @Column('uuid')
  lot_id: string;

  @Column({ length: 120 })
  product_sku: string;

  @Column({ type: 'varchar', length: 16, default: 'in_stock' })
  status: SerialStatus;

  @Column({ length: 240, default: '' })
  customer_ref: string;

  @Column('uuid', { nullable: true })
  shipment_id: string | null;

  @Column({ type: 'text', default: '' })
  notes: string;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}
