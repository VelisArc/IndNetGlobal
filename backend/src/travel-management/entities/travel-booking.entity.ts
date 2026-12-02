import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  Index,
  CreateDateColumn,
  UpdateDateColumn,
} from 'typeorm';

export const TravelBookingType = {
  FLIGHT: 'flight',
  HOTEL: 'hotel',
  TRAIN: 'train',
  CAB: 'cab',
  RAIL: 'rail',
  OTHER: 'other',
} as const;
export type TravelBookingType =
  (typeof TravelBookingType)[keyof typeof TravelBookingType];

export const TravelBookingStatus = {
  BOOKED: 'booked',
  CONFIRMED: 'confirmed',
  CANCELLED: 'cancelled',
  COMPLETED: 'completed',
} as const;
export type TravelBookingStatus =
  (typeof TravelBookingStatus)[keyof typeof TravelBookingStatus];

@Entity('travel_bookings')
@Index(['organizationId'])
@Index(['organizationId', 'travelRequestId'])
@Index(['organizationId', 'bookingType'])
export class TravelBooking {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ name: 'organization_id' })
  organizationId!: string;

  @Column({ name: 'travel_request_id', length: 60 })
  travelRequestId!: string;

  @Column({
    name: 'booking_type',
    type: 'varchar',
    length: 20,
  })
  bookingType!: TravelBookingType;

  @Column({ name: 'booking_reference', length: 100 })
  bookingReference!: string;

  @Column({ name: 'provider', length: 150 })
  provider!: string;

  @Column({ name: 'from_location', length: 150 })
  fromLocation!: string;

  @Column({ name: 'to_location', length: 150 })
  toLocation!: string;

  @Column({ name: 'departure_date', type: Date, nullable: true })
  departureDate!: string | null;

  @Column({ name: 'departure_time', type: 'time', nullable: true })
  departureTime!: string | null;

  @Column({ name: 'return_date', type: Date, nullable: true })
  returnDate!: string | null;

  @Column({ name: 'return_time', type: 'time', nullable: true })
  returnTime!: string | null;

  @Column({ type: 'decimal', precision: 14, scale: 2, default: 0 })
  amount!: number;

  @Column({ length: 10, default: 'INR' })
  currency!: string;

  @Column({
    name: 'booking_status',
    type: 'varchar',
    length: 20,
    default: 'booked',
  })
  bookingStatus!: TravelBookingStatus;

  @Column({ name: 'booking_date', type: 'timestamptz' })
  bookingDate!: Date;

  @Column({ name: 'receipt_file_url', length: 500, nullable: true })
  receiptFileUrl!: string | null;

  @Column({ name: 'receipt_file_name', length: 300, nullable: true })
  receiptFileName!: string | null;

  @Column({ name: 'created_by', length: 60 })
  createdBy!: string;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt!: Date;

  @UpdateDateColumn({ name: 'updated_at', type: 'timestamptz' })
  updatedAt!: Date;
}
