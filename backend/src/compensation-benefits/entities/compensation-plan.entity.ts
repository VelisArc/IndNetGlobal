import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  Index,
  CreateDateColumn,
  UpdateDateColumn,
} from 'typeorm';

export type PlanStatus = 'draft' | 'active' | 'closed' | 'archived';
export type PlanType = 'performance_bonus' | 'signing_bonus' | 'retention_bonus' | 'referral_bonus' | 'profit_sharing';

@Entity('cb_compensation_plans')
@Index(['organizationId'])
@Index(['organizationId', 'plan_code'], { unique: true })
@Index(['organizationId', 'status'])
export class CompensationPlan {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ name: 'organization_id' })
  organizationId!: string;

  @Column({ name: 'plan_code', length: 40 })
  planCode!: string;

  @Column({ name: 'name', length: 200 })
  name!: string;

  @Column({ type: 'varchar', name: 'plan_type', length: 40 })
  planType!: PlanType;

  @Column({ type: 'varchar', name: 'status', length: 30, default: 'draft' })
  status!: PlanStatus;

  @Column({ name: 'applies_to', length: 100, nullable: true })
  appliesTo?: string | null;

  @Column({ name: 'start_date', type: Date })
  startDate!: string;

  @Column({ name: 'end_date', type: Date, nullable: true })
  endDate?: string | null;

  @Column({ name: 'pool_amount', type: 'decimal', precision: 15, scale: 2, default: 0 })
  poolAmount!: number;

  @Column({ name: 'pool_currency', length: 10, default: 'INR' })
  poolCurrency!: string;

  @Column({ name: 'distribution_rule', type: 'text', nullable: true })
  distributionRule?: string | null;

  @Column({ type: 'text', nullable: true })
  notes?: string | null;

  @CreateDateColumn({ name: 'created_at' })
  createdAt!: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt!: Date;
}
