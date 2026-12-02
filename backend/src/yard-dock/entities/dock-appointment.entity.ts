import {
  Check,
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

export const APPOINTMENT_DIRECTIONS = ['inbound', 'outbound'] as const;
export type AppointmentDirection = (typeof APPOINTMENT_DIRECTIONS)[number];

export const APPOINTMENT_PRIORITIES = [
  'low',
  'medium',
  'high',
  'critical',
] as const;
export type AppointmentPriority = (typeof APPOINTMENT_PRIORITIES)[number];

export const APPOINTMENT_STATUSES = [
  'requested',
  'confirmed',
  'checked_in',
  'at_door',
  'completed',
  'no_show',
  'cancelled',
  'rescheduled',
] as const;
export type AppointmentStatus = (typeof APPOINTMENT_STATUSES)[number];

/** A carrier slot reservation against one dock door. */
@Entity('yd_appointments')
@Check(
  'CHK_appointment_status',
  "status IN ('requested','confirmed','checked_in','at_door','completed','no_show','cancelled','rescheduled')",
)
@Check(
  'CHK_appointment_direction',
  "direction IN ('inbound','outbound')",
)
@Check(
  'CHK_appointment_priority',
  "priority IN ('low','medium','high','critical')",
)
@Index('UQ_appointment_number', ['organization_id', 'appointment_number'], {
  unique: true,
})
@Index('IDX_appointment_org_status', ['organization_id', 'status', 'created_at'])
@Index('IDX_appointment_org_door', ['organization_id', 'door_id', 'window_start'])
@Index('IDX_appointment_org_window', ['organization_id', 'window_start', 'window_end'])
export class DockAppointment {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @Column({ length: 40 })
  appointment_number: string;

  @Column('uuid')
  warehouse_id: string;

  @Column('uuid', { nullable: true })
  door_id: string | null;

  @Column({ length: 160, default: '' })
  carrier: string;

  @Column({ length: 60, default: '' })
  carrier_code: string;

  @Column({ type: 'varchar', length: 12, default: 'inbound' })
  direction: AppointmentDirection;

  @Column({ length: 60, default: '' })
  bol_number: string;

  @Column({ length: 60, default: '' })
  po_number: string;

  @Column({ length: 60, default: '' })
  asn_number: string;

  @Column({ length: 60, default: '' })
  so_number: string;

  @Column({ length: 60, default: '' })
  trailer_no: string;

  @Column({ length: 160, default: '' })
  driver_name: string;

  @Column({ length: 40, default: '' })
  driver_phone: string;

  @Column({ type: 'timestamptz' })
  window_start: Date;

  @Column({ type: 'timestamptz' })
  window_end: Date;

  @Column({ type: 'varchar', length: 10, default: 'medium' })
  priority: AppointmentPriority;

  @Column({ type: 'varchar', length: 16, default: 'requested' })
  status: AppointmentStatus;

  @Column({ type: 'timestamptz', nullable: true })
  confirmed_at: Date | null;

  @Column({ type: 'timestamptz', nullable: true })
  arrived_at: Date | null;

  @Column({ type: 'timestamptz', nullable: true })
  departed_at: Date | null;

  @Column({ type: 'integer', default: 0 })
  reschedule_count: number;

  @Column('uuid', { nullable: true })
  rescheduled_from_id: string | null;

  @Column({ type: 'text', default: '' })
  notes: string;

  @Column('uuid', { nullable: true })
  created_by: string | null;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}