import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
  ManyToOne,
  JoinColumn,
  OneToMany,
} from 'typeorm';
import { Organization } from '../../iam/entities/organization.entity';
import { User } from '../../iam/entities/user.entity';
import { SupplierProfile } from '../../public-profile/entities/supplier-profile.entity';
import { PurchaseOrder } from '../../procurement/entities/purchase-order.entity';
import { TaxInvoice } from '../../compliance/entities/tax-invoice.entity';

export enum AccountType {
  CHECKING = 'checking',
  SAVINGS = 'savings',
  MONEY_MARKET = 'money_market',
  INVESTMENT = 'investment',
  CREDIT = 'credit',
  LOAN = 'loan',
  ESCROW = 'escrow',
  TRUST = 'trust',
  PETTY_CASH = 'petty_cash',
  FOREIGN_CURRENCY = 'foreign_currency',
  VIRTUAL = 'virtual',
  CUSTOM = 'custom',
}

export enum AccountStatus {
  ACTIVE = 'active',
  INACTIVE = 'inactive',
  FROZEN = 'frozen',
  CLOSED = 'closed',
  PENDING = 'pending',
}

export enum TransactionType {
  DEPOSIT = 'deposit',
  WITHDRAWAL = 'withdrawal',
  TRANSFER_IN = 'transfer_in',
  TRANSFER_OUT = 'transfer_out',
  PAYMENT = 'payment',
  RECEIPT = 'receipt',
  INTEREST = 'interest',
  FEE = 'fee',
  FX_GAIN = 'fx_gain',
  FX_LOSS = 'fx_loss',
  ADJUSTMENT = 'adjustment',
  REVERSAL = 'reversal',
  DIVIDEND = 'dividend',
  TAX = 'tax',
  PAYROLL = 'payroll',
  VENDOR_PAYMENT = 'vendor_payment',
  CUSTOMER_RECEIPT = 'customer_receipt',
  LOAN_DISBURSEMENT = 'loan_disbursement',
  LOAN_REPAYMENT = 'loan_repayment',
  INVESTMENT_PURCHASE = 'investment_purchase',
  INVESTMENT_SALE = 'investment_sale',
}

export enum TransactionStatus {
  PENDING = 'pending',
  PROCESSING = 'processing',
  COMPLETED = 'completed',
  FAILED = 'failed',
  REJECTED = 'rejected',
  REVERSED = 'reversed',
  CANCELLED = 'cancelled',
  ON_HOLD = 'on_hold',
}

export enum CashFlowCategory {
  OPERATING = 'operating',
  INVESTING = 'investing',
  FINANCING = 'financing',
  INTERCOMPANY = 'intercompany',
}

export enum ForecastMethod {
  HISTORICAL_AVERAGE = 'historical_average',
  WEIGHTED_AVERAGE = 'weighted_average',
  MOVING_AVERAGE = 'moving_average',
  EXPONENTIAL_SMOOTHING = 'exponential_smoothing',
  ARIMA = 'arima',
  PROPHET = 'prophet',
  ML_MODEL = 'ml_model',
  MANUAL = 'manual',
  SCENARIO = 'scenario',
}

export enum ForecastHorizon {
  DAILY = 'daily',
  WEEKLY = 'weekly',
  MONTHLY = 'monthly',
  QUARTERLY = 'quarterly',
  ANNUAL = 'annual',
}

export enum InvestmentType {
  MONEY_MARKET_FUND = 'money_market_fund',
  TREASURY_BILL = 'treasury_bill',
  COMMERCIAL_PAPER = 'commercial_paper',
  CERTIFICATE_OF_DEPOSIT = 'certificate_of_deposit',
  CORPORATE_BOND = 'corporate_bond',
  GOVERNMENT_BOND = 'government_bond',
  MUNICIPAL_BOND = 'municipal_bond',
  EQUITY = 'equity',
  MUTUAL_FUND = 'mutual_fund',
  ETF = 'etf',
  REPO = 'repo',
  REVERSE_REPO = 'reverse_repo',
  FX_FORWARD = 'fx_forward',
  FX_OPTION = 'fx_option',
  INTEREST_RATE_SWAP = 'interest_rate_swap',
  COMMODITY = 'commodity',
  CRYPTO = 'crypto',
  CUSTOM = 'custom',
}

