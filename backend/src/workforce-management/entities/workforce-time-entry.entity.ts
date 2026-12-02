import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  Index,
  CreateDateColumn,
  UpdateDateColumn,
} from 'typeorm';

export type TimeEntryStatus = 'draft' | 'approved' | 'rejected';
export type TimeEntryType = 'automatic' | 'manual' | 'correction';

@Entity('workforce_time_entries')
@Index(['organizationId'])
@Index(['organizationId', 'employeeId'])
@Index(['organizationId', 'shiftId'])
@Index(['organizationId', 'status'])
export class WorkforceTimeEntry {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ name: 'organization_id' })
  organizationId!: string;

  @Column({ name: 'employee_id' })
  employeeId!: string;

  @Column({ name: 'shift_id', nullable: true })
  shiftId?: string | null;

  @Column({ name: 'clock_in', type: Date })
  clockIn!: Date;

  @Column({ name: 'clock_out', type: Date, nullable: true })
  clockOut?: Date | null;

  @Column({ name: 'break_minutes', default: 0 })
  breakMinutes!: number;

  @Column({ name: 'work_minutes', default: 0 })
  workMinutes!: number;

  @Column({ name: 'overtime_minutes', default: 0 })
  overtimeMinutes!: number;

  @Column({ type: 'varchar', name: 'entry_type', length: 20, default: 'manual' })
  entryType!: TimeEntryType;

  @Column({ type: 'varchar', length: 20, default: 'draft' })
  status!: TimeEntryStatus;

  @Column({ name: 'approved_by', length: 100, nullable: true })
  approvedBy?: string | null;

  @Column({ name: 'approved_at', type: Date, nullable: true })
  approvedAt?: Date | null;

  @Column({ type: 'text', nullable: true })
  notes?: string | null;

  @CreateDateColumn({ name: 'created_at' })
  createdAt!: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt!: Date;
}
