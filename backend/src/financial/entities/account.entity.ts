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
import { FinancialTransaction } from './financial-transaction.entity';

export enum AccountType {
  ASSET = 'asset',
  LIABILITY = 'liability',
  EQUITY = 'equity',
  REVENUE = 'revenue',
  EXPENSE = 'expense',
}

export enum AccountSubType {
  // Asset subtypes
  CURRENT_ASSET = 'current_asset',
  FIXED_ASSET = 'fixed_asset',
  INTANGIBLE_ASSET = 'intangible_asset',
  ACCOUNTS_RECEIVABLE = 'accounts_receivable',
  INVENTORY = 'inventory',
  CASH = 'cash',
  BANK = 'bank',
  PREPAID_EXPENSE = 'prepaid_expense',

  // Liability subtypes
  CURRENT_LIABILITY = 'current_liability',
  LONG_TERM_LIABILITY = 'long_term_liability',
  ACCOUNTS_PAYABLE = 'accounts_payable',
  ACCRUED_EXPENSE = 'accrued_expense',
  TAX_PAYABLE = 'tax_payable',
  LOAN_PAYABLE = 'loan_payable',

  // Equity subtypes
  OWNERS_EQUITY = 'owners_equity',
  RETAINED_EARNINGS = 'retained_earnings',
  COMMON_STOCK = 'common_stock',
  PREFERRED_STOCK = 'preferred_stock',

  // Revenue subtypes
  PRODUCT_REVENUE = 'product_revenue',
  SERVICE_REVENUE = 'service_revenue',
  SUBSCRIPTION_REVENUE = 'subscription_revenue',
  INTEREST_INCOME = 'interest_income',
  OTHER_INCOME = 'other_income',

  // Expense subtypes
  COST_OF_GOODS_SOLD = 'cost_of_goods_sold',
  OPERATING_EXPENSE = 'operating_expense',
  PAYROLL_EXPENSE = 'payroll_expense',
  RENT_EXPENSE = 'rent_expense',
  UTILITIES_EXPENSE = 'utilities_expense',
  MARKETING_EXPENSE = 'marketing_expense',
  TRAVEL_EXPENSE = 'travel_expense',
  DEPRECIATION_EXPENSE = 'depreciation_expense',
  INTEREST_EXPENSE = 'interest_expense',
  TAX_EXPENSE = 'tax_expense',
  OTHER_EXPENSE = 'other_expense',
}

@Entity('accounts')
@Index(['organization_id', 'code'], { unique: true })
@Index(['organization_id', 'type'])
@Index(['organization_id', 'is_active'])
export class Account {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', length: 100 })
  @Index()
  code: string;

  @Column({ type: 'varchar', length: 255 })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({
    type: 'enum',
    enum: AccountType,
  })
  type: AccountType;

  @Column({
    type: 'enum',
    enum: AccountSubType,
  })
  sub_type: AccountSubType;

  @Column({ type: 'varchar', length: 3, default: 'USD' })
  currency: string;

  @Column({ type: 'decimal', precision: 18, scale: 4, default: 0 })
  opening_balance: number;

  @Column({ type: 'decimal', precision: 18, scale: 4, default: 0 })
  current_balance: number;

  @Column({ type: 'boolean', default: true })
  is_active: boolean;

  @Column({ type: 'boolean', default: false })
  is_system_account: boolean;

  @Column({ type: 'boolean', default: false })
  allow_direct_posting: boolean;

  @Column({ type: 'uuid', nullable: true })
  @Index()
  parent_account_id: string;

  @ManyToOne(() => Account, (account) => account.children, { nullable: true })
  @JoinColumn({ name: 'parent_account_id' })
  parent_account: Account;

  @OneToMany(() => Account, (account) => account.parent_account)
  children: Account[];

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

  @OneToMany(() => FinancialTransaction, (txn) => txn.account)
  transactions: FinancialTransaction[];

  // Computed properties
  get full_code(): string {
    return this.parent_account ? `${this.parent_account.full_code}.${this.code}` : this.code;
  }

  get full_name(): string {
    return this.parent_account ? `${this.parent_account.full_name} / ${this.name}` : this.name;
  }

  get is_balanced(): boolean {
    return this.current_balance === this.opening_balance;
  }
}