export enum RiskLimitType {
  CONCENTRATION = 'concentration',
  COUNTERPARTY = 'counterparty',
  CURRENCY = 'currency',
  MATURITY = 'maturity',
  CREDIT_RATING = 'credit_rating',
  SECTOR = 'sector',
  GEOGRAPHY = 'geography',
  VAR = 'var', // Value at Risk
  STRESS_TEST = 'stress_test',
  LIQUIDITY = 'liquidity',
  DURATION = 'duration',
}

export enum HedgeType {
  FX_FORWARD = 'fx_forward',
  FX_OPTION = 'fx_option',
  FX_SWAP = 'fx_swap',
  CROSS_CURRENCY_SWAP = 'cross_currency_swap',
  INTEREST_RATE_SWAP = 'interest_rate_swap',
  COMMODITY_FUTURES = 'commodity_futures',
  COMMODITY_OPTIONS = 'commodity_options',
  EQUITY_FUTURES = 'equity_futures',
  CUSTOM = 'custom',
}

export enum BankRelationshipType {
  PRIMARY = 'primary',
  SECONDARY = 'secondary',
  CUSTODY = 'custody',
  CORRESPONDENT = 'correspondent',
  INVESTMENT = 'investment',
  TRADE_FINANCE = 'trade_finance',
  FX = 'fx',
  PAYMENTS = 'payments',
  CARD = 'card',
  OTHER = 'other',
}

@Entity('tcm_bank_accounts')
@Index(['organization_id', 'account_number'], { unique: true })
@Index(['organization_id', 'status'])
@Index(['organization_id', 'bank_id'])
@Index(['organization_id', 'currency'])
export class TCMBankAccount {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organization_id: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ length: 50 })
  account_number: string;

  @Column({ length: 100 })
  account_name: string;

  @Column({ length: 100, nullable: true })
  nickname: string;

  @Column({
    type: 'simple-enum',
    enum: AccountType,
  })
  type: AccountType;

  @Column({
    type: 'simple-enum',
    enum: AccountStatus,
    default: AccountStatus.ACTIVE,
  })
  status: AccountStatus;

  @Column({ length: 100 })
  bank_name: string;

  @Column({ length: 100, nullable: true })
  bank_branch: string;

  @Column({ length: 20, nullable: true })
  bank_code: string; // SWIFT/BIC, routing number, etc;

  @Column({ length: 50, nullable: true })
  iban: string;

  @Column({ length: 50, nullable: true })
  swift_bic: string;

  @Column({ length: 10, default: 'USD' })
  currency: string;

  @Column({ type: 'simple-json', nullable: true })
  account_details: {
    opening_date?: string;
    closing_date?: string;
    interest_rate?: number;
    interest_calculation_method?: 'simple' | 'compound' | 'daily_balance';
    minimum_balance?: number;
    overdraft_limit?: number;
    overdraft_interest_rate?: number;
    fees?: Array<{ type: string; amount: number; frequency: string; currency: string }>;
  };

  @Column({ type: 'simple-json', nullable: true })
  signatories: Array<{
    user_id: string;
    name: string;
    role: 'primary' | 'secondary' | 'viewer' | 'admin';
    signing_limit?: number;
    requires_dual_approval: boolean;
    added_at: string;
  }>;

  @Column({ type: 'simple-json', nullable: true })
  integration: {
    api_enabled: boolean;
    api_provider?: string;
    connection_id?: string;
    last_sync?: string;
    sync_frequency?: 'real_time' | 'hourly' | 'daily' | 'weekly';
    supported_operations: string[];
  };

  @Column({ type: 'simple-json', nullable: true })
  reconciliation: {
    auto_reconcile: boolean;
    matching_rules: string[];
    tolerance_amount?: number;
    tolerance_percentage?: number;
    last_reconciled?: string;
    unreconciled_count: number;
  };

  @Column({ type: 'simple-json', nullable: true })
  balances: {
    current: number;
    available: number;
    ledger: number;
    pending_credits: number;
    pending_debits: number;
    hold_amount: number;
    as_of: string;
  };

  @Column({ type: 'simple-json', nullable: true })
  limits: {
    daily_transaction_limit?: number;
    monthly_transaction_limit?: number;
    single_transaction_limit?: number;
    counter_party_limits?: Record<string, number>;
  };

  @Column({ type: 'simple-json', nullable: true })
  metadata: Record<string, any>;

  @Column({ type: 'uuid', nullable: true })
  created_by_id: string;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'created_by_id' })
  created_by: User;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}

