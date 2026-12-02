import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  ManyToOne,
  JoinColumn,
  Index,
  CreateDateColumn,
  UpdateDateColumn,
} from 'typeorm';
import { Organization } from '../../iam/entities/organization.entity';
import { User } from '../../iam/entities/user.entity';

export const TimeEntryStatus = {
  OPEN: 'open',
  SUBMITTED: 'submitted',
  APPROVED: 'approved',
  REJECTED: 'rejected',
  LOCKED: 'locked',
} as const;
export type TimeEntryStatus = (typeof TimeEntryStatus)[keyof typeof TimeEntryStatus];

export const TimeEntryType = {
  REGULAR: 'regular',
  OVERTIME: 'overtime',
  PTO: 'pto',
  HOLIDAY: 'holiday',
  BREAK: 'break',
} as const;
export type TimeEntryType = (typeof TimeEntryType)[keyof typeof TimeEntryType];

@Entity('time_entries')
export class TimeEntry {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ name: 'organization_id', type: 'uuid' })
  @Index()
  organizationId!: string;

  @Column({ name: 'user_id', type: 'uuid' })
  @Index()
  userId!: string;

  @Column({ name: 'entry_date', type: Date })
  @Index()
  entryDate!: Date;

  @Column({ name: 'start_time', type: 'timestamptz' })
  startTime!: Date;

  @Column({ name: 'end_time', type: 'timestamptz', nullable: true })
  endTime?: Date;

  @Column({ name: 'break_minutes', type: 'integer', default: 0 })
  breakMinutes!: number;

  @Column({ type: 'numeric', precision: 6, scale: 2, default: 0 })
  hours!: number;

  @Column({ type: 'enum', enum: ['regular', 'overtime', 'pto', 'holiday', 'break'], default: 'regular' })
  type!: TimeEntryType;

  @Column({ type: 'enum', enum: ['open', 'submitted', 'approved', 'rejected', 'locked'], default: 'open' })
  status!: TimeEntryStatus;

  @Column({ name: 'project_code', length: 64, nullable: true })
  projectCode?: string;

  @Column({ name: 'task_code', length: 64, nullable: true })
  taskCode?: string;

  @Column({ type: 'text', nullable: true })
  description?: string;

  @Column({ name: 'is_clock_in', type: 'boolean', default: false })
  isClockIn!: boolean;

  @Column({ name: 'clock_in_location', length: 500, nullable: true })
  clockInLocation?: string;

  @Column({ name: 'clock_in_ip', length: 100, nullable: true })
  clockInIp?: string;

  @Column({ name: 'approved_by', type: 'uuid', nullable: true })
  approvedById?: string;

  @Column({ name: 'approved_at', type: 'timestamptz', nullable: true })
  approvedAt?: Date;

  @Column({ name: 'rejection_reason', type: 'text', nullable: true })
  rejectionReason?: string;

  @Column({ name: 'created_by', type: 'uuid', nullable: true })
  createdById?: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization!: Organization;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'user_id' })
  user!: User;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'approved_by' })
  approvedBy?: User;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'created_by' })
  createdBy?: User;

  @CreateDateColumn({ name: 'created_at' })
  createdAt!: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt!: Date;
}
