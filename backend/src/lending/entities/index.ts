import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

export type LoanProductStatus = 'active' | 'inactive';
export type LoanApplicationStatus =
  | 'draft'
  | 'submitted'
  | 'approved'
  | 'rejected'
  | 'disbursed';
export type LoanAccountStatus = 'active' | 'closed' | 'defaulted' | 'written_off';
export type RepaymentStatus = 'scheduled' | 'paid' | 'partial' | 'missed';

/** A lending product defining the rate, tenure and fee envelope. */
@Entity('loan_products')
@Index(['organizationId'])
@Index(['organizationId', 'code'], { unique: true })
export class LoanProduct {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ name: 'organization_id', length: 100 })
  organizationId!: string;

  @Column({ length: 40 })
  code!: string;

  @Column({ length: 160 })
  name!: string;

  @Column({ name: 'min_principal', type: 'decimal', precision: 16, scale: 2, default: 0 })
  minPrincipal!: number;

  @Column({ name: 'max_principal', type: 'decimal', precision: 16, scale: 2, default: 0 })
  maxPrincipal!: number;

  @Column({ name: 'annual_rate_pct', type: 'decimal', precision: 7, scale: 4, default: 0 })
  annualRatePct!: number;

  @Column({ name: 'min_tenure_months', default: 12 })
  minTenureMonths!: number;

  @Column({ name: 'max_tenure_months', default: 60 })
  maxTenureMonths!: number;

  @Column({ name: 'processing_fee_pct', type: 'decimal', precision: 7, scale: 4, default: 0 })
  processingFeePct!: number;

  @Column({ type: 'varchar', length: 20, default: 'active' })
  status!: LoanProductStatus;

  @CreateDateColumn({ name: 'created_at' })
  createdAt!: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt!: Date;
}

/** A borrower loan application moving through underwriting. */
@Entity('loan_applications')
@Index(['organizationId'])
@Index(['organizationId', 'code'], { unique: true })
@Index(['organizationId', 'status'])
export class LoanApplication {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ name: 'organization_id', length: 100 })
  organizationId!: string;

  @Column({ length: 40 })
  code!: string;

  @Column({ name: 'product_id', type: 'uuid' })
  productId!: string;

  @Column({ name: 'borrower_name', length: 200 })
  borrowerName!: string;

  @Column({ type: 'decimal', precision: 16, scale: 2 })
  principal!: number;

  @Column({ name: 'tenure_months', default: 12 })
  tenureMonths!: number;

  @Column({ name: 'annual_rate_pct', type: 'decimal', precision: 7, scale: 4, default: 0 })
  annualRatePct!: number;

  @Column({ length: 120, nullable: true })
  purpose?: string | null;

  @Column({ type: 'varchar', length: 20, default: 'draft' })
  status!: LoanApplicationStatus;

  @Column({ name: 'emi', type: 'decimal', precision: 16, scale: 2, default: 0 })
  emi!: number;

  @Column({ type: 'text', nullable: true })
  notes?: string | null;

  @CreateDateColumn({ name: 'created_at' })
  createdAt!: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt!: Date;
}

/** A disbursed loan account with its live outstanding balance. */
@Entity('loan_accounts')
@Index(['organizationId'])
@Index(['organizationId', 'code'], { unique: true })
@Index(['organizationId', 'status'])
export class LoanAccount {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ name: 'organization_id', length: 100 })
  organizationId!: string;

  @Column({ length: 40 })
  code!: string;

  @Column({ name: 'application_id', type: 'uuid', nullable: true })
  applicationId?: string | null;

  @Column({ name: 'borrower_name', length: 200 })
  borrowerName!: string;

  @Column({ type: 'decimal', precision: 16, scale: 2 })
  principal!: number;

  @Column({ name: 'annual_rate_pct', type: 'decimal', precision: 7, scale: 4, default: 0 })
  annualRatePct!: number;

  @Column({ name: 'tenure_months', default: 12 })
  tenureMonths!: number;

  @Column({ type: 'decimal', precision: 16, scale: 2, default: 0 })
  emi!: number;

  @Column({ name: 'outstanding_principal', type: 'decimal', precision: 16, scale: 2, default: 0 })
  outstandingPrincipal!: number;

  @Column({ name: 'disbursed_date', type: Date })
  disbursedDate!: string;

  @Column({ length: 10, default: 'INR' })
  currency!: string;

  @Column({ type: 'varchar', length: 20, default: 'active' })
  status!: LoanAccountStatus;

  @Column({ name: 'closed_at', type: Date, nullable: true })
  closedAt?: Date | null;

  @CreateDateColumn({ name: 'created_at' })
  createdAt!: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt!: Date;
}

/** A scheduled or paid repayment instalment for a loan account. */
@Entity('loan_schedules')
@Index(['organizationId'])
@Index(['organizationId', 'accountId', 'period'], { unique: true })
@Index(['organizationId', 'status'])
export class LoanSchedule {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ name: 'organization_id', length: 100 })
  organizationId!: string;

  @Column({ name: 'account_id', type: 'uuid' })
  accountId!: string;

  @Column({ default: 1 })
  period!: number;

  @Column({ name: 'due_date', type: Date })
  dueDate!: string;

  @Column({ name: 'opening_balance', type: 'decimal', precision: 16, scale: 2, default: 0 })
  openingBalance!: number;

  @Column({ type: 'decimal', precision: 16, scale: 2, default: 0 })
  emi!: number;

  @Column({ type: 'decimal', precision: 16, scale: 2, default: 0 })
  interest!: number;

  @Column({ type: 'decimal', precision: 16, scale: 2, default: 0 })
  principal!: number;

  @Column({ name: 'closing_balance', type: 'decimal', precision: 16, scale: 2, default: 0 })
  closingBalance!: number;

  @Column({ type: 'varchar', length: 20, default: 'scheduled' })
  status!: RepaymentStatus;

  @Column({ name: 'paid_amount', type: 'decimal', precision: 16, scale: 2, default: 0 })
  paidAmount!: number;

  @Column({ name: 'paid_at', type: Date, nullable: true })
  paidAt?: Date | null;

  @CreateDateColumn({ name: 'created_at' })
  createdAt!: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt!: Date;
}

/** Append-only servicing events for products, applications and accounts. */
@Entity('loan_events')
@Index(['organizationId'])
@Index(['organizationId', 'accountId'])
export class LoanEvent {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ name: 'organization_id', length: 100 })
  organizationId!: string;

  @Column({ name: 'account_id', type: 'uuid', nullable: true })
  accountId?: string | null;

  @Column({ length: 80 })
  action!: string;

  @Column({ type: 'text', nullable: true })
  detail?: string | null;

  @Column({ name: 'actor_id', length: 100, nullable: true })
  actorId?: string | null;

  @CreateDateColumn({ name: 'created_at' })
  createdAt!: Date;
}
