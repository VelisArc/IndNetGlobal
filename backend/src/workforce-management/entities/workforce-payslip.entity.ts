import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  Index,
  CreateDateColumn,
  UpdateDateColumn,
} from 'typeorm';

export type PayslipStatus = 'draft' | 'approved' | 'paid';

@Entity('workforce_payslips')
@Index(['organizationId'])
@Index(['organizationId', 'periodId'])
@Index(['organizationId', 'employeeId'])
@Index(['organizationId', 'payslipNumber'], { unique: true })
export class WorkforcePayslip {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ name: 'organization_id' })
  organizationId!: string;

  @Column({ name: 'period_id' })
  periodId!: string;

  @Column({ name: 'employee_id' })
  employeeId!: string;

  @Column({ name: 'payslip_number', length: 60 })
  payslipNumber!: string;

  @Column({ name: 'employee_name', length: 200 })
  employeeName!: string;

  @Column({ name: 'working_days', default: 0 })
  workingDays!: number;

  @Column({ name: 'present_days', type: 'decimal', precision: 6, scale: 1, default: 0 })
  presentDays!: number;

  @Column({ name: 'paid_leave_days', type: 'decimal', precision: 6, scale: 1, default: 0 })
  paidLeaveDays!: number;

  @Column({ name: 'unpaid_days', type: 'decimal', precision: 6, scale: 1, default: 0 })
  unpaidDays!: number;

  @Column({ name: 'overtime_minutes', default: 0 })
  overtimeMinutes!: number;

  @Column('decimal', { name: 'gross_salary', precision: 15, scale: 2, default: 0 })
  grossSalary!: number;

  @Column({ name: 'components', type: 'simple-json', nullable: true })
  components?: Array<{ code: string; label: string; kind: string; amount: number }> | null;

  @Column('decimal', { name: 'total_deductions', precision: 15, scale: 2, default: 0 })
  totalDeductions!: number;

  @Column('decimal', { name: 'net_salary', precision: 15, scale: 2, default: 0 })
  netSalary!: number;

  @Column({ name: 'attendance_score', type: 'decimal', precision: 5, scale: 2, default: 0 })
  attendanceScore!: number;

  @Column({ type: 'varchar', length: 20, default: 'draft' })
  status!: PayslipStatus;

  @CreateDateColumn({ name: 'created_at' })
  createdAt!: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt!: Date;
}
