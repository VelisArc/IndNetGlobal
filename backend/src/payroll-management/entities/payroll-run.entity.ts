import {
  Entity, PrimaryGeneratedColumn, Column, CreateDateColumn, UpdateDateColumn,
  Index, ManyToOne, JoinColumn, OneToMany,
} from 'typeorm';
import { Organization } from '../../iam/entities/organization.entity';
import { User } from '../../iam/entities/user.entity';
import { PayrollPayslip } from './payroll-payslip.entity';

export enum PayFrequency {
  WEEKLY = 'weekly',
  BIWEEKLY = 'biweekly',
  SEMI_MONTHLY = 'semi_monthly',
  MONTHLY = 'monthly',
}

export enum PayrollRunStatus {
  DRAFT = 'draft',
  CALCULATING = 'calculating',
  REVIEW = 'review',
  APPROVED = 'approved',
  PROCESSED = 'processed',
  PAID = 'paid',
  CANCELLED = 'cancelled',
}

export const PAY_PERIODS_PER_YEAR: Record<PayFrequency, number> = {
  [PayFrequency.WEEKLY]: 52,
  [PayFrequency.BIWEEKLY]: 26,
  [PayFrequency.SEMI_MONTHLY]: 24,
  [PayFrequency.MONTHLY]: 12,
};

@Entity('payroll_runs')
@Index(['organizationId', 'status'])
export class PayrollRun {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  @Index()
  organizationId: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organizationId' })
  organization: Organization;

  @Column({ type: 'uuid', nullable: true })
  createdById: string;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'createdById' })
  createdBy: User;

  @Column()
  runCode: string;

  @Column()
  name: string;

  @Column({ nullable: true })
  periodStart: Date;

  @Column({ nullable: true })
  periodEnd: Date;

  @Column({ type: 'enum', enum: PayFrequency, default: PayFrequency.MONTHLY })
  payFrequency: PayFrequency;

  @Column({ type: 'enum', enum: PayrollRunStatus, default: PayrollRunStatus.DRAFT })
  @Index()
  status: PayrollRunStatus;

  @Column({ type: 'int', default: 0 })
  employeeCount: number;

  @Column({ type: 'decimal', precision: 14, scale: 2, default: 0 })
  grossTotal: number;

  @Column({ type: 'decimal', precision: 14, scale: 2, default: 0 })
  deductionTotal: number;

  @Column({ type: 'decimal', precision: 14, scale: 2, default: 0 })
  netTotal: number;

  @Column({ type: 'decimal', precision: 14, scale: 2, default: 0 })
  employerContributionTotal: number;

  @Column({ default: 'INR' })
  currency: string;

  @Column({ type: 'uuid', nullable: true })
  approvedBy: string;

  @Column({ nullable: true })
  approvedAt: Date;

  @Column({ nullable: true })
  processedAt: Date;

  @Column({ nullable: true })
  paidAt: Date;

  @Column({ default: false })
  archived: boolean;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;

  @OneToMany(() => PayrollPayslip, (p) => p.run)
  payslips: PayrollPayslip[];
}
