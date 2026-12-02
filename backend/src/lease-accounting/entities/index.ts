import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

export type LeaseStatus = 'draft' | 'active' | 'remeasured' | 'terminated' | 'completed';
export type LeaseType = 'finance' | 'operating' | 'short_term' | 'low_value';
export type PaymentFrequency = 'monthly' | 'quarterly' | 'annual';
export type PaymentStatus = 'scheduled' | 'paid' | 'waived' | 'skipped';

/** A right-of-use lease with its initial measurement and classification. */
@Entity('lease_contracts')
@Index(['organizationId'])
@Index(['organizationId', 'code'], { unique: true })
@Index(['organizationId', 'status'])
export class LeaseContract {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ name: 'organization_id', length: 100 })
  organizationId!: string;

  @Column({ length: 40 })
  code!: string;

  @Column({ name: 'lessor_name', length: 200 })
  lessorName!: string;

  @Column({ name: 'asset_description', length: 300 })
  assetDescription!: string;

  @Column({ name: 'start_date', type: Date })
  startDate!: string;

  @Column({ name: 'end_date', type: Date })
  endDate!: string;

  @Column({ name: 'payment_amount', type: 'decimal', precision: 16, scale: 2 })
  paymentAmount!: number;

  @Column({ type: 'varchar', name: 'payment_frequency', length: 20, default: 'monthly' })
  paymentFrequency!: PaymentFrequency;

  @Column({ name: 'annual_discount_rate_pct', type: 'decimal', precision: 7, scale: 4 })
  annualDiscountRatePct!: number;

  @Column({ name: 'initial_direct_costs', type: 'decimal', precision: 16, scale: 2, default: 0 })
  initialDirectCosts!: number;

  @Column({ name: 'restoration_cost', type: 'decimal', precision: 16, scale: 2, default: 0 })
  restorationCost!: number;

  @Column({ name: 'fair_value', type: 'decimal', precision: 16, scale: 2, default: 0 })
  fairValue!: number;

  @Column({ name: 'useful_life_months', default: 0 })
  usefulLifeMonths!: number;

  @Column({ name: 'low_value', default: false })
  lowValue!: boolean;

  @Column({ type: 'varchar', name: 'lease_type', length: 20, default: 'operating' })
  leaseType!: LeaseType;

  @Column({ name: 'initial_liability', type: 'decimal', precision: 18, scale: 2, default: 0 })
  initialLiability!: number;

  @Column({ name: 'rou_asset', type: 'decimal', precision: 18, scale: 2, default: 0 })
  rouAsset!: number;

  @Column({ length: 10, default: 'INR' })
  currency!: string;

  @Column({ type: 'varchar', length: 20, default: 'draft' })
  status!: LeaseStatus;

  @Column({ name: 'activated_at', type: Date, nullable: true })
  activatedAt?: Date | null;

  @Column({ name: 'terminated_at', type: Date, nullable: true })
  terminatedAt?: Date | null;

  @Column({ name: 'termination_gain_loss', type: 'decimal', precision: 18, scale: 2, default: 0 })
  terminationGainLoss!: number;

  @Column({ type: 'text', nullable: true })
  notes?: string | null;

  @CreateDateColumn({ name: 'created_at' })
  createdAt!: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt!: Date;
}

/** Cash payment obligations generated from the lease term. */
@Entity('lease_payments')
@Index(['organizationId'])
@Index(['organizationId', 'leaseId'])
@Index(['organizationId', 'dueDate'])
@Index(['organizationId', 'status'])
export class LeasePayment {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ name: 'organization_id', length: 100 })
  organizationId!: string;

  @Column({ name: 'lease_id', type: 'uuid' })
  leaseId!: string;

  @Column({ name: 'due_date', type: Date })
  dueDate!: string;

  @Column({ type: 'decimal', precision: 16, scale: 2 })
  amount!: number;

  @Column({ type: 'varchar', length: 20, default: 'scheduled' })
  status!: PaymentStatus;

  @Column({ name: 'paid_at', type: Date, nullable: true })
  paidAt?: Date | null;

  @Column({ name: 'payment_reference', length: 120, nullable: true })
  paymentReference?: string | null;

  @CreateDateColumn({ name: 'created_at' })
  createdAt!: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt!: Date;
}

/** Period-by-period liability and right-of-use asset accounting rows. */
@Entity('lease_schedules')
@Index(['organizationId'])
@Index(['organizationId', 'leaseId', 'period'], { unique: true })
@Index(['organizationId', 'posted'])
export class LeaseSchedule {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ name: 'organization_id', length: 100 })
  organizationId!: string;

  @Column({ name: 'lease_id', type: 'uuid' })
  leaseId!: string;

  @Column({ length: 7 })
  period!: string;

  @Column({ name: 'opening_liability', type: 'decimal', precision: 18, scale: 2, default: 0 })
  openingLiability!: number;

  @Column({ type: 'decimal', precision: 18, scale: 2, default: 0 })
  interest!: number;

  @Column({ type: 'decimal', precision: 18, scale: 2, default: 0 })
  principal!: number;

  @Column({ name: 'closing_liability', type: 'decimal', precision: 18, scale: 2, default: 0 })
  closingLiability!: number;

  @Column({ name: 'rou_opening', type: 'decimal', precision: 18, scale: 2, default: 0 })
  rouOpening!: number;

  @Column({ name: 'depreciation', type: 'decimal', precision: 18, scale: 2, default: 0 })
  depreciation!: number;

  @Column({ name: 'rou_closing', type: 'decimal', precision: 18, scale: 2, default: 0 })
  rouClosing!: number;

  @Column({ default: false })
  posted!: boolean;

  @Column({ name: 'posted_at', type: Date, nullable: true })
  postedAt?: Date | null;

  @CreateDateColumn({ name: 'created_at' })
  createdAt!: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt!: Date;
}

/** Append-only lifecycle events for leases, payments and schedule postings. */
@Entity('lease_events')
@Index(['organizationId'])
@Index(['organizationId', 'leaseId'])
export class LeaseEvent {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ name: 'organization_id', length: 100 })
  organizationId!: string;

  @Column({ name: 'lease_id', type: 'uuid' })
  leaseId!: string;

  @Column({ length: 80 })
  action!: string;

  @Column({ type: 'text', nullable: true })
  detail?: string | null;

  @Column({ name: 'actor_id', length: 100, nullable: true })
  actorId?: string | null;

  @CreateDateColumn({ name: 'created_at' })
  createdAt!: Date;
}
