import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

export type HedgeInstrumentType =
  | 'forward'
  | 'option'
  | 'swap'
  | 'futures'
  | 'money_market';
export type HedgeStatus = 'open' | 'settled' | 'matured' | 'cancelled';
export type HedgeType = 'cash_flow' | 'fair_value' | 'net_investment';
export type EffectivenessResult = 'effective' | 'ineffective' | 'watch';
export type ExposureType =
  | 'receivable'
  | 'payable'
  | 'forecast_transaction'
  | 'foreign_currency_loan'
  | 'net_investment';

/** An underlying foreign-currency exposure to be hedged. */
@Entity('fx_exposures')
@Index(['organizationId'])
@Index(['organizationId', 'status'])
@Index(['organizationId', 'currency'])
@Index(['organizationId', 'dueDate'])
export class FxExposure {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ name: 'organization_id', length: 100 })
  organizationId!: string;

  @Column({ length: 60 })
  code!: string;

  @Column({ length: 200 })
  description!: string;

  @Column({ type: 'varchar', length: 20 })
  exposureType!: ExposureType;

  @Column({ length: 10 })
  currency!: string;

  @Column({ type: 'decimal', precision: 18, scale: 2 })
  amount!: number;

  @Column({ name: 'functional_amount', type: 'decimal', precision: 18, scale: 2 })
  functionalAmount!: number;

  @Column({ name: 'transaction_date', type: Date })
  transactionDate!: Date;

  @Column({ name: 'due_date', type: Date })
  dueDate!: Date;

  @Column({ length: 10 })
  baseCurrency!: string;

  @Column({ type: 'decimal', precision: 10, scale: 6 })
  spotRate!: number;

  @Column({ type: 'decimal', precision: 5, scale: 2, default: 0 })
  hedgedPercent!: number;

  @Column({ type: 'varchar', length: 20, default: 'open' })
  status!: 'open' | 'partially_hedged' | 'fully_hedged' | 'matured' | 'closed';

  @Column({ type: 'text', nullable: true })
  notes?: string | null;

  @CreateDateColumn({ name: 'created_at' })
  createdAt!: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt!: Date;
}

/** A hedge instrument (forward, option, etc.) used to offset an exposure. */
@Entity('fx_hedges')
@Index(['organizationId'])
@Index(['organizationId', 'status'])
@Index(['organizationId', 'currencyPair'])
@Index(['organizationId', 'maturityDate'])
export class FxHedge {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ name: 'organization_id', length: 100 })
  organizationId!: string;

  @Column({ length: 60 })
  code!: string;

  @Column({ type: 'varchar', length: 30 })
  instrumentType!: HedgeInstrumentType;

  @Column({ type: 'varchar', length: 20 })
  hedgeType!: HedgeType;

  @Column({ length: 15 })
  currencyPair!: string;

  @Column({ type: 'decimal', precision: 18, scale: 2 })
  notional!: number;

  @Column({ type: 'decimal', precision: 10, scale: 6 })
  contractRate!: number;

  @Column({ type: 'decimal', precision: 10, scale: 6 })
  spotRateAtInitiation!: number;

  @Column({ name: 'trade_date', type: Date })
  tradeDate!: Date;

  @Column({ name: 'maturity_date', type: Date })
  maturityDate!: Date;

  @Column({ type: 'decimal', precision: 10, scale: 6, nullable: true })
  forwardPoints?: number | null;

  @Column({ type: 'decimal', precision: 18, scale: 2, default: 0 })
  premiumPaid!: number;

  @Column({ type: 'decimal', precision: 18, scale: 2, default: 0 })
  premiumReceived!: number;

  @Column({ type: 'varchar', length: 20, default: 'open' })
  status!: HedgeStatus;

  @Column({ type: 'text', nullable: true })
  counterparty?: string | null;

  @Column({ type: 'text', nullable: true })
  notes?: string | null;

  @CreateDateColumn({ name: 'created_at' })
  createdAt!: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt!: Date;
}

/** Links an exposure to one or more hedges with a hedge ratio. */
@Entity('fx_hedge_relationships')
@Index(['organizationId'])
@Index(['organizationId', 'exposureId'])
@Index(['organizationId', 'hedgeId'])
@Index(['organizationId', 'exposureId', 'hedgeId'], { unique: true })
export class FxHedgeRelationship {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ name: 'organization_id', length: 100 })
  organizationId!: string;

  @Column({ name: 'exposure_id', type: 'uuid' })
  exposureId!: string;

  @Column({ name: 'hedge_id', type: 'uuid' })
  hedgeId!: string;

  @Column({ type: 'decimal', precision: 5, scale: 2, default: 100 })
  hedgeRatio!: number;

  @Column({ type: 'decimal', precision: 5, scale: 2, default: 0 })
  effectivenessPercent!: number;

  @Column({ type: 'varchar', length: 20, default: 'effective' })
  effectivenessResult!: EffectivenessResult;

  @Column({ name: 'last_tested_at', type: Date, nullable: true })
  lastTestedAt?: Date | null;

  @Column({ type: 'text', nullable: true })
  notes?: string | null;

  @CreateDateColumn({ name: 'created_at' })
  createdAt!: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt!: Date;
}

/** Periodic hedge-effectiveness test result (IAS 39 / IFRS 9). */
@Entity('fx_hedge_effectiveness_tests')
@Index(['organizationId'])
@Index(['organizationId', 'relationshipId'])
@Index(['organizationId', 'testDate'])
export class FxHedgeEffectivenessTest {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ name: 'organization_id', length: 100 })
  organizationId!: string;

  @Column({ name: 'relationship_id', type: 'uuid' })
  relationshipId!: string;

  @Column({ name: 'test_date', type: Date })
  testDate!: Date;

  @Column({ length: 40 })
  method!: string;

  @Column({ type: 'decimal', precision: 5, scale: 2 })
  effectivenessPercent!: number;

  @Column({ type: 'varchar', length: 20 })
  result!: EffectivenessResult;

  @Column({ type: 'text', nullable: true })
  detail?: string | null;

  @Column({ name: 'tested_by', length: 100, nullable: true })
  testedBy?: string | null;

  @CreateDateColumn({ name: 'created_at' })
  createdAt!: Date;
}

/** Mark-to-market valuation of a hedge at a given date. */
@Entity('fx_mark_to_market')
@Index(['organizationId'])
@Index(['organizationId', 'hedgeId'])
@Index(['organizationId', 'valuationDate'])
export class FxMarkToMarket {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ name: 'organization_id', length: 100 })
  organizationId!: string;

  @Column({ name: 'hedge_id', type: 'uuid' })
  hedgeId!: string;

  @Column({ name: 'valuation_date', type: Date })
  valuationDate!: Date;

  @Column({ type: 'decimal', precision: 10, scale: 6 })
  marketRate!: number;

  @Column({ type: 'decimal', precision: 18, scale: 2 })
  mtmValue!: number;

  @Column({ type: 'decimal', precision: 18, scale: 2, default: 0 })
  unrealizedPl!: number;

  @Column({ type: 'decimal', precision: 18, scale: 2, default: 0 })
  realizedPl!: number;

  @Column({ type: 'text', nullable: true })
  notes?: string | null;

  @CreateDateColumn({ name: 'created_at' })
  createdAt!: Date;
}
