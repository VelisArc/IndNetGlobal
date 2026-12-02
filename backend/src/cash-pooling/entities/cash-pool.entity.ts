import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

export type PoolType = 'physical' | 'notional';
export type PoolStatus = 'active' | 'suspended' | 'closed';
export type SweepDirection = 'to_header' | 'from_header';

/** A cash concentration pool that groups participant accounts under a header. */
@Entity('cash_pools')
@Index(['organizationId'])
@Index(['organizationId', 'status'])
@Index(['organizationId', 'code'], { unique: true })
export class CashPool {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ name: 'organization_id', length: 100 })
  organizationId!: string;

  @Column({ length: 40 })
  code!: string;

  @Column({ length: 200 })
  name!: string;

  @Column({ type: 'text', nullable: true })
  description?: string | null;

  @Column({ type: 'varchar', length: 20, default: 'physical' })
  poolType!: PoolType;

  @Column({ type: 'varchar', length: 20, default: 'active' })
  status!: PoolStatus;

  @Column({ name: 'base_currency', length: 10 })
  baseCurrency!: string;

  @Column({ type: 'decimal', precision: 18, scale: 2, default: 0 })
  targetBalance!: number;

  @Column({ type: 'decimal', precision: 18, scale: 2, default: 0 })
  minimumBalance!: number;

  @Column({ type: 'decimal', precision: 18, scale: 2, default: 0 })
  maximumBalance!: number;

  @Column({ name: 'sweep_threshold', type: 'decimal', precision: 18, scale: 2, default: 0 })
  sweepThreshold!: number;

  @Column({ name: 'sweep_frequency', length: 20, default: 'daily' })
  sweepFrequency!: 'daily' | 'weekly' | 'monthly' | 'on_demand';

  @Column({ name: 'auto_sweep', default: false })
  autoSweep!: boolean;

  @Column({ name: 'interest_allocation', default: false })
  interestAllocation!: boolean;

  @Column({ type: 'text', nullable: true })
  notes?: string | null;

  @CreateDateColumn({ name: 'created_at' })
  createdAt!: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt!: Date;
}

/** A bank account that participates in (or heads) a cash pool. */
@Entity('pool_accounts')
@Index(['organizationId'])
@Index(['organizationId', 'poolId'])
@Index(['organizationId', 'accountNumber'], { unique: true })
export class PoolAccount {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ name: 'organization_id', length: 100 })
  organizationId!: string;

  @Column({ name: 'pool_id', type: 'uuid', nullable: true })
  poolId?: string | null;

  @Column({ length: 80 })
  bankName!: string;

  @Column({ name: 'account_number', length: 60 })
  accountNumber!: string;

  @Column({ name: 'iban', length: 34, nullable: true })
  iban?: string | null;

  @Column({ name: 'swift_bic', length: 11, nullable: true })
  swiftBic?: string | null;

  @Column({ length: 10 })
  currency!: string;

  @Column({ type: 'varchar', length: 20, default: 'participant' })
  accountRole!: 'header' | 'participant';

  @Column({ type: 'decimal', precision: 18, scale: 2, default: 0 })
  currentBalance!: number;

  @Column({ name: 'target_balance', type: 'decimal', precision: 18, scale: 2, default: 0 })
  targetBalance!: number;

  @Column({ name: 'available_balance', type: 'decimal', precision: 18, scale: 2, default: 0 })
  availableBalance!: number;

  @Column({ name: 'last_swept_at', type: Date, nullable: true })
  lastSweptAt?: Date | null;

  @Column({ type: 'text', nullable: true })
  notes?: string | null;

  @CreateDateColumn({ name: 'created_at' })
  createdAt!: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt!: Date;
}

/** A scheduled or requested sweep between a participant and the header. */
@Entity('sweep_instructions')
@Index(['organizationId'])
@Index(['organizationId', 'poolId'])
@Index(['organizationId', 'status'])
@Index(['organizationId', 'scheduledAt'])
export class SweepInstruction {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ name: 'organization_id', length: 100 })
  organizationId!: string;

  @Column({ name: 'pool_id', type: 'uuid' })
  poolId!: string;

  @Column({ name: 'from_account_id', type: 'uuid' })
  fromAccountId!: string;

  @Column({ name: 'to_account_id', type: 'uuid' })
  toAccountId!: string;

  @Column({ length: 10 })
  currency!: string;

  @Column({ type: 'decimal', precision: 18, scale: 2 })
  amount!: number;

  @Column({ type: 'varchar', length: 20 })
  direction!: SweepDirection;

  @Column({ type: 'varchar', length: 20, default: 'pending' })
  status!: 'pending' | 'approved' | 'executed' | 'rejected' | 'cancelled';

  @Column({ name: 'scheduled_at', type: Date })
  scheduledAt!: Date;

  @Column({ name: 'executed_at', type: Date, nullable: true })
  executedAt?: Date | null;

  @Column({ length: 100, nullable: true })
  reference?: string | null;

  @Column({ type: 'text', nullable: true })
  reason?: string | null;

  @Column({ name: 'approved_by', length: 100, nullable: true })
  approvedBy?: string | null;

  @Column({ name: 'approved_at', type: Date, nullable: true })
  approvedAt?: Date | null;

  @CreateDateColumn({ name: 'created_at' })
  createdAt!: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt!: Date;
}

