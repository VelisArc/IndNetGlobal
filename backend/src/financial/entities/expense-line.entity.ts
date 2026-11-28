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
import { Expense } from './expense.entity';
import { Account } from './account.entity';
import { TaxRate } from './tax-rate.entity';

@Entity('expense_lines')
@Index(['expense_id', 'line_number'])
export class ExpenseLine {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'int' })
  line_number: number;

  @Column({ type: 'varchar', length: 255 })
  description: string;

  @Column({ type: 'date' })
  expense_date: Date;

  @Column({ type: 'decimal', precision: 18, scale: 4, default: 1 })
  quantity: number;

  @Column({ type: 'varchar', length: 50, nullable: true })
  unit_of_measure: string;

  @Column({ type: 'decimal', precision: 18, scale: 4, default: 0 })
  unit_price: number;

  @Column({ type: 'decimal', precision: 18, scale: 4, default: 0 })
  base_unit_price: number;

  @Column({ type: 'decimal', precision: 18, scale: 4, default: 0 })
  discount_percent: number;

  @Column({ type: 'decimal', precision: 18, scale: 4, default: 0 })
  discount_amount: number;

  @Column({ type: 'decimal', precision: 18, scale: 4, default: 0 })
  base_discount_amount: number;

  @Column({ type: 'decimal', precision: 18, scale: 4, default: 0 })
  tax_percent: number;

  @Column({ type: 'decimal', precision: 18, scale: 4, default: 0 })
  tax_amount: number;

  @Column({ type: 'decimal', precision: 18, scale: 4, default: 0 })
  base_tax_amount: number;

  @Column({ type: 'decimal', precision: 18, scale: 4, default: 0 })
  line_total: number;

  @Column({ type: 'decimal', precision: 18, scale: 4, default: 0 })
  base_line_total: number;

  @Column({ type: 'uuid', nullable: true })
  @Index()
  account_id: string;

  @ManyToOne(() => Account, { nullable: true })
  @JoinColumn({ name: 'account_id' })
  account: Account;

  @Column({ type: 'uuid', nullable: true })
  @Index()
  tax_rate_id: string;

  @ManyToOne(() => TaxRate, { nullable: true })
  @JoinColumn({ name: 'tax_rate_id' })
  tax_rate: TaxRate;

  @Column({ type: 'uuid', nullable: true })
  @Index()
  project_id: string;

  @Column({ type: 'uuid', nullable: true })
  @Index()
  cost_center_id: string;

  @Column({ type: 'jsonb', nullable: true })
  dimensions: Record<string, string>;

  @Column({ type: 'jsonb', nullable: true })
  metadata: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  receipt: {
    url: string;
    filename: string;
    size: number;
    mime_type: string;
  };

  @Column({ type: 'uuid' })
  @Index()
  expense_id: string;

  @ManyToOne(() => Expense, (expense) => expense.lines, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'expense_id' })
  expense: Expense;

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
  get net_amount(): number {
    return this.line_total - this.discount_amount;
  }

  get base_net_amount(): number {
    return this.base_line_total - this.base_discount_amount;
  }
}
