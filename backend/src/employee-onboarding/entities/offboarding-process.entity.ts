import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  Index,
  CreateDateColumn,
  UpdateDateColumn,
} from 'typeorm';

export type OffboardingStatus = 'initiated' | 'in_progress' | 'cleared' | 'completed' | 'cancelled';
export type OffboardingReason = 'resignation' | 'termination' | 'retirement' | 'layoff' | 'end_of_contract';

@Entity('offb_processes')
@Index(['organizationId'])
@Index(['organizationId', 'employee_id'])
@Index(['organizationId', 'status'])
export class OffboardingProcess {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ name: 'organization_id' })
  organizationId!: string;

  @Column({ name: 'process_code', length: 40 })
  processCode!: string;

  @Column({ name: 'employee_id', length: 100 })
  employeeId!: string;

  @Column({ name: 'employee_name', length: 200 })
  employeeName!: string;

  @Column({ type: 'varchar', name: 'reason', length: 40 })
  reason!: OffboardingReason;

  @Column({ type: 'varchar', name: 'status', length: 30, default: 'initiated' })
  status!: OffboardingStatus;

  @Column({ name: 'last_working_date', type: Date })
  lastWorkingDate!: string;

  @Column({ name: 'notice_period_days', default: 0 })
  noticePeriodDays!: number;

  @Column({ name: 'relieving_date', type: Date, nullable: true })
  relievingDate?: string | null;

  @Column({ name: 'exit_interview_done', default: false })
  exitInterviewDone!: boolean;

  @Column({ name: 'exit_interview_date', type: Date, nullable: true })
  exitInterviewDate?: string | null;

  @Column({ name: 'exit_interviewer_id', length: 100, nullable: true })
  exitInterviewerId?: string | null;

  @Column({ name: 'assets_returned', default: false })
  assetsReturned!: boolean;

  @Column({ name: 'clearance_certificate', default: false })
  clearanceCertificate!: boolean;

  @Column({ type: 'text', nullable: true })
  feedback_summary?: string | null;

  @Column({ type: 'text', nullable: true })
  notes?: string | null;

  @CreateDateColumn({ name: 'created_at' })
  createdAt!: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt!: Date;
}
