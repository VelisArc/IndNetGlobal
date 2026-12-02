import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  Index,
  CreateDateColumn,
  UpdateDateColumn,
} from 'typeorm';

export type LeaveType = 'casual' | 'sick' | 'earned' | 'unpaid' | 'maternity';
export type LeaveStatus = 'draft' | 'submitted' | 'approved' | 'rejected' | 'cancelled';

@Entity('workforce_leave_requests')
@Index(['organizationId'])
@Index(['organizationId', 'employeeId'])
@Index(['organizationId', 'status'])
export class WorkforceLeaveRequest {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ name: 'organization_id' })
  organizationId!: string;

  @Column({ name: 'employee_id' })
  employeeId!: string;

  @Column({ type: 'varchar', name: 'leave_type', length: 20 })
  leaveType!: LeaveType;

  @Column({ name: 'start_date', type: Date })
  startDate!: string;

  @Column({ name: 'end_date', type: Date })
  endDate!: string;

  @Column({ name: 'calendar_days', type: 'decimal', precision: 6, scale: 1, default: 0 })
  calendarDays!: number;

  @Column({ name: 'chargeable_days', type: 'decimal', precision: 6, scale: 1, default: 0 })
  chargeableDays!: number;

  @Column({ name: 'excluded_days', type: 'decimal', precision: 6, scale: 1, default: 0 })
  excludedDays!: number;

  @Column({ type: 'text', nullable: true })
  reason?: string | null;

  @Column({ type: 'varchar', length: 20, default: 'draft' })
  status!: LeaveStatus;

  @Column({ name: 'approved_by', length: 100, nullable: true })
  approvedBy?: string | null;

  @Column({ name: 'approved_at', type: Date, nullable: true })
  approvedAt?: Date | null;

  @Column({ name: 'decision_notes', type: 'text', nullable: true })
  decisionNotes?: string | null;

  @CreateDateColumn({ name: 'created_at' })
  createdAt!: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt!: Date;
}
