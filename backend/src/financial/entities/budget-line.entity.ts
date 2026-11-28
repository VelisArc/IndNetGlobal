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
import { Budget } from './budget.entity';
import { Account } from './account.entity';

@Entity('budget_lines')
@Index(['budget_id', 'account_id'])
@Index(['budget_id', 'period'])
export class BudgetLine {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'int' })
  @Index()
  period: number;

  @Column({ type: 'date' })
  period_start_date: Date;

  @Column({ type: 'date' })
  period_end_date: Date;

  @Column({ type: 'decimal', precision: 18, scale: 4, default: 0 })
  budgeted_amount: number;

  @Column({ type: 'decimal', precision: 18, scale: 4, default: 0 })
  actual_amount: number;

  @Column({ type: 'decimal', precision: 18, scale: 4, default: 0 })
  variance: number;

  @Column({ type: 'decimal', precision: 5, scale: 2, default: 0 })
  variance_percentage: number;

  @Column({ type: 'decimal', precision: 18, scale: 4, default: 0 })
  committed_amount: number;

  @Column({ type: 'decimal', precision: 18, scale: 4, default: 0 })
  available_amount: number;

  @Column({ type: 'text', nullable: true })
  notes: string;

  @Column({ type: 'jsonb', nullable: true })
  metadata: Record<string, any>;

  @Column({ type: 'uuid' })
  @Index()
  budget_id: string;

  @ManyToOne(() => Budget, (budget) => budget.lines, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'budget_id' })
  budget: Budget;

  @Column({ type: 'uuid' })
  @Index()
  account_id: string;

  @ManyToOne(() => Account, { nullable: true })
  @JoinColumn({ name: 'account_id' })
  account: Account;

  @Column({ type: 'uuid' })
  @Index()
  organization_id: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;

  // Computed properties
  get is_over_budget(): boolean {
    return this.variance > 0 && this.budgeted_amount > 0;
  }

  get is_under_budget(): boolean {
    return this.variance < 0 && this.budgeted_amount > 0;
  }

  get utilization_percentage(): number {
    if (this.budgeted_amount === 0) return 0;
    return (this.actual_amount / this.budgeted_amount) * 100;
  }
}
