import {
  Check,
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

export const FREIGHT_INVOICE_STATUSES = [
  'unreconciled',
  'matched',
  'variance',
  'disputed',
  'settled',
] as const;
export type FreightInvoiceStatus = (typeof FREIGHT_INVOICE_STATUSES)[number];

/** An invoice may only be settled once it has been reconciled or disputed. */
export const FREIGHT_INVOICE_SETTLE_SOURCES = [
  'matched',
  'variance',
  'disputed',
] as const;

/**
 * Carrier freight invoice reconciled against the booked freight cost. This is
 * deliberately distinct from inbound landed-cost allocation: it closes the
 * gap between what the carrier billed and what the booking was rated at;
 */
@Entity('freight_invoices')
@Check(
  'CHK_freight_invoice_status',
  "status IN ('unreconciled','matched','variance','disputed','settled')",
)
@Index('UQ_freight_invoice_number', ['organization_id', 'invoice_number'], {
  unique: true,
})
@Index('IDX_freight_invoice_org_status', [
  'organization_id',
  'status',
  'created_at',
])
@Index('IDX_freight_invoice_org_booking', ['organization_id', 'booking_id'])
export class FreightInvoice {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @Column('uuid', { nullable: true })
  booking_id: string | null;

  @Column({ length: 80 })
  invoice_number: string;

  @Column({ length: 200 })
  carrier_name: string;

  @Column({ type: Date })
  invoice_date: string;

  @Column({ type: Date, nullable: true })
  due_date: string | null;

  @Column({ type: 'decimal', precision: 14, scale: 2, default: 0 })
  invoiced_amount: number;

  @Column({ type: 'decimal', precision: 14, scale: 2, default: 0 })
  reconciled_amount: number;

  @Column({ type: 'decimal', precision: 14, scale: 2, default: 0 })
  variance: number;

  @Column({ type: 'varchar', length: 20, default: 'unreconciled' })
  status: FreightInvoiceStatus;

  @Column({ type: Date, nullable: true })
  settled_at: Date | null;

  @Column({ type: 'text', nullable: true })
  notes: string | null;

  @Column({ type: 'int', default: 1 })
  version: number;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}
