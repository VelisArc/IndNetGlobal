import {
  Check,
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

export const ROOM_BOOKING_STATUSES = [
  'confirmed',
  'cancelled',
  'completed',
  'no_show',
] as const;
export type RoomBookingStatus = (typeof ROOM_BOOKING_STATUSES)[number];

/**
 * A confirmed reservation of a bookable room.
 *
 * Bookings are first-class rows (rather than being overloaded onto work
 * orders) so that overlap detection, attendee tracking and release are all
 * backed by real data. Canonical table: `facility_room_bookings`.
 */
@Entity('facility_room_bookings')
@Check(
  'CHK_room_booking_status',
  "status IN ('confirmed','cancelled','completed','no_show')",
)
@Check('CHK_room_booking_window', 'end_at > start_at')
@Index('IDX_room_bookings_org_room', ['organization_id', 'room_id'])
@Index('IDX_room_bookings_org_window', ['organization_id', 'start_at', 'end_at'])
@Index('IDX_room_bookings_org_status', ['organization_id', 'status'])
export class FacilityRoomBooking {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'organization_id', length: 100 })
  organizationId: string;

  @Column({ name: 'room_id', type: 'uuid' })
  roomId: string;

  @Column({ name: 'facility_id', type: 'uuid' })
  facilityId: string;

  @Column({ length: 200 })
  title: string;

  @Column({ type: 'text', nullable: true })
  purpose?: string | null;

  @Column({ name: 'start_at', type: 'timestamptz' })
  startAt: Date;

  @Column({ name: 'end_at', type: 'timestamptz' })
  endAt: Date;

  @Column({ name: 'booked_by', length: 160 })
  bookedBy: string;

  @Column({ name: 'booked_by_email', length: 160 })
  bookedByEmail: string;

  @Column({ name: 'attendee_count', type: 'integer', default: 1 })
  attendeeCount: number;

  @Column({ type: 'varchar', length: 20, default: 'confirmed' })
  status: RoomBookingStatus;

  @Column({ name: 'cancelled_reason', type: 'text', nullable: true })
  cancelledReason?: string | null;

  @Column({ name: 'created_by', type: 'uuid', nullable: true })
  createdBy?: string | null;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}
