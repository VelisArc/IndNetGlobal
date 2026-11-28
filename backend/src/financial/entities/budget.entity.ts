import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  ManyToOne,
  JoinColumn,
  OneToMany,
  Index,
  Unique,
} from 'typeorm';
import { Organization } from '../../iam/entities/organization.entity';
import { User } from '../../iam/entities/user.entity';
import { Account } from './account.entity';
import { BudgetLine } from './budget-line.entity';

export enum BudgetType {
  OPERATING = 'operating',
  CAPITAL = 'capital',
  CASH_FLOW = 'cash_flow',
  PROJECT = 'project',
  DEPARTMENT = 'department',
  CONSOLIDATED = 'consolidated',
}

export enum BudgetStatus {
  DRAFT = 'draft',
  SUBMITTED = 'submitted',
  UNDER_REVIEW = 'under_review',
  APPROVED = 'approved',
  ACTIVE = 'active',
  CLOSED = 'closed',
  ARCHIVED = 'archived',
}

export enum BudgetPeriodType {
  MONTHLY = 'monthly',
  QUARTERLY = 'quarterly',
  SEMI_ANNUAL = 'semi_annual',
  ANNUAL = 'annual',
  CUSTOM = 'custom',
}

@Entity('budgets')
@Index(['organization_id', 'code'], { unique: true })
@Index(['organization_id', 'status'])
@Index(['organization_id', 'type'])
@Index(['organization_id', 'fiscal_year'])
@Index(['organization_id', 'period_type'])
export class Budget {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', length: 50 })
  @Index()
  code: string;

  @Column({ type: 'varchar', length: 255 })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({
    type: 'enum',
    enum: BudgetType,
    default: BudgetType.OPERATING,
  })
  type: BudgetType;

  @Column({
    type: 'enum',
    enum: BudgetStatus,
    default: BudgetStatus.DRAFT,
  })
  status: BudgetStatus;

  @Column({
    type: 'enum',
    enum: BudgetPeriodType,
    default: BudgetPeriodType.ANNUAL,
  })
  period_type: BudgetPeriodType;

  @Column({ type: 'int' })
  @Index()
  fiscal_year: number;

  @Column({ type: 'date' })
  start_date: Date;

  @Column({ type: 'date' })
  end_date: Date;

  @Column({ type: 'varchar', length: 3, default: 'USD' })
  currency: string;

  @Column({ type: 'decimal', precision: 18, scale: 4, default: 0 })
  total_budgeted_amount: number;

  @Column({ type: 'decimal', precision: 18, scale: 4, default: 0 })
  total_actual_amount: number;

  @Column({ type: 'decimal', precision: 18, scale: 4, default: 0 })
  total_variance: number;

  @Column({ type: 'decimal', precision: 5, scale: 2, default: 0 })
  variance_percentage: number;

  @Column({ type: 'uuid', nullable: true })
  @Index()
  parent_budget_id: string;

  @ManyToOne(() => Budget, (b) => b.children, { nullable: true })
  @JoinColumn({ name: 'parent_budget_id' })
  parent_budget: Budget;

  @OneToMany(() => Budget, (b) => b.parent_budget)
  children: Budget[];

  @Column({ type: 'uuid', nullable: true })
  @Index()
  department_id: string;

  @Column({ type: 'uuid', nullable: true })
  @Index()
  project_id: string;

  @Column({ type: 'uuid', nullable: true })
  approved_by_id: string;

  @ManyToOne(() => User, { nullable: true })
  @JoinColumn({ name: 'approved_by_id' })
  approved_by: User;

  @Column({ type: 'timestamp', nullable: true })
  approved_at: Date;

  @Column({ type: 'uuid', nullable: true })
  submitted_by_id: string;

  @ManyToOne(() => User, { nullable: true })
  @JoinColumn({ name: 'submitted_by_id' })
  submitted_by: User;

  @Column({ type: 'timestamp', nullable: true })
  submitted_at: Date;

  @Column({ type: 'text', nullable: true })
  approval_notes: string;

  @Column({ type: 'jsonb', nullable: true })
  metadata: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  assumptions: Record<string, any>;

  @Column({ type: 'uuid' })
  @Index()
  organization_id: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ type: 'uuid', nullable: true })
  created_by_id: string;

  @ManyToOne(() => User, { nullable: true })
  @JoinColumn({ name: 'created_by_id' })
  created_by: User;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;

  @OneToMany(() => BudgetLine, (line) => line.budget)
  lines: BudgetLine[];

  // Computed properties
  get is_active(): boolean {
    return this.status === BudgetStatus.ACTIVE;
  }

  get is_approved(): boolean {
    return this.status === BudgetStatus.APPROVED || this.status === BudgetStatus.ACTIVE;
  }

  get period_count(): number {
    switch (this.period_type) {
      case BudgetPeriodType.MONTHLY:
        return 12;
      case BudgetPeriodType.QUARTERLY:
        return 4;
      case BudgetPeriodType.SEMI_ANNUAL:
        return 2;
      case BudgetPeriodType.ANNUAL:
        return 1;
      default:
        return 1;
    }
  }
}
