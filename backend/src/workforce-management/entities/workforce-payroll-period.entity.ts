import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  Index,
  CreateDateColumn,
  UpdateDateColumn,
} from 'typeorm';

export type PayrollPeriodStatus = 'draft' | 'calculated' | 'approved' | 'paid' | 'locked';

@Entity('workforce_payroll_periods')
@Index(['organizationId'])
@Index(['organizationId', 'periodCode'], { unique: true })
export class WorkforcePayrollPeriod {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ name: 'organization_id' })
  organizationId!: string;

  @Column({ name: 'period_code', length: 60 })
  periodCode!: string;

  @Column({ name: 'period_start', type: Date })
  periodStart!: string;

  @Column({ name: 'period_end', type: Date })
  periodEnd!: string;

  @Column({ length: 10, default: 'INR' })
  currency!: string;

  @Column({ name: 'working_days', default: 0 })
  workingDays!: number;

  @Column({ type: 'varchar', length: 20, default: 'draft' })
  status!: PayrollPeriodStatus;

  @Column({ name: 'employee_count', default: 0 })
  employeeCount!: number;

  @Column('decimal', { name: 'gross_total', precision: 16, scale: 2, default: 0 })
  grossTotal!: number;

  @Column('decimal', { name: 'deduction_total', precision: 16, scale: 2, default: 0 })
  deductionTotal!: number;

  @Column('decimal', { name: 'net_total', precision: 16, scale: 2, default: 0 })
  netTotal!: number;

  @Column({ name: 'calculated_at', type: Date, nullable: true })
  calculatedAt?: Date | null;

  @Column({ name: 'approved_by', length: 100, nullable: true })
  approvedBy?: string | null;

  @Column({ name: 'approved_at', type: Date, nullable: true })
  approvedAt?: Date | null;

  @Column({ name: 'paid_at', type: Date, nullable: true })
  paidAt?: Date | null;

  @Column({ type: 'text', nullable: true })
  notes?: string | null;

  @CreateDateColumn({ name: 'created_at' })
  createdAt!: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt!: Date;
}
