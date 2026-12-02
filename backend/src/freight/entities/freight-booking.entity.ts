import {
  Check,
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

export const FREIGHT_BOOKING_STATUSES = [
  'quote',
  'booked',
  'in_transit',
  'delivered',
  'cancelled',
] as const;
export type FreightBookingStatus = (typeof FREIGHT_BOOKING_STATUSES)[number];

/** Declared lifecycle: forward progress only, cancellable until delivery. */
export const FREIGHT_BOOKING_TRANSITIONS: Record<
  FreightBookingStatus,
  FreightBookingStatus[]
> = {
  quote: ['booked', 'cancelled'],
  booked: ['in_transit', 'cancelled'],
  in_transit: ['delivered', 'cancelled'],
  delivered: [],
  cancelled: [],
};

/**
 * A confirmed freight booking created from a lane rate card quote. The
 * shipment_id is an optional read-only link to the `shipment` module so a
 * booked booking can be tied to a delivery record without touching it;
 */
@Entity('freight_bookings')
@Check(
  'CHK_freight_booking_status',
  "status IN ('quote','booked','in_transit','delivered','cancelled')",
)
@Check(
  'CHK_freight_booking_mode',
  "mode IN ('road','rail','air','sea','courier')",
)
@Check(
  'CHK_freight_booking_service_level',
  "service_level IN ('economy','standard','express','same_day')",
)
@Index('UQ_freight_booking_number', ['organization_id', 'booking_number'], {
  unique: true,
})
@Index('IDX_freight_booking_org_status', [
  'organization_id',
  'status',
  'created_at',
])
@Index('IDX_freight_booking_org_lane', ['organization_id', 'lane_id'])
export class FreightBooking {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @Column({ length: 80 })
  booking_number: string;

  @Column('uuid', { nullable: true })
  lane_id: string | null;

  @Column('uuid', { nullable: true })
  shipment_id: string | null;

  @Column({ length: 200 })
  origin: string;

  @Column({ length: 200 })
  destination: string;

  @Column({ length: 20, default: 'road' })
  mode: string;

  @Column({ length: 200 })
  carrier_name: string;

  @Column({ length: 20, default: 'standard' })
  service_level: string;

  @Column({ type: 'decimal', precision: 12, scale: 3, default: 0 })
  actual_weight_kg: number;

  @Column({ type: 'decimal', precision: 12, scale: 3, default: 0 })
  chargeable_weight_kg: number;

  @Column({ type: 'decimal', precision: 10, scale: 2, default: 0 })
  length_cm: number;

  @Column({ type: 'decimal', precision: 10, scale: 2, default: 0 })
  width_cm: number;

  @Column({ type: 'decimal', precision: 10, scale: 2, default: 0 })
  height_cm: number;

  @Column({ type: 'int', default: 1 })
  pieces: number;

  @Column({ type: 'decimal', precision: 12, scale: 3, default: 0 })
  volumetric_weight_kg: number;

  @Column({ type: 'decimal', precision: 14, scale: 2, default: 0 })
  declared_value: number;

  @Column({ type: 'decimal', precision: 14, scale: 2, default: 0 })
  freight_cost: number;

  @Column({ type: 'decimal', precision: 14, scale: 2, default: 0 })
  fuel_surcharge: number;

  @Column({ type: 'decimal', precision: 6, scale: 2, default: 18 })
  tax_rate: number;

  @Column({ type: 'decimal', precision: 14, scale: 2, default: 0 })
  tax_amount: number;

  @Column({ type: 'decimal', precision: 14, scale: 2, default: 0 })
  total_cost: number;

  @Column({ type: 'int', nullable: true })
  transit_days: number | null;

  @Column({ type: 'varchar', length: 20, default: 'quote' })
  status: FreightBookingStatus;

  @Column({ length: 40, nullable: true })
  vehicle_number: string | null;

  @Column({ length: 80, nullable: true })
  lr_number: string | null;

  @Column({ type: Date, nullable: true })
  booking_date: string | null;

  @Column({ type: Date, nullable: true })
  expected_delivery: string | null;

  @Column({ type: Date, nullable: true })
  delivered_at: Date | null;

  @Column({ type: 'text', nullable: true })
  notes: string | null;

  @Column('uuid', { nullable: true })
  created_by: string | null;

  @Column({ type: 'int', default: 1 })
  version: number;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}
