import {
  Check,
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

export const ASN_STATUSES = ['draft', 'sent', 'received', 'cancelled'] as const;
export type AsnStatus = (typeof ASN_STATUSES)[number];

/** Pre-advice of a supplier shipment; no receipt is posted by this document. */
@Entity('advance_shipping_notices')
@Check('CHK_asn_status', "status IN ('draft','sent','received','cancelled')")
@Index('UQ_asn_number', ['organization_id', 'asn_number'], { unique: true })
@Index('IDX_asn_org_status', ['organization_id', 'status', 'created_at'])
@Index('IDX_asn_po', ['organization_id', 'purchase_order_id'])
export class AdvanceShippingNotice {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @Column({ length: 40 })
  asn_number: string;

  @Column('uuid')
  purchase_order_id: string;

  @Column('uuid', { nullable: true })
  acknowledgement_id: string | null;

  @Column({ length: 240, default: '' })
  supplier_name: string;

  @Column({ length: 120, default: '' })
  carrier_name: string;

  @Column({ length: 120, default: '' })
  tracking_number: string;

  @Column({ type: Date })
  shipment_date: string;

  @Column({ type: Date, nullable: true })
  estimated_arrival: string | null;

  @Column({ type: 'integer', default: 0 })
  package_count: number;

  @Column({ type: 'decimal', precision: 18, scale: 4, default: 0 })
  total_quantity: number;

  @Column({ type: 'decimal', precision: 18, scale: 4, default: 0 })
  total_weight_kg: number;

  @Column({ type: 'simple-json', default: '[]' })
  validation_issues: Array<Record<string, unknown>>;

  @Column({ type: 'varchar', length: 16, default: 'draft' })
  status: AsnStatus;

  @Column({ type: 'text', default: '' })
  notes: string;

  @Column('uuid', { nullable: true })
  created_by: string | null;

  @Column({ nullable: true })
  sent_at: Date | null;

  @Column({ nullable: true })
  received_at: Date | null;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}