@Entity('tcm_transactions')
@Index(['organization_id', 'account_id', 'transaction_date'])
@Index(['organization_id', 'status'])
@Index(['organization_id', 'type'])
@Index(['organization_id', 'reference_number'])
@Index(['organization_id', 'value_date'])
export class TCMTransaction {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organization_id: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ type: 'uuid' })
  account_id: string;

  @ManyToOne(() => TCMBankAccount)
  @JoinColumn({ name: 'account_id' })
  account: TCMBankAccount;

  @Column({ length: 100 })
  transaction_number: string;

  @Column({ length: 100, nullable: true })
  reference_number: string;

  @Column({ length: 100, nullable: true })
  external_reference: string;

  @Column({
    type: 'simple-enum',
    enum: TransactionType,
  })
  type: TransactionType;

  @Column({
    type: 'simple-enum',
    enum: TransactionStatus,
    default: TransactionStatus.PENDING,
  })
  status: TransactionStatus;

  @Column({ type: 'decimal', precision: 20, scale: 2 })
  amount: number;

  @Column({ length: 10, default: 'USD' })
  currency: string;

  @Column({ type: 'decimal', precision: 20, scale: 2, nullable: true })
  base_currency_amount: number;

  @Column({ length: 10, nullable: true })
  base_currency: string;

  @Column({ type: 'decimal', precision: 10, scale: 6, nullable: true })
  exchange_rate: number;

  @Column()
  transaction_date: Date;

  @Column({ nullable: true })
  value_date: Date;

  @Column({ nullable: true })
  posted_date: Date;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ type: 'text', nullable: true })
  narrative: string;

  @Column({ type: 'simple-json', nullable: true })
  counterparty: {
    name: string;
    account_number?: string;
    bank_name?: string;
    bank_code?: string;
    address?: string;
    tax_id?: string;
    type: 'customer' | 'vendor' | 'employee' | 'intercompany' | 'bank' | 'government' | 'other';
  };

  @Column({ type: 'simple-json', nullable: true })
  categorization: {
    cash_flow_category: CashFlowCategory;
    department?: string;
    cost_center?: string;
    project?: string;
    expense_type?: string;
    revenue_type?: string;
    tags?: string[];
  };

  @Column({ type: 'uuid', nullable: true })
  related_invoice_id: string;

  @ManyToOne(() => TaxInvoice)
  @JoinColumn({ name: 'related_invoice_id' })
  related_invoice: TaxInvoice;

  @Column({ type: 'uuid', nullable: true })
  related_po_id: string;

  @ManyToOne(() => PurchaseOrder)
  @JoinColumn({ name: 'related_po_id' })
  related_po: PurchaseOrder;

  @Column({ type: 'uuid', nullable: true })
  related_payment_id: string;

  @Column({ type: 'simple-json', nullable: true })
  fees: Array<{
    type: string;
    amount: number;
    currency: string;
    charged_by: 'our_bank' | 'counterparty_bank' | 'intermediary' | 'system';
  }>;

  @Column({ type: 'simple-json', nullable: true })
  tax_details: {
    taxable: boolean;
    tax_type?: string;
    tax_rate?: number;
    tax_amount?: number;
    tax_currency?: string;
  };

  @Column({ type: 'simple-json', nullable: true })
  approval: {
    required: boolean;
    approved_by?: string;
    approved_at?: string;
    approval_level?: number;
    workflow_id?: string;
  };

  @Column({ type: 'simple-json', nullable: true })
  reconciliation: {
    reconciled: boolean;
    matched_transaction_id?: string;
    matched_at?: string;
    matched_by?: string;
    match_type: 'auto' | 'manual' | 'rule_based';
    discrepancy?: number;
  };

  @Column({ type: 'simple-json', nullable: true })
  metadata: Record<string, any>;

  @Column({ type: 'uuid', nullable: true })
  created_by_id: string;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'created_by_id' })
  created_by: User;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}

