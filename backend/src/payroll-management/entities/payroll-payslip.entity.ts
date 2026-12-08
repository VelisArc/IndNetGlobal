import {
  Entity, PrimaryGeneratedColumn, Column, CreateDateColumn, UpdateDateColumn,
  Index, ManyToOne, JoinColumn,
} from 'typeorm';
import { Organization } from '../../iam/entities/organization.entity';
import { PayrollRun } from './payroll-run.entity';

export enum PayslipStatus {
  DRAFT = 'draft',
  APPROVED = 'approved',
  PAID = 'paid',
  REVERSED = 'reversed',
}

@Entity('payroll_payslips')
@Index(['organizationId', 'runId'])
@Index(['organizationId', 'employeeId'])
export class PayrollPayslip {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  @Index()
  organizationId: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organizationId' })
  organization: Organization;

  @Column({ type: 'uuid' })
  @Index()
  runId: string;

  @ManyToOne(() => PayrollRun, (r) => r.payslips, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'runId' })
  run: PayrollRun;

  @Column()
  employeeId: string;

  @Column()
  employeeName: string;

  @Column({ nullable: true })
  department: string;

  @Column({ nullable: true })
  designation: string;

  @Column({ type: 'decimal', precision: 12, scale: 2, default: 0 })
  basicPay: number;

  @Column({ type: 'jsonb', nullable: true })
  allowances: Record<string, number>;

  @Column({ type: 'decimal', precision: 12, scale: 2, default: 0 })
  grossPay: number;

  @Column({ type: 'decimal', precision: 12, scale: 2, default: 0 })
  pfEmployee: number;

  @Column({ type: 'decimal', precision: 12, scale: 2, default: 0 })
  pfEmployer: number;

  @Column({ type: 'decimal', precision: 12, scale: 2, default: 0 })
  professionalTax: number;

  @Column({ type: 'decimal', precision: 12, scale: 2, default: 0 })
  incomeTax: number;

  @Column({ type: 'jsonb', nullable: true })
  otherDeductions: Record<string, number>;

  @Column({ type: 'decimal', precision: 12, scale: 2, default: 0 })
  totalDeductions: number;

  @Column({ type: 'decimal', precision: 12, scale: 2, default: 0 })
  netPay: number;

  @Column({ type: 'enum', enum: PayslipStatus, default: PayslipStatus.DRAFT })
  status: PayslipStatus;

  @Column({ nullable: true })
  paymentReference: string;

  @Column({ nullable: true })
  paymentDate: Date;

  @Column({ nullable: true })
  remarks: string;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}
