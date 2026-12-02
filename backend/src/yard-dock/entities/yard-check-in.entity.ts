import {
  Check,
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

export const CHECK_IN_DIRECTIONS = ['inbound', 'outbound'] as const;
export type CheckInDirection = (typeof CHECK_IN_DIRECTIONS)[number];

export const CHECK_IN_STATUSES = [
  'checked_in',
  'moved',
  'at_door',
  'loading',
  'unloading',
  'departed',
  'rejected',
  'waiting',
] as const;
export type CheckInStatus = (typeof CHECK_IN_STATUSES)[number];

/** An arrival event for one trailer in the yard. */
@Entity('yd_check_ins')
@Check(
  'CHK_check_in_status',
  "status IN ('checked_in','moved','at_door','loading','unloading','departed','rejected','waiting')",
)
@Check(
  'CHK_check_in_direction',
  "direction IN ('inbound','outbound')",
)
@Check('CHK_check_in_dwell', 'dwell_minutes >= 0')
@Index('UQ_check_in_number', ['organization_id', 'check_in_number'], {
  unique: true,
})
@Index('IDX_check_in_org_status', ['organization_id', 'status', 'created_at'])
@Index('IDX_check_in_org_appointment', ['organization_id', 'appointment_id'])
@Index('IDX_check_in_org_spot', ['organization_id', 'assigned_spot_id', 'status'])
export class YardCheckIn {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @Column({ length: 40 })
  check_in_number: string;

  @Column('uuid')
  warehouse_id: string;

  @Column('uuid', { nullable: true })
  appointment_id: string | null;

  @Column({ length: 60, default: '' })
  trailer_no: string;

  @Column({ length: 60, default: '' })
  chassis_no: string;

  @Column({ length: 60, default: '' })
  seal_no: string;

  @Column({ length: 160, default: '' })
  driver_name: string;

  @Column({ length: 40, default: '' })
  driver_phone: string;

  @Column({ length: 160, default: '' })
  carrier: string;

  @Column({ type: 'varchar', length: 12, default: 'inbound' })
  direction: CheckInDirection;

  @Column({ type: 'timestamptz', default: () => 'NOW()' })
  check_in_at: Date;

  @Column({ type: 'timestamptz', nullable: true })
  check_out_at: Date | null;

  @Column('uuid', { nullable: true })
  assigned_spot_id: string | null;

  @Column({ type: 'varchar', length: 16, default: 'waiting' })
  status: CheckInStatus;

  @Column({ type: 'integer', default: 0 })
  dwell_minutes: number;

  @Column({ type: 'boolean', default: false })
  detention_flag: boolean;

  @Column({ length: 40, default: '' })
  temperature_zone: string;

  @Column({ type: 'boolean', default: false })
  supports_cold_chain: boolean;

  @Column({ type: 'text', default: '' })
  notes: string;

  @Column('uuid', { nullable: true })
  created_by: string | null;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}