@Entity('tcm_cash_forecasts')
@Index(['organization_id', 'forecast_date', 'horizon'])
@Index(['organization_id', 'account_id', 'forecast_date'])
@Index(['organization_id', 'method'])
export class TCMCashForecast {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organization_id: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ type: 'uuid', nullable: true })
  account_id: string;

  @ManyToOne(() => TCMBankAccount)
  @JoinColumn({ name: 'account_id' })
  account: TCMBankAccount;

  @Column()
  forecast_date: Date; // Date forecast was generated

  @Column()
  period_start: Date;

  @Column()
  period_end: Date;

  @Column({
    type: 'simple-enum',
    enum: ForecastHorizon,
  })
  horizon: ForecastHorizon;

  @Column({
    type: 'simple-enum',
    enum: ForecastMethod,
  })
  method: ForecastMethod;

  @Column({ type: 'simple-json', nullable: true })
  model_config: Record<string, any>;

  @Column({ type: 'simple-json' })
  projections: Array<{
    date: string;
    opening_balance: number;
    projected_inflows: number;
    projected_outflows: number;
    net_flow: number;
    closing_balance: number;
    confidence_interval_lower?: number;
    confidence_interval_upper?: number;
    probability_of_shortfall?: number;
  }>;

  @Column({ type: 'simple-json', nullable: true })
  assumptions: Array<{
    category: string;
    description: string;
    value: any;
    source: string;
    confidence: 'high' | 'medium' | 'low';
  }>;

  @Column({ type: 'simple-json', nullable: true })
  scenarios: Array<{
    name: string;
    description: string;
    probability: number;
    adjustments: Record<string, number>;
    projected_closing_balance: number;
  }>;

  @Column({ type: 'simple-json', nullable: true })
  accuracy_metrics: {
    mae?: number; // Mean Absolute Error
    mape?: number; // Mean Absolute Percentage Error
    rmse?: number; // Root Mean Square Error
    bias?: number;
    last_calculated?: string;
  };

  @Column({ type: 'simple-json', nullable: true })
  variance_analysis: Array<{
    date: string;
    forecast: number;
    actual: number;
    variance: number;
    variance_pct: number;
    explanation?: string;
  }>;

  @Column({ type: 'varchar', default: 'active' })
  status: 'active' | 'superseded' | 'archived';

  @Column({ type: 'uuid', nullable: true })
  created_by_id: string;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'created_by_id' })
  created_by: User;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}

@Entity('tcm_cash_positions')
@Index(['organization_id', 'position_date'])
@Index(['organization_id', 'currency'])
export class TCMCashPosition {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organization_id: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column()
  position_date: Date;

  @Column({ length: 10, default: 'USD' })
  currency: string;

  @Column({ type: 'decimal', precision: 20, scale: 2 })
  total_cash: number;

  @Column({ type: 'decimal', precision: 20, scale: 2 })
  available_cash: number;

  @Column({ type: 'decimal', precision: 20, scale: 2 })
  restricted_cash: number;

  @Column({ type: 'decimal', precision: 20, scale: 2 })
  invested_cash: number;

  @Column({ type: 'simple-json' })
  by_account: Array<{
    account_id: string;
    account_name: string;
    bank_name: string;
    currency: string;
    current_balance: number;
    available_balance: number;
    invested_balance: number;
    accrued_interest: number;
  }>;

  @Column({ type: 'simple-json', nullable: true })
  by_currency: Array<{
    currency: string;
    total: number;
    available: number;
    exchange_rate_to_base: number;
    base_currency_equivalent: number;
  }>;

