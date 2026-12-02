import {
  Check,
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

export const APPOINTMENT_STATUSES = [
  'requested',
  'confirmed',
  'checked_in',
  'completed',
  'missed',
  'cancelled',
] as const;
export type AppointmentStatus = (typeof APPOINTMENT_STATUSES)[number];

export const APPOINTMENT_TRANSITIONS: Record<AppointmentStatus, AppointmentStatus[]> = {
  requested: ['confirmed', 'cancelled'],
  confirmed: ['checked_in', 'missed', 'cancelled'],
  checked_in: ['completed', 'missed'],
  completed: [],
  missed: [],
  cancelled: [],
};

@Entity('delivery_appointments')
@Check(
  'CHK_appointment_status',
  "status IN ('requested','confirmed','checked_in','completed','missed','cancelled')",
)
@Index('IDX_appointment_site_dock', ['organization_id', 'site_code', 'dock_code', 'slot_start'])
export class DeliveryAppointment {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @Column('uuid')
  asn_id: string;

  @Column({ length: 120 })
  site_code: string;

  @Column({ length: 80 })
  dock_code: string;

  @Column({ type: Date })
  slot_start: Date;

  @Column({ type: Date })
  slot_end: Date;

  @Column({ type: 'varchar', length: 16, default: 'requested' })
  status: AppointmentStatus;

  @Column({ type: 'decimal', precision: 5, scale: 2, default: 0 })
  punctuality_score: number;

  @Column({ nullable: true })
  checked_in_at: Date | null;

  @Column({ type: 'text', default: '' })
  notes: string;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}
