import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

export type RoyaltyBasis = 'net_sales' | 'gross_sales' | 'units' | 'fixed';
export type RoyaltyContractStatus =
  | 'draft'
  | 'active'
  | 'terminated'
  | 'completed';
export type RoyaltyStatementStatus = 'draft' | 'reviewed' | 'paid' | 'void';

/** A licence to exploit IP in exchange for a running royalty. */
@Entity('royalty_contracts')
@Index(['organizationId'])
@Index(['organizationId', 'code'], { unique: true })
@Index(['organizationId', 'status'])
export class RoyaltyContract {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ name: 'organization_id', length: 100 })
  organizationId!: string;

  @Column({ length: 40 })
  code!: string;

  @Column({ name: 'licensor_name', length: 200 })
  licensorName!: string;

  @Column({ name: 'licensee_name', length: 200 })
  licenseeName!: string;

  @Column({ name: 'ip_description', length: 400 })
  ipDescription!: string;

  @Column({ type: 'varchar', length: 20, default: 'net_sales' })
  basis!: RoyaltyBasis;

  @Column({ name: 'rate_pct', type: 'decimal', precision: 7, scale: 4, default: 0 })
  ratePct!: number;

  @Column({ name: 'fixed_fee', type: 'decimal', precision: 16, scale: 2, default: 0 })
  fixedFee!: number;

  @Column({ name: 'minimum_annual_guarantee', type: 'decimal', precision: 16, scale: 2, default: 0 })
  minimumAnnualGuarantee!: number;

  @Column({ name: 'advance_amount', type: 'decimal', precision: 16, scale: 2, default: 0 })
  advanceAmount!: number;

  @Column({ name: 'advance_balance', type: 'decimal', precision: 16, scale: 2, default: 0 })
  advanceBalance!: number;

  @Column({ name: 'start_date', type: Date })
  startDate!: string;

  @Column({ name: 'end_date', type: Date })
  endDate!: string;

  @Column({ length: 10, default: 'INR' })
  currency!: string;

  @Column({ type: 'varchar', length: 20, default: 'draft' })
  status!: RoyaltyContractStatus;

  @Column({ type: 'text', nullable: true })
  notes?: string | null;

  @CreateDateColumn({ name: 'created_at' })
  createdAt!: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt!: Date;
}

/** Progressive per-unit rate bands attached to a units/net-sales contract. */
@Entity('royalty_tiers')
@Index(['organizationId'])
@Index(['organizationId', 'contractId'])
export class RoyaltyTier {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ name: 'organization_id', length: 100 })
  organizationId!: string;

  @Column({ name: 'contract_id', type: 'uuid' })
  contractId!: string;

  @Column({ name: 'from_units', type: 'int', default: 0 })
  fromUnits!: number;

  /** Null upper bound marks the unbounded top tier. */
  @Column({ name: 'to_units', type: 'int', nullable: true })
  toUnits?: number | null;

  @Column({ name: 'rate_pct', type: 'decimal', precision: 7, scale: 4, default: 0 })
  ratePct!: number;

  @CreateDateColumn({ name: 'created_at' })
  createdAt!: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt!: Date;
}

/** A periodic royalty statement with its computed earned royalty. */
@Entity('royalty_statements')
@Index(['organizationId'])
@Index(['organizationId', 'contractId', 'period'], { unique: true })
@Index(['organizationId', 'status'])
export class RoyaltyStatement {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ name: 'organization_id', length: 100 })
  organizationId!: string;

  @Column({ name: 'contract_id', type: 'uuid' })
  contractId!: string;

  @Column({ length: 7 })
  period!: string;

  @Column({ name: 'gross_sales', type: 'decimal', precision: 18, scale: 2, default: 0 })
  grossSales!: number;

  @Column({ type: 'decimal', precision: 18, scale: 2, default: 0 })
  returns!: number;

  @Column({ type: 'decimal', precision: 18, scale: 2, default: 0 })
  allowances!: number;

  @Column({ type: 'int', default: 0 })
  units!: number;

  @Column({ name: 'royalty_earned', type: 'decimal', precision: 18, scale: 2, default: 0 })
  royaltyEarned!: number;

  @Column({ name: 'minimum_shortfall', type: 'decimal', precision: 18, scale: 2, default: 0 })
  minimumShortfall!: number;

  @Column({ name: 'advance_recouped', type: 'decimal', precision: 18, scale: 2, default: 0 })
  advanceRecouped!: number;

  @Column({ name: 'net_payable', type: 'decimal', precision: 18, scale: 2, default: 0 })
  netPayable!: number;

  @Column({ type: 'varchar', length: 20, default: 'draft' })
  status!: RoyaltyStatementStatus;

  @Column({ name: 'reviewed_at', type: Date, nullable: true })
  reviewedAt?: Date | null;

  @Column({ name: 'paid_at', type: Date, nullable: true })
  paidAt?: Date | null;

  @CreateDateColumn({ name: 'created_at' })
  createdAt!: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt!: Date;
}

/** Append-only lifecycle events for contracts and statements. */
@Entity('royalty_events')
@Index(['organizationId'])
@Index(['organizationId', 'contractId'])
export class RoyaltyEvent {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ name: 'organization_id', length: 100 })
  organizationId!: string;

  @Column({ name: 'contract_id', type: 'uuid' })
  contractId!: string;

  @Column({ length: 80 })
  action!: string;

  @Column({ type: 'text', nullable: true })
  detail?: string | null;

  @Column({ name: 'actor_id', length: 100, nullable: true })
  actorId?: string | null;

  @CreateDateColumn({ name: 'created_at' })
  createdAt!: Date;
}
