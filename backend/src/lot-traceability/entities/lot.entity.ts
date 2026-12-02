import {
  Check,
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

export const LOT_STATUSES = [
  'quarantined',
  'available',
  'blocked',
  'recalled',
  'expired',
  'consumed',
] as const;
export type LotStatus = (typeof LOT_STATUSES)[number];

export const QUALITY_STATUSES = ['pending', 'passed', 'failed'] as const;
export type QualityStatus = (typeof QUALITY_STATUSES)[number];

/** A batch/lot with manufacturing and expiry dates and a ledger-backed quantity. */
@Entity('lots')
@Check('CHK_lot_status', "status IN ('quarantined','available','blocked','recalled','expired','consumed')")
@Check('CHK_lot_quality', "quality_status IN ('pending','passed','failed')")
@Check('CHK_lot_quantity', 'quantity >= 0')
@Index('UQ_lot_number', ['organization_id', 'lot_number'], { unique: true })
@Index('IDX_lot_sku', ['organization_id', 'product_sku', 'status'])
@Index('IDX_lot_expiry', ['organization_id', 'expiry_date'])
@Index('IDX_lot_site', ['organization_id', 'site_code'])
export class Lot {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @Column({ length: 80 })
  lot_number: string;

  @Column({ length: 120 })
  product_sku: string;

  @Column({ length: 300, default: '' })
  product_name: string;

  @Column({ type: 'decimal', precision: 18, scale: 4, default: 0 })
  quantity: number;

  @Column({ length: 20, default: 'EA' })
  uom: string;

  @Column({ type: 'varchar', length: 16, default: 'quarantined' })
  status: LotStatus;

  @Column({ type: 'varchar', length: 12, default: 'pending' })
  quality_status: QualityStatus;

  @Column({ type: Date, nullable: true })
  mfg_date: string | null;

  @Column({ type: Date, nullable: true })
  expiry_date: string | null;

  @Column({ type: Date, nullable: true })
  received_date: string | null;

  @Column({ length: 120, default: 'MAIN' })
  site_code: string;

  @Column({ length: 120, default: '' })
  location: string;

  @Column({ length: 160, default: '' })
  supplier_lot_ref: string;

  @Column('uuid', { nullable: true })
  supplier_id: string | null;

  @Column({ type: 'text', default: '' })
  notes: string;

  @Column('uuid', { nullable: true })
  created_by: string | null;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}
