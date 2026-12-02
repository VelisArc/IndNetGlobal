import {
  Check,
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

export type DeskType = 'dedicated' | 'hot' | 'visitor' | 'accessible';
export type DeskStatus = 'available' | 'assigned' | 'occupied' | 'maintenance';

export const DESK_TYPES: DeskType[] = ['dedicated', 'hot', 'visitor', 'accessible'];
export const DESK_STATUSES: DeskStatus[] = ['available', 'assigned', 'occupied', 'maintenance'];

/** A workstation within a facility room. */
@Entity('facility_desks')
@Check(
  'CHK_desk_type',
  "type IN ('dedicated','hot','visitor','accessible')",
)
@Check(
  'CHK_desk_status',
  "status IN ('available','assigned','occupied','maintenance')",
)
@Index('IDX_facility_desks_org_room', ['organizationId', 'roomId'])
@Index('IDX_facility_desks_org_status', ['organizationId', 'status'])
@Index('UQ_facility_desks_room_code', ['organizationId', 'roomId', 'code'], {
  unique: true,
})
export class Desk {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ name: 'organization_id', length: 100 })
  organizationId!: string;

  @Column({ name: 'room_id', type: 'uuid' })
  roomId!: string;

  @Column({ length: 40 })
  code!: string;

  @Column({ length: 160 })
  name!: string;

  @Column({ type: 'text', nullable: true })
  description?: string | null;

  @Column({ name: 'desk_type', type: 'varchar', length: 20, default: 'hot' })
  type!: DeskType;

  @Column({ name: 'status', type: 'varchar', length: 20, default: 'available' })
  status!: DeskStatus;

  @Column({ name: 'floor_number', type: 'int', nullable: true })
  floorNumber?: number | null;

  @Column({ name: 'row_label', length: 20, nullable: true })
  rowLabel?: string | null;

  @Column({ name: 'has_monitor', type: 'boolean', default: false })
  hasMonitor!: boolean;

  @Column({ name: 'has_docking_station', type: 'boolean', default: false })
  hasDockingStation!: boolean;

  @Column({ name: 'has_phone', type: 'boolean', default: false })
  hasPhone!: boolean;

  @Column({ name: 'assigned_to', length: 160, nullable: true })
  assignedTo?: string | null;

  @Column({ name: 'assigned_to_email', length: 160, nullable: true })
  assignedToEmail?: string | null;

  @Column({ name: 'assigned_at', type: Date, nullable: true })
  assignedAt?: Date | null;

  @Column({ name: 'is_accessible', type: 'boolean', default: false })
  isAccessible!: boolean;

  @CreateDateColumn({ name: 'created_at' })
  createdAt!: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt!: Date;
}
