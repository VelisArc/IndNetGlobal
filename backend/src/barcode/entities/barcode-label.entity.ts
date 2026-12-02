import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  Index,
} from 'typeorm';

export type BarcodeSymbology = 'code128' | 'ean13' | 'qr' | 'code39';
export type BarcodeEntityType =
  | 'product'
  | 'variant'
  | 'inventory_item'
  | 'lot'
  | 'serial'
  | 'purchase_order'
  | 'sales_order'
  | 'shipment'
  | 'requisition';

/** A printable, verifiable label issued for an entity in the workspace. */
@Entity('barcode_labels')
@Index(['organization_id', 'entity_type', 'created_at'])
@Index(['organization_id', 'code'], { unique: true })
export class BarcodeLabel {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organization_id: string;

  @Column({ length: 80 })
  code: string;

  @Column({ type: 'varchar', length: 20, default: 'code128' })
  symbology: BarcodeSymbology;

  @Column({ type: 'text' })
  payload: string;

  @Column({ type: 'varchar', length: 40 })
  entity_type: BarcodeEntityType;

  @Column({ length: 100 })
  entity_id: string;

  @Column({ length: 300, nullable: true })
  label_text: string;

  @Column({ type: 'int', default: 1 })
  copies: number;

  @Column({ type: 'int', default: 0 })
  printed_count: number;

  @Column({ type: 'uuid', nullable: true })
  created_by: string;

  @CreateDateColumn()
  created_at: Date;
}
