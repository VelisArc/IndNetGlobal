import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  ManyToOne,
  JoinColumn,
  Index,
} from 'typeorm';
import { Organization } from '../../iam/entities/organization.entity';
import { User } from '../../iam/entities/user.entity';

export enum FinancialPlanType {
  ANNUAL_BUDGET = 'annual_budget',
  QUARTERLY_FORECAST = 'quarterly_forecast',
  CAPEX_PLAN = 'capex_plan',
  OPEX_PLAN = 'opex_plan',
  CASH_FLOW_PLAN = 'cash_flow_plan',
  SCENARIO_PLAN = 'scenario_plan',
}

export enum FinancialPlanStatus {
  DRAFT = 'draft',
  SUBMITTED = 'submitted',
  IN_REVIEW = 'in_review',
  APPROVED = 'approved',
  REJECTED = 'rejected',
  ARCHIVED = 'archived',
}

export enum FinancialPlanFrequency {
  MONTHLY = 'monthly',
  QUARTERLY = 'quarterly',
  ANNUALLY = 'annually',
}

@Entity('financial_plans')
@Index(['organization_id', 'status'])
@Index(['plan_type'])
@Index(['period_start', 'period_end'])
export class FinancialPlan {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organization_id: string;

  @Column({ type: 'uuid', nullable: true })
  created_by_id: string;

  @Column({ type: 'varchar' })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ type: 'enum', enum: FinancialPlanType })
  plan_type: FinancialPlanType;

  @Column({ type: 'enum', enum: FinancialPlanStatus, default: FinancialPlanStatus.DRAFT })
  status: FinancialPlanStatus;

  @Column({ type: 'enum', enum: FinancialPlanFrequency })
  frequency: FinancialPlanFrequency;

  @Column({ type: 'date' })
  period_start: Date;

  @Column({ type: 'date' })
  period_end: Date;

  @Column({ type: 'decimal', precision: 18, scale: 2, default: 0 })
  total_budget: number;

  @Column({ type: 'decimal', precision: 18, scale: 2, default: 0 })
  total_actual: number;

  @Column({ type: 'decimal', precision: 18, scale: 2, default: 0 })
  total_variance: number;

  @Column({ type: 'jsonb', default: [] })
  line_items: any[];

  @Column({ type: 'jsonb', default: {} })
  assumptions: any;

  @Column({ type: 'jsonb', nullable: true })
  approvals: any;

  @Column({ type: 'text', nullable: true })
  approved_by_id: string;

  @Column({ type: 'timestamp with time zone', nullable: true })
  approved_at: Date;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'created_by_id' })
  created_by: User;
}

@Entity('financial_plan_variances')
@Index(['organization_id', 'plan_id'])
@Index(['category'])
export class FinancialPlanVariance {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organization_id: string;

  @Column({ type: 'uuid' })
  plan_id: string;

  @Column({ type: 'varchar' })
  category: string;

  @Column({ type: 'decimal', precision: 18, scale: 2 })
  budgeted_amount: number;

  @Column({ type: 'decimal', precision: 18, scale: 2 })
  actual_amount: number;

  @Column({ type: 'decimal', precision: 18, scale: 2 })
  variance_amount: number;

  @Column({ type: 'decimal', precision: 5, scale: 2 })
  variance_percent: number;

  @Column({ type: 'varchar' })
  variance_direction: string;

  @Column({ type: 'text', nullable: true })
  explanation: string;

  @Column({ type: 'timestamp with time zone', nullable: true })
  reviewed_at: Date;

  @Column({ type: 'uuid', nullable: true })
  reviewed_by_id: string;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}