/** An executed sweep movement with bank confirmation details. */
@Entity('sweep_executions')
@Index(['organizationId'])
@Index(['organizationId', 'poolId'])
@Index(['organizationId', 'executionDate'])
@Index(['organizationId', 'status'])
export class SweepExecution {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ name: 'organization_id', length: 100 })
  organizationId!: string;

  @Column({ name: 'pool_id', type: 'uuid' })
  poolId!: string;

  @Column({ name: 'instruction_id', type: 'uuid', nullable: true })
  instructionId?: string | null;

  @Column({ name: 'from_account_id', type: 'uuid' })
  fromAccountId!: string;

  @Column({ name: 'to_account_id', type: 'uuid' })
  toAccountId!: string;

  @Column({ length: 10 })
  currency!: string;

  @Column({ type: 'decimal', precision: 18, scale: 2 })
  amount!: number;

  @Column({ name: 'execution_date', type: Date })
  executionDate!: Date;

  @Column({ type: 'varchar', length: 20, default: 'completed' })
  status!: 'completed' | 'failed' | 'reversed';

  @Column({ length: 100, nullable: true })
  bankReference?: string | null;

  @Column({ type: 'text', nullable: true })
  confirmationNotes?: string | null;

  @Column({ name: 'fees', type: 'decimal', precision: 18, scale: 2, default: 0 })
  fees!: number;

  @CreateDateColumn({ name: 'created_at' })
  createdAt!: Date;
}

/** A liquidity position snapshot across all pools and accounts. */
@Entity('liquidity_positions')
@Index(['organizationId'])
@Index(['organizationId', 'snapshotDate'])
@Index(['organizationId', 'currency'])
export class LiquidityPosition {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ name: 'organization_id', length: 100 })
  organizationId!: string;

  @Column({ name: 'snapshot_date', type: Date })
  snapshotDate!: Date;

  @Column({ length: 10 })
  currency!: string;

  @Column({ type: 'decimal', precision: 18, scale: 2, default: 0 })
  totalBalance!: number;

  @Column({ type: 'decimal', precision: 18, scale: 2, default: 0 })
  availableBalance!: number;

  @Column({ type: 'decimal', precision: 18, scale: 2, default: 0 })
  sweptToday!: number;

  @Column({ name: 'pool_count', default: 0 })
  poolCount!: number;

  @Column({ name: 'account_count', default: 0 })
  accountCount!: number;

  @Column({ name: 'forecast_shortfall', type: 'decimal', precision: 18, scale: 2, default: 0 })
  forecastShortfall!: number;

  @Column({ type: 'text', nullable: true })
  notes?: string | null;

  @CreateDateColumn({ name: 'created_at' })
  createdAt!: Date;
}

/** A liquidity forecast for a future horizon. */
@Entity('liquidity_forecasts')
@Index(['organizationId'])
@Index(['organizationId', 'forecastDate'])
@Index(['organizationId', 'currency'])
export class LiquidityForecast {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ name: 'organization_id', length: 100 })
  organizationId!: string;

  @Column({ name: 'forecast_date', type: Date })
  forecastDate!: Date;

  @Column({ length: 10 })
  currency!: string;

  @Column({ type: 'decimal', precision: 18, scale: 2, default: 0 })
  projectedBalance!: number;

  @Column({ type: 'decimal', precision: 18, scale: 2, default: 0 })
  projectedInflow!: number;

  @Column({ type: 'decimal', precision: 18, scale: 2, default: 0 })
  projectedOutflow!: number;

  @Column({ type: 'decimal', precision: 5, scale: 2, default: 0 })
  confidence!: number;

  @Column({ length: 60, nullable: true })
  source?: string | null;

  @Column({ type: 'text', nullable: true })
  assumptions?: string | null;

  @CreateDateColumn({ name: 'created_at' })
  createdAt!: Date;
}
