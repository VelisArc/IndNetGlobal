import {
  Check,
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
} from 'typeorm';

export const CONSIGNMENT_STATUSES = [
  'planned',
  'tendered',
  'accepted',
  'picked_up',
  'in_transit',
  'delivered',
  'exception',
  'cancelled',
] as const;
export type ConsignmentStatus = (typeof CONSIGNMENT_STATUSES)[number];

export const CONSIGNMENT_TRANSITIONS: Record<ConsignmentStatus, ConsignmentStatus[]> = {
  planned: ['tendered', 'cancelled'],
  tendered: ['accepted', 'planned', 'cancelled'],
  accepted: ['picked_up', 'cancelled'],
  picked_up: ['in_transit', 'exception', 'delivered'],
  in_transit: ['exception', 'delivered'],
  exception: ['in_transit', 'delivered', 'cancelled'],
  delivered: [],
  cancelled: [],
};

@Entity('freight_consignments')
@Check(
  'CHK_freight_consignment_status',
  "status IN ('planned','tendered','accepted','picked_up','in_transit','delivered','exception','cancelled')",
)
@Check('CHK_freight_consignment_weight', 'chargeable_weight_kg >= 0')
@Index('UQ_freight_consignment_number', ['organization_id', 'consignment_number'], {
  unique: true,
})
@Index('IDX_freight_consignments_org_status', [
  'organization_id',
  'status',
  'created_at',
])
@Index('IDX_freight_consignments_carrier', ['organization_id', 'carrier_id', 'created_at'])
export class FreightConsignment {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @Column({ length: 80 })
  consignment_number: string;

  @Column('uuid', { nullable: true })
  carrier_id: string | null;

  @Column({ length: 200, default: '' })
  carrier_name: string;

  @Column({ length: 20, default: 'road' })
  mode: string;

  @Column({ type: 'varchar', length: 30, default: 'planned' })
  status: ConsignmentStatus;

  @Column('uuid', { nullable: true })
  shipment_id: string | null;

  @Column('uuid', { nullable: true })
  purchase_order_id: string | null;

  @Column('uuid', { nullable: true })
  supplier_return_id: string | null;

  @Column({ length: 200, default: '' })
  origin_address: string;

  @Column({ length: 120, default: '' })
  origin_city: string;

  @Column({ length: 20, default: '' })
  origin_pin: string;

  @Column({ length: 200, default: '' })
  destination_address: string;

  @Column({ length: 120, default: '' })
  destination_city: string;

  @Column({ length: 20, default: '' })
  destination_pin: string;

  @Column({ length: 300, default: '' })
  consignee_name: string;

  @Column({ length: 40, default: '' })
  consignee_phone: string;

  @Column('decimal', { precision: 14, scale: 3, default: 0 })
  declared_weight_kg: number;

  @Column({ type: 'int', default: 0 })
  packages: number;

  @Column('decimal', { precision: 14, scale: 3, default: 0 })
  length_cm: number;

  @Column('decimal', { precision: 14, scale: 3, default: 0 })
  width_cm: number;

  @Column('decimal', { precision: 14, scale: 3, default: 0 })
  height_cm: number;

  @Column('decimal', { precision: 14, scale: 3, default: 0 })
  volume_cbm: number;

  /** max(actual, volumetric) weight in kg — the billable basis. */
  @Column('decimal', { precision: 14, scale: 3, default: 0 })
  chargeable_weight_kg: number;

  @Column('decimal', { precision: 15, scale: 2, default: 0 })
  declared_value: number;

  @Column('decimal', { precision: 15, scale: 2, default: 0 })
  freight_quoted: number;

  @Column('decimal', { precision: 15, scale: 2, default: 0 })
  freight_agreed: number;

  /** Carrier invoice amount compared against freight_agreed. */
  @Column('decimal', { precision: 15, scale: 2, default: 0 })
  freight_invoiced: number;

  @Column({ length: 10, default: 'INR' })
  currency: string;

  @Column({ length: 120, default: '' })
  carrier_reference: string;

  @Column({ type: Date, nullable: true })
  tendered_at: Date | null;

  @Column({ type: Date, nullable: true })
  accepted_at: Date | null;

  @Column({ type: Date, nullable: true })
  picked_up_at: Date | null;

  @Column({ type: Date, nullable: true })
  delivered_at: Date | null;

  @Column({ type: 'int', nullable: true })
  transit_days_actual: number | null;

  @Column({ type: 'text', default: '' })
  pod_notes: string;

  /** Base64 image URL or document link for the proof of delivery. */
  @Column({ length: 500, default: '' })
  pod_attachment_url: string;

  @Column({ type: 'int', default: 1 })
  version: number;

  @Column('uuid', { nullable: true })
  created_by: string | null;

  @Column({ length: 200, default: '' })
  creator_name: string;

  @CreateDateColumn()
  created_at: Date;
}