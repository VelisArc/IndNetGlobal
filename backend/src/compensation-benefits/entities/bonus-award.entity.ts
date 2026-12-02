import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  Index,
  CreateDateColumn,
  UpdateDateColumn,
} from 'typeorm';

export type AwardStatus = 'proposed' | 'approved' | 'paid' | 'rejected';

@Entity('cb_bonus_awards')
@Index(['organizationId'])
@Index(['organizationId', 'employee_id'])
@Index(['organizationId', 'plan_id'])
@Index(['organizationId', 'status'])
export class BonusAward {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ name: 'organization_id' })
  organizationId!: string;

  @Column({ name: 'award_code', length: 40 })
  awardCode!: string;

  @Column({ name: 'employee_id', length: 100 })
  employeeId!: string;

  @Column({ name: 'employee_name', length: 200 })
  employeeName!: string;

  @Column({ name: 'plan_id' })
  planId!: string;

  @Column({ name: 'amount', type: 'decimal', precision: 15, scale: 2 })
  amount!: number;

  @Column({ name: 'currency', length: 10, default: 'INR' })
  currency!: string;

  @Column({ name: 'reason', length: 300 })
  reason!: string;

  @Column({ type: 'varchar', name: 'status', length: 30, default: 'proposed' })
  status!: AwardStatus;

  @Column({ name: 'award_date', type: Date })
  awardDate!: string;

  @Column({ name: 'paid_date', type: Date, nullable: true })
  paidDate?: string | null;

  @Column({ name: 'approved_by', length: 100, nullable: true })
  approvedBy?: string | null;

  @Column({ name: 'approved_at', nullable: true })
  approvedAt?: Date | null;

  @Column({ type: 'text', nullable: true })
  notes?: string | null;

  @CreateDateColumn({ name: 'created_at' })
  createdAt!: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt!: Date;
}
