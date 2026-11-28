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
} from 'typeorm';
import { Organization } from '../../iam/entities/organization.entity';
import { User } from '../../iam/entities/user.entity';
import { Account } from './account.entity';
import { ExpenseLine } from './expense-line.entity';
import { FinancialTransaction } from './financial-transaction.entity';

export enum ExpenseStatus {
  DRAFT = 'draft',
  SUBMITTED = 'submitted',
  UNDER_REVIEW = 'under_review',
  APPROVED = 'approved',
  REJECTED = 'rejected',
  PAID = 'paid',
  REIMBURSED = 'reimbursed',
  CANCELLED = 'cancelled',
}

export enum ExpenseCategory {
  TRAVEL = 'travel',
  MEALS = 'meals',
  ACCOMMODATION = 'accommodation',
  TRANSPORTATION = 'transportation',
  OFFICE_SUPPLIES = 'office_supplies',
  SOFTWARE = 'software',
  HARDWARE = 'hardware',
  MARKETING = 'marketing',
  TRAINING = 'training',
  CONFERENCE = 'conference',
  ENTERTAINMENT = 'entertainment',
  UTILITIES = 'utilities',
  RENT = 'rent',
  INSURANCE = 'insurance',
  LEGAL = 'legal',
  PROFESSIONAL_SERVICES = 'professional_services',
  OTHER = 'other',
}

@Entity('expenses')
@Index(['organization_id', 'expense_number'], { unique: true })
@Index(['organization_id', 'status'])
@Index(['organization_id', 'employee_id'])
@Index(['organization_id', 'expense_date'])
@Index(['organization_id', 'category'])
export class Expense {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', length: 50 })
  @Index()
  expense_number: string;

  @Column({ type: 'varchar', length: 100, nullable: true })
  @Index()
  reference_number: string;

  @Column({
    type: 'enum',
    enum: ExpenseStatus,
    default: ExpenseStatus.DRAFT,
  })
  status: ExpenseStatus;

  @Column({
    type: 'enum',
    enum: ExpenseCategory,
  })
  category: ExpenseCategory;

  @Column({ type: 'date' })
  @Index()
  expense_date: Date;

  @Column({ type: 'varchar', length: 3, default: 'USD' })
  currency: string;

  @Column({ type: 'decimal', precision: 10, scale: 6, default: 1 })
  exchange_rate: number;

  @Column({ type: 'decimal', precision: 18, scale: 4, default: 0 })
  total_amount: number;

  @Column({ type: 'decimal', precision: 18, scale: 4, default: 0 })
  base_total_amount: number;

  @Column({ type: 'decimal', precision: 18, scale: 4, default: 0 })
  tax_amount: number;

  @Column({ type: 'decimal', precision: 18, scale: 4, default: 0 })
  base_tax_amount: number;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ type: 'text', nullable: true })
  business_purpose: string;

  @Column({ type: 'uuid', nullable: true })
  @Index()
  employee_id: string;

  @Column({ type: 'varchar', length: 255, nullable: true })
  employee_name: string;

  @Column({ type: 'uuid', nullable: true })
  @Index()
  department_id: string;

  @Column({ type: 'uuid', nullable: true })
  @Index()
  project_id: string;

  @Column({ type: 'uuid', nullable: true })
  @Index()
  cost_center_id: string;

  @Column({ type: 'uuid', nullable: true })
  approved_by_id: string;

  @ManyToOne(() => User, { nullable: true })
  @JoinColumn({ name: 'approved_by_id' })
  approved_by: User;

  @Column({ type: 'timestamp', nullable: true })
  approved_at: Date;

  @Column({ type: 'uuid', nullable: true })
  rejected_by_id: string;

  @ManyToOne(() => User, { nullable: true })
  @JoinColumn({ name: 'rejected_by_id' })
  rejected_by: User;

  @Column({ type: 'timestamp', nullable: true })
  rejected_at: Date;

  @Column({ type: 'text', nullable: true })
  rejection_reason: string;

  @Column({ type: 'uuid', nullable: true })
  paid_by_id: string;

  @ManyToOne(() => User, { nullable: true })
  @JoinColumn({ name: 'paid_by_id' })
  paid_by: User;

  @Column({ type: 'timestamp', nullable: true })
  paid_at: Date;

  @Column({ type: 'uuid', nullable: true })
  @Index()
  payment_id: string;

  @Column({ type: 'boolean', default: false })
  is_reimbursable: boolean;

  @Column({ type: 'boolean', default: false })
  is_billable: boolean;

  @Column({ type: 'uuid', nullable: true })
  @Index()
  customer_id: string;

  @Column({ type: 'jsonb', nullable: true })
  metadata: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  receipts: Array<{
    url: string;
    filename: string;
    size: number;
    mime_type: string;
  }>;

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

  @OneToMany(() => ExpenseLine, (line) => line.expense)
  lines: ExpenseLine[];

  @OneToMany(() => FinancialTransaction, (txn) => txn.expense)
  transactions: FinancialTransaction[];

  // Computed properties
  get is_submitted(): boolean {
    return this.status !== ExpenseStatus.DRAFT;
  }

  get is_approved(): boolean {
    return [ExpenseStatus.APPROVED, ExpenseStatus.PAID, ExpenseStatus.REIMBURSED].includes(this.status);
  }

  get is_paid(): boolean {
    return [ExpenseStatus.PAID, ExpenseStatus.REIMBURSED].includes(this.status);
  }
}
