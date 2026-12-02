import {
  Check,
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

export type RoomType =
  | 'meeting'
  | 'conference'
  | 'huddle'
  | 'training'
  | 'desk'
  | 'private_office'
  | 'storage'
  | 'other';

export type RoomStatus = 'available' | 'occupied' | 'maintenance' | 'out_of_order';

export const ROOM_TYPES: RoomType[] = [
  'meeting',
  'conference',
  'huddle',
  'training',
  'desk',
  'private_office',
  'storage',
  'other',
];

export const ROOM_STATUSES: RoomStatus[] = [
  'available',
  'occupied',
  'maintenance',
  'out_of_order',
];

/** A bookable space within a facility. */
@Entity('facility_rooms')
@Check(
  'CHK_room_type',
  "type IN ('meeting','conference','huddle','training','desk','private_office','storage','other')",
)
@Check(
  'CHK_room_status',
  "status IN ('available','occupied','maintenance','out_of_order')",
)
@Check('CHK_room_capacity_positive', 'capacity > 0')
@Index('IDX_facility_rooms_org_facility', ['organizationId', 'facilityId'])
@Index('IDX_facility_rooms_org_status', ['organizationId', 'status'])
@Index('IDX_facility_rooms_org_type', ['organizationId', 'type'])
@Index('UQ_facility_rooms_facility_code', ['organizationId', 'facilityId', 'code'], {
  unique: true,
})
export class Room {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ name: 'organization_id', length: 100 })
  organizationId!: string;

  @Column({ name: 'facility_id', type: 'uuid' })
  facilityId!: string;

  @Column({ length: 40 })
  code!: string;

  @Column({ length: 160 })
  name!: string;

  @Column({ type: 'text', nullable: true })
  description?: string | null;

  @Column({ name: 'room_type', type: 'varchar', length: 20, default: 'meeting' })
  type!: RoomType;

  @Column({ name: 'status', type: 'varchar', length: 20, default: 'available' })
  status!: RoomStatus;

  @Column({ type: 'int', default: 1 })
  capacity!: number;

  @Column({ name: 'floor_number', type: 'int', nullable: true })
  floorNumber?: number | null;

  @Column({ name: 'wing_section', length: 60, nullable: true })
  wingSection?: string | null;

  @Column({ name: 'has_projector', type: 'boolean', default: false })
  hasProjector!: boolean;

  @Column({ name: 'has_whiteboard', type: 'boolean', default: false })
  hasWhiteboard!: boolean;

  @Column({ name: 'has_video_conference', type: 'boolean', default: false })
  hasVideoConference!: boolean;

  @Column({ name: 'has_phone', type: 'boolean', default: false })
  hasPhone!: boolean;

  @Column({ name: 'air_conditioning', type: 'boolean', default: false })
  airConditioning!: boolean;

  @Column({ name: 'hourly_rate', type: 'decimal', precision: 10, scale: 2, nullable: true })
  hourlyRate?: string | null;

  @Column({ name: 'is_bookable', type: 'boolean', default: true })
  isBookable!: boolean;

  @Column({ name: 'booking_lead_time_hours', type: 'int', default: 0 })
  bookingLeadTimeHours!: number;

  @Column({ name: 'booking_max_hours', type: 'int', nullable: true })
  bookingMaxHours?: number | null;

  @CreateDateColumn({ name: 'created_at' })
  createdAt!: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt!: Date;
}