  @Column({ type: 'simple-json', nullable: true })
  by_entity: Array<{
    entity_id: string;
    entity_name: string;
    total: number;
    available: number;
  }>;

  @Column({ type: 'simple-json', nullable: true })
  liquidity_metrics: {
    days_cash_on_hand: number;
    liquidity_ratio: number;
    cash_conversion_cycle: number;
    free_cash_flow: number;
    operating_cash_flow: number;
  };

  @Column({ type: 'simple-json', nullable: true })
  forecast_comparison: {
    forecasted_position: number;
    variance: number;
    variance_pct: number;
  };

  @CreateDateColumn()
  created_at: Date;
}

@Entity('tcm_investments')
@Index(['organization_id', 'investment_number'], { unique: true })
@Index(['organization_id', 'type', 'status'])
@Index(['organization_id', 'maturity_date'])
@Index(['organization_id', 'counterparty_id'])
export class TCMInvestment {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organization_id: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ length: 100, unique: true })
  investment_number: string;

  @Column({
    type: 'simple-enum',
    enum: InvestmentType,
  })
  type: InvestmentType;

  @Column({ length: 200 })
  name: string;

  @Column({ length: 100, nullable: true })
  ticker: string;

  @Column({ length: 100, nullable: true })
  isin: string;

  @Column({ length: 100, nullable: true })
  cusip: string;

  @Column({ type: 'uuid', nullable: true })
  counterparty_id: string;

  @ManyToOne(() => SupplierProfile)
  @JoinColumn({ name: 'counterparty_id' })
  counterparty: SupplierProfile;

  @Column({ type: 'decimal', precision: 20, scale: 2 })
  principal_amount: number;

  @Column({ length: 10, default: 'USD' })
  currency: string;

  @Column({ type: 'decimal', precision: 10, scale: 4 })
  purchase_price: number;

  @Column({ type: 'decimal', precision: 10, scale: 4, nullable: true })
  current_price: number;

  @Column({ type: 'decimal', precision: 10, scale: 4, nullable: true })
  face_value: number;

  @Column({ type: 'decimal', precision: 10, scale: 4, nullable: true })
  coupon_rate: number;

  @Column({ length: 50, nullable: true })
  coupon_frequency: string; // monthly, quarterly, semi-annual, annual

  @Column()
  purchase_date: Date;

  @Column()
  settlement_date: Date;

  @Column({ nullable: true })
  maturity_date: Date;

  @Column({ nullable: true })
  first_coupon_date: Date;

  @Column({ type: 'decimal', precision: 10, scale: 4, nullable: true })
  yield_to_maturity: number;

  @Column({ type: 'decimal', precision: 10, scale: 4, nullable: true })
  yield_to_worst: number;

  @Column({ type: 'decimal', precision: 10, scale: 4, nullable: true })
  current_yield: number;

  @Column({ type: 'decimal', precision: 10, scale: 4, nullable: true })
  duration: number;

  @Column({ type: 'decimal', precision: 10, scale: 4, nullable: true })
  convexity: number;

  @Column({ type: 'decimal', precision: 10, scale: 4, nullable: true })
  modified_duration: number;

  @Column({ type: 'varchar', default: 'active' })
  status: 'active' | 'matured' | 'sold' | 'called' | 'defaulted' | 'expired';

  @Column({ type: 'simple-json', nullable: true })
  credit_ratings: {
    moodys?: string;
    sp?: string;
    fitch?: string;
    internal?: string;
    outlook?: 'positive' | 'stable' | 'negative';
  };

  @Column({ type: 'simple-json', nullable: true })
  risk_metrics: {
    var_1d_95?: number;
    var_10d_95?: number;
    expected_shortfall?: number;
    max_drawdown?: number;
    beta?: number;
    correlation_to_market?: number;
  };

  @Column({ type: 'simple-json', nullable: true })
  accounting: {
    classification: 'htr' | 'hts' | 'fair_value' | 'amortized_cost'; // Held to maturity, Held to sell, etc;
    amortized_cost?: number;
    fair_value?: number;
    unrealized_gain_loss?: number;
    realized_gain_loss?: number;
    accrued_interest?: number;
    last_valuation_date?: string;
  };

  @Column({ type: 'simple-json', nullable: true })
  cash_flows: Array<{
    date: string;
    type: 'coupon' | 'principal' | 'purchase' | 'sale' | 'fee' | 'tax';
    amount: number;
    currency: string;
    status: 'scheduled' | 'received' | 'paid';
  }>;

  @Column({ type: 'simple-json', nullable: true })
  compliance: {
    policy_limits_ok: boolean;
    concentration_ok: boolean;
    credit_quality_ok: boolean;
    maturity_ok: boolean;
    esg_compliant?: boolean;
    exceptions?: string[];
  };

  @Column({ type: 'uuid', nullable: true })
  portfolio_id: string;

  @Column({ type: 'uuid', nullable: true })
  created_by_id: string;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'created_by_id' })
  created_by: User;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}

