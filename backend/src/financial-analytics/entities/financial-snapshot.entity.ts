import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  ManyToOne,
  JoinColumn,
  Index,
  Unique,
} from 'typeorm';
import { Organization } from '../../iam/entities/organization.entity';

@Entity('financial_snapshots')
@Unique(['organization_id', 'period_type', 'period_start'])
@Index(['organization_id', 'period_start'])
export class FinancialSnapshot {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organization_id: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ length: 20 })
  period_type: string; // 'daily', 'weekly', 'monthly', 'quarterly', 'yearly'

  @Column({ type: Date })
  period_start: Date;

  @Column({ type: Date })
  period_end: Date;

  // Revenue
  @Column({ type: 'decimal', precision: 18, scale: 2, default: 0 })
  total_revenue: number;

  @Column({ type: 'decimal', precision: 18, scale: 2, default: 0 })
  gross_revenue: number;

  @Column({ type: 'decimal', precision: 18, scale: 2, default: 0 })
  net_revenue: number;

  // Expenses
  @Column({ type: 'decimal', precision: 18, scale: 2, default: 0 })
  total_expenses: number;

  @Column({ type: 'decimal', precision: 18, scale: 2, default: 0 })
  cogs: number;

  @Column({ type: 'decimal', precision: 18, scale: 2, default: 0 })
  operating_expenses: number;

  @Column({ type: 'decimal', precision: 18, scale: 2, default: 0 })
  tax_expense: number;

  // Profit
  @Column({ type: 'decimal', precision: 18, scale: 2, default: 0 })
  gross_profit: number;

  @Column({ type: 'decimal', precision: 18, scale: 2, default: 0 })
  operating_profit: number;

  @Column({ type: 'decimal', precision: 18, scale: 2, default: 0 })
  net_profit: number;

  // Margins
  @Column({ type: 'decimal', precision: 5, scale: 2, default: 0 })
  gross_margin_percent: number;

  @Column({ type: 'decimal', precision: 5, scale: 2, default: 0 })
  net_margin_percent: number;

  // Cash flow
  @Column({ type: 'decimal', precision: 18, scale: 2, default: 0 })
  operating_cash_flow: number;

  @Column({ type: 'decimal', precision: 18, scale: 2, default: 0 })
  free_cash_flow: number;

  @Column({ type: 'decimal', precision: 18, scale: 2, default: 0 })
  cash_balance: number;

  // Receivables/Payables
  @Column({ type: 'decimal', precision: 18, scale: 2, default: 0 })
  accounts_receivable: number;

  @Column({ type: 'decimal', precision: 18, scale: 2, default: 0 })
  accounts_payable: number;

  @Column({ type: 'decimal', precision: 18, scale: 2, default: 0 })
  overdue_receivables: number;

  @Column({ type: 'decimal', precision: 18, scale: 2, default: 0 })
  overdue_payables: number;

  @Column({ type: 'simple-json', default: '{}' })
  breakdown: Record<string, any>; // by department, category, supplier, etc;

  @Column({ type: 'simple-json', default: '{}' })
  metadata: Record<string, any>;

  @CreateDateColumn({ type: Date })
  created_at: Date;

  @UpdateDateColumn({ type: Date })
  updated_at: Date;
}
