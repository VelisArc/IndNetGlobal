import {
  Entity, PrimaryGeneratedColumn, Column, CreateDateColumn, UpdateDateColumn,
  Index, ManyToOne, JoinColumn,
} from 'typeorm';
import { Organization } from '../../iam/entities/organization.entity';
import { PayrollRun } from './payroll-run.entity';

export enum AdjustmentType {
  EARNING = 'earning',
  DEDUCTION = 'deduction',
}

export enum AdjustmentStatus {
  PENDING = 'pending',
  APPROVED = 'approved',
  REJECTED = 'rejected',
  APPLIED = 'applied',
}

@Entity('payroll_adjustments')
@Index(['organizationId', 'runId'])
@Index(['organizationId', 'status'])
export class PayrollAdjustment {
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

  @ManyToOne(() => PayrollRun, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'runId' })
  run: PayrollRun;

  @Column()
  employeeId: string;

  @Column({ nullable: true })
  employeeName: string;

  @Column({ type: 'enum', enum: AdjustmentType, default: AdjustmentType.EARNING })
  type: AdjustmentType;

  @Column()
  category: string;

  @Column({ type: 'decimal', precision: 12, scale: 2, default: 0 })
  amount: number;

  @Column({ type: 'text', nullable: true })
  reason: string;

  @Column({ type: 'enum', enum: AdjustmentStatus, default: AdjustmentStatus.PENDING })
  status: AdjustmentStatus;

  @Column({ type: 'uuid', nullable: true })
  appliedBy: string;

  @Column({ nullable: true })
  appliedAt: Date;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}