@Entity('tcm_portfolios')
@Index(['organization_id', 'portfolio_number'], { unique: true })
@Index(['organization_id', 'status'])
export class TCMPortfolio {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organization_id: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ length: 100, unique: true })
  portfolio_number: string;

  @Column({ length: 200 })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ type: 'simple-json', nullable: true })
  investment_policy: {
    objectives: string[];
    risk_tolerance: 'conservative' | 'moderate' | 'aggressive';
    return_target: number;
    benchmark: string;
    constraints: {
      max_single_issuer_pct: number;
      max_sector_pct: number;
      min_credit_rating: string;
      max_duration: number;
      allowed_instruments: InvestmentType[];
      prohibited_instruments: InvestmentType[];
      esg_requirements?: string[];
    };
    rebalancing: {
      frequency: 'monthly' | 'quarterly' | 'semi_annual' | 'annual' | 'threshold';
      threshold_pct?: number;
      bands?: Record<string, { min: number; max: number }>;
    };
  };

  @Column({ type: 'simple-json', nullable: true })
  current_allocation: Record<InvestmentType, number>;

  @Column({ type: 'simple-json', nullable: true })
  target_allocation: Record<InvestmentType, number>;

  @Column({ type: 'decimal', precision: 20, scale: 2, default: 0 })
  total_value: number;

  @Column({ type: 'decimal', precision: 10, scale: 4, nullable: true })
  portfolio_yield: number;

  @Column({ type: 'decimal', precision: 10, scale: 4, nullable: true })
  portfolio_duration: number;

  @Column({ type: 'decimal', precision: 10, scale: 4, nullable: true })
  portfolio_var_1d_95: number;

  @Column({ type: 'varchar', default: 'active' })
  status: 'active' | 'closed' | 'merged' | 'liquidating';

  @Column({ type: 'uuid', nullable: true })
  manager_id: string;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'manager_id' })
  manager: User;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}

@Entity('tcm_hedges')
@Index(['organization_id', 'hedge_number'], { unique: true })
@Index(['organization_id', 'type', 'status'])
@Index(['organization_id', 'maturity_date'])
@Index(['organization_id', 'underlying_exposure_id'])
export class TCMHedge {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organization_id: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ length: 100, unique: true })
  hedge_number: string;

  @Column({
    type: 'simple-enum',
    enum: HedgeType,
  })
  type: HedgeType;

  @Column({ length: 200 })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ type: 'uuid', nullable: true })
  underlying_exposure_id: string;

  @Column({ type: 'simple-json' })
  underlying_exposure: {
    type: 'forecasted_revenue' | 'forecasted_expense' | 'foreign_currency_loan' | 'foreign_currency_receivable' | 'foreign_currency_payable' | 'investment' | 'commodity_purchase' | 'commodity_sale';
    amount: number;
    currency: string;
    start_date: string;
    end_date: string;
    risk_factors: string[];
  };

  @Column({ type: 'simple-json' })
  hedge_instrument: {
    type: HedgeType;
    notional_amount: number;
    currency_pair?: string;
    strike_price?: number;
    forward_rate?: number;
    swap_rate?: number;
    maturity_date: string;
    counterparty: string;
    counterparty_id?: string;
  };

  @Column({ type: 'decimal', precision: 10, scale: 4 })
  hedge_ratio: number;

  @Column({ type: 'decimal', precision: 10, scale: 4, nullable: true })
  effectiveness_ratio: number;

  @Column({ type: 'simple-json', nullable: true })
  accounting: {
    designation: 'fair_value_hedge' | 'cash_flow_hedge' | 'net_investment_hedge';
    hedged_item: string;
    hedging_instrument: string;
    effectiveness_test_method: 'dollar_offset' | 'regression' | 'critical_terms';
    last_tested: string;
    next_test: string;
    cumulative_effectiveness: number;
    ineffectiveness_pnl: number;
  };

  @Column({ type: 'varchar', default: 'active' })
  status: 'active' | 'expired' | 'terminated' | 'de_designated';

  @Column({ nullable: true })
  designated_at: Date;

  @Column({ nullable: true })
  terminated_at: Date;

  @Column({ type: 'uuid', nullable: true })
  created_by_id: string;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'created_by_id' })
  created_by: User;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}

@Entity('tcm_bank_relationships')
@Index(['organization_id', 'bank_name'])
@Index(['organization_id', 'relationship_type'])
export class TCMBankRelationship {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organization_id: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ length: 200 })
  bank_name: string;

  @Column({ length: 100, nullable: true })
  bank_code: string;

  @Column({
    type: 'simple-enum',
    enum: BankRelationshipType,
  })
  relationship_type: BankRelationshipType;

  @Column({ type: 'simple-json', nullable: true })
  contacts: Array<{
    name: string;
    title: string;
    email: string;
    phone: string;
    role: string;
    primary: boolean;
  }>;

  @Column({ type: 'simple-json', nullable: true })
  services: Array<{
    service: string;
    account_manager: string;
    pricing_tier: string;
    volume_commitment?: number;
    sla?: string;
  }>;

  @Column({ type: 'simple-json', nullable: true })
  credit_facilities: Array<{
    facility_type: 'revolving' | 'term_loan' | 'letter_of_credit' | 'guarantee' | 'overdraft' | 'working_capital';
    amount: number;
    currency: string;
    interest_rate: number;
    maturity_date: string;
    covenants: string[];
    utilization: number;
    status: 'active' | 'expired' | 'cancelled';
  }>;

  @Column({ type: 'simple-json', nullable: true })
  fees: Array<{
    service: string;
    fee_structure: string;
    amount: number;
    currency: string;
    frequency: string;
  }>;

  @Column({ type: 'simple-json', nullable: true })
  performance_metrics: {
    service_quality_score: number;
    pricing_competitiveness: number;
    relationship_strength: number;
    innovation_score: number;
    esg_score: number;
    last_review: string;
  };

  @Column({ type: 'varchar', default: 'active' })
  status: 'active' | 'under_review' | 'terminated' | 'dormant';

  @Column({ nullable: true })
  relationship_start_date: Date;

  @Column({ type: 'uuid', nullable: true })
  created_by_id: string;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'created_by_id' })
  created_by: User;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}

@Entity('tcm_risk_limits')
@Index(['organization_id', 'limit_type'])
@Index(['organization_id', 'status'])
export class TCMRiskLimit {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organization_id: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ length: 100 })
  limit_code: string;

  @Column({ length: 200 })
  name: string;

  @Column({
    type: 'simple-enum',
    enum: RiskLimitType,
  })
  limit_type: RiskLimitType;

  @Column({ type: 'simple-json' })
  definition: {
    scope: 'portfolio' | 'account' | 'counterparty' | 'currency' | 'instrument' | 'global';
    filter_criteria: Record<string, any>;
    limit_value: number;
    limit_currency: string;
    measurement_method: 'notional' | 'market_value' | 'var' | 'duration' | 'concentration_pct' | 'custom';
    calculation_frequency: 'real_time' | 'daily' | 'weekly' | 'monthly';
  };

  @Column({ type: 'simple-json', nullable: true })
  thresholds: {
    soft_limit: number;
    hard_limit: number;
    warning_threshold_pct: number;
    escalation_threshold_pct: number;
  };

  @Column({ type: 'simple-json', nullable: true })
  current_utilization: {
    value: number;
    percentage: number;
    as_of: string;
    status: 'within_limit' | 'warning' | 'soft_breach' | 'hard_breach';
  };

  @Column({ type: 'simple-json', nullable: true })
  breach_history: Array<{
    date: string;
    value: number;
    percentage: number;
    severity: 'soft' | 'hard';
    action_taken: string;
    resolved: boolean;
    resolved_at?: string;
  }>;

  @Column({ type: 'varchar', default: 'active' })
  status: 'active' | 'suspended' | 'expired' | 'breached';

  @Column({ nullable: true })
  approved_by_id: string;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'approved_by_id' })
  approved_by: User;

  @Column({ nullable: true })
  approved_at: Date;

  @Column({ nullable: true })
  effective_from: Date;

  @Column({ nullable: true })
  effective_to: Date;

  @Column({ type: 'uuid', nullable: true })
  created_by_id: string;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'created_by_id' })
  created_by: User;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}

@Entity('tcm_liquidity_management')
@Index(['organization_id', 'position_date'])
export class TCMLiquidityManagement {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organization_id: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column()
  position_date: Date;

  @Column({ type: 'simple-json' })
  liquidity_position: {
    high_quality_liquid_assets: number;
    cash_and_equivalents: number;
    marketable_securities: number;
    committed_facilities: number;
    undrawn_facilities: number;
    total_available_liquidity: number;
  };

  @Column({ type: 'simple-json' })
  stress_testing: {
    scenarios: Array<{
      name: string;
      description: string;
      survival_horizon_days: number;
      liquidity_shortfall: number;
      key_assumptions: Record<string, any>;
    }>;
    worst_case_survival_days: number;
    regulatory_horizon_met: boolean;
  };

  @Column({ type: 'simple-json' })
  liquidity_ratios: {
    lcr: number; // Liquidity Coverage Ratio
    nsfr: number; // Net Stable Funding Ratio
    loan_to_deposit: number;
    cash_ratio: number;
    quick_ratio: number;
    current_ratio: number;
  };

  @Column({ type: 'simple-json', nullable: true })
  funding_plan: {
    sources: Array<{
      source: string;
      amount: number;
      currency: string;
      availability: 'immediate' | 'same_day' | 't+1' | 't+2' | 't+5';
      cost_bps: number;
    }>;
    total_funding_capacity: number;
    diversification_score: number;
  };

  @Column({ type: 'simple-json', nullable: true })
  contingency_funding: {
    plan_exists: boolean;
    last_tested: string;
    trigger_events: string[];
    action_items: Array<{ action: string; owner: string; timeline: string }>;
  };

  @CreateDateColumn()
  created_at: Date;
}

@Entity('tcm_regulatory_reporting')
@Index(['organization_id', 'report_type', 'period_end'])
@Index(['organization_id', 'status'])
export class TCMRegulatoryReporting {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organization_id: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ length: 100 })
  report_type: string; // FR2052, FR2420, COREP, FINREP, etc;

  @Column({ length: 200 })
  report_name: string;

  @Column()
  period_start: Date;

  @Column()
  period_end: Date;

  @Column()
  due_date: Date;

  @Column({ type: 'varchar', default: 'draft' })
  status: 'draft' | 'in_review' | 'approved' | 'submitted' | 'accepted' | 'rejected' | 'amended';

  @Column({ type: 'simple-json', nullable: true })
  data: Record<string, any>;

  @Column({ type: 'simple-json', nullable: true })
  validation_results: Array<{
    rule: string;
    status: 'pass' | 'fail' | 'warning';
    message: string;
  }>;

  @Column({ nullable: true })
  submitted_at: Date;

  @Column({ type: 'uuid', nullable: true })
  submitted_by_id: string;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'submitted_by_id' })
  submitted_by: User;

  @Column({ nullable: true })
  accepted_at: Date;

  @Column({ type: 'text', nullable: true })
  regulator_feedback: string;

  @Column({ type: 'uuid', nullable: true })
  created_by_id: string;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'created_by_id' })
  created_by: User;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}