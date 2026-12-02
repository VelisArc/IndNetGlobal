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

/**
 * Cash Flow Forecasting - ML-based cash flow predictions
 */
@Entity('cash_flow_forecasts')
@Index(['organization_id', 'forecast_date'])
@Index(['organization_id', 'forecast_type'])
@Index(['organization_id', 'model_version'])
export class CashFlowForecast {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', length: 100 })
  organization_id: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ type: Date })
  forecast_date: Date;

  @Column({ type: 'varchar', length: 20 })
  forecast_type: 'daily' | 'weekly' | 'monthly' | 'quarterly';

  @Column({ type: 'int' })
  horizon_days: number;

  @Column({ type: 'numeric', precision: 14, scale: 2, default: 0 })
  predicted_inflow: number;

  @Column({ type: 'numeric', precision: 14, scale: 2, default: 0 })
  predicted_outflow: number;

  @Column({ type: 'numeric', precision: 14, scale: 2, default: 0 })
  net_cash_flow: number;

  @Column({ type: 'numeric', precision: 14, scale: 2, default: 0 })
  opening_balance: number;

  @Column({ type: 'numeric', precision: 14, scale: 2, default: 0 })
  predicted_closing_balance: number;

  @Column({ type: 'numeric', precision: 14, scale: 2, default: 0 })
  confidence_interval_lower: number;

  @Column({ type: 'numeric', precision: 14, scale: 2, default: 0 })
  confidence_interval_upper: number;

  @Column({ type: 'numeric', precision: 5, scale: 2, default: 0 })
  confidence_score: number;

  @Column({ type: 'varchar', length: 50 })
  model_version: string;

  @Column({ type: 'simple-json', default: '{}' })
  inflow_breakdown: Record<string, number>;

  @Column({ type: 'simple-json', default: '{}' })
  outflow_breakdown: Record<string, number>;

  @Column({ type: 'simple-json', default: '{}' })
  scenario_analysis: Record<string, {
    inflow: number;
    outflow: number;
    net_flow: number;
    probability: number;
  }>;

  @Column({ type: 'simple-json', default: '{}' })
  key_drivers: Array<{
    driver: string;
    impact: number;
    direction: 'positive' | 'negative';
    confidence: number;
  }>;

  @Column({ type: 'varchar', length: 20, default: 'pending' })
  status: 'pending' | 'validated' | 'rejected' | 'expired';

  @Column({ type: 'numeric', precision: 14, scale: 2, nullable: true })
  actual_inflow: number;

  @Column({ type: 'numeric', precision: 14, scale: 2, nullable: true })
  actual_outflow: number;

  @Column({ type: 'numeric', precision: 14, scale: 2, nullable: true })
  actual_closing_balance: number;

  @Column({ type: 'numeric', precision: 5, scale: 2, nullable: true })
  accuracy_pct: number;

  @Column({ type: 'uuid', nullable: true })
  created_by: string;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'created_by' })
  creator: User;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}

/**
 * Working Capital Optimization - DPO/DSO/DIO optimization
 */
@Entity('working_capital_optimization')
@Index(['organization_id', 'analysis_date'])
export class WorkingCapitalOptimization {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', length: 100 })
  organization_id: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ type: Date })
  analysis_date: Date;

  @Column({ type: 'varchar', length: 30 })
  analysis_period: 'monthly' | 'quarterly' | 'annual';

  // Current Metrics
  @Column({ type: 'simple-json', default: '{}' })
  current_metrics: {
    dpo_days: number; // Days Payable Outstanding
    dso_days: number; // Days Sales Outstanding
    dio_days: number; // Days Inventory Outstanding
    ccc_days: number; // Cash Conversion Cycle
    working_capital: number;
    net_working_capital: number;
    current_ratio: number;
    quick_ratio: number;
    cash_ratio: number;
  };

  // Target Metrics
  @Column({ type: 'simple-json', default: '{}' })
  target_metrics: {
    dpo_target_days: number;
    dso_target_days: number;
    dio_target_days: number;
    ccc_target_days: number;
    working_capital_target: number;
    cash_release_target: number;
  };

  // Benchmarks
  @Column({ type: 'simple-json', default: '{}' })
  benchmarks: {
    industry_dpo: number;
    industry_dso: number;
    industry_dio: number;
    industry_ccc: number;
    best_in_class_dpo: number;
    best_in_class_dso: number;
    best_in_class_dio: number;
    best_in_class_ccc: number;
    percentile_dpo: number;
    percentile_dso: number;
    percentile_dio: number;
    percentile_ccc: number;
  };

  // Gap Analysis
  @Column({ type: 'simple-json', default: '{}' })
  gap_analysis: {
    dpo_gap_days: number;
    dso_gap_days: number;
    dio_gap_days: number;
    ccc_gap_days: number;
    cash_trapped: number;
    improvement_potential: number;
  };

  // Optimization Recommendations
  @Column({ type: 'simple-json', default: '[]' })
  recommendations: Array<{
    id: string;
    category: 'payables' | 'receivables' | 'inventory' | 'financing';
    title: string;
    description: string;
    current_value: number;
    target_value: number;
    cash_impact: number;
    implementation_effort: 'low' | 'medium' | 'high';
    timeline_weeks: number;
    owner: string;
    dependencies: string[];
    risks: string[];
    status: 'identified' | 'analyzing' | 'approved' | 'implementing' | 'implemented' | 'rejected';
  }>;

  // Payables Optimization
  @Column({ type: 'simple-json', default: '{}' })
  payables_optimization: {
    current_dpo: number;
    target_dpo: number;
    supplier_segmentation: Array<{
      segment: string;
      supplier_count: number;
      total_spend: number;
      current_terms: string;
      proposed_terms: string;
      cash_impact: number;
    }>;
    early_payment_discounts: Array<{
      supplier: string;
      discount_pct: number;
      discount_days: number;
      annual_savings: number;
      take_rate: number;
    }>;
    payment_scheduling: {
      optimized_schedule: Array<{ date: string; amount: number; suppliers: string[] }>;
      cash_smoothing_benefit: number;
    };
  };

  // Receivables Optimization
  @Column({ type: 'simple-json', default: '{}' })
  receivables_optimization: {
    current_dso: number;
    target_dso: number;
    customer_segmentation: Array<{
      segment: string;
      customer_count: number;
      total_receivables: number;
      current_terms: string;
      proposed_terms: string;
      collection_strategy: string;
      cash_impact: number;
    }>;
    collection_effectiveness: {
      cei: number; // Collection Effectiveness Index
      dbt: number; // Days Beyond Terms
      promise_to_pay_rate: number;
      dispute_rate: number;
    };
    credit_policy: {
      recommended_changes: string[];
      risk_adjusted_limits: Record<string, number>;
    };
  };

  // Inventory Optimization
  @Column({ type: 'simple-json', default: '{}' })
  inventory_optimization: {
    current_dio: number;
    target_dio: number;
    abc_analysis: {
      a_items: { count: number; value: number; dio: number };
      b_items: { count: number; value: number; dio: number };
      c_items: { count: number; value: number; dio: number };
    };
    slow_moving: Array<{ item: string; value: number; days_since_movement: number; action: string }>;
    excess_stock: Array<{ item: string; value: number; excess_qty: number; action: string }>;
    stockout_risk: Array<{ item: string; current_stock: number; reorder_point: number; risk_level: string }>;
    safety_stock_optimization: {
      current_safety_stock_value: number;
      optimized_safety_stock_value: number;
      service_level_target: number;
      service_level_current: number;
    };
  };

  @CreateDateColumn()
  created_at: Date;
}

/**
 * Payment Scheduling - Optimal payment timing
 */
@Entity('payment_schedules')
@Index(['organization_id', 'scheduled_date'])
@Index(['organization_id', 'status'])
@Index(['organization_id', 'supplier_id'])
export class PaymentSchedule {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', length: 100 })
  organization_id: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ type: 'varchar', length: 100 })
  supplier_id: string;

  @Column({ type: 'varchar', length: 300, nullable: true })
  supplier_name: string;

  @Column({ type: 'varchar', length: 100 })
  invoice_id: string;

  @Column({ type: 'varchar', length: 100 })
  invoice_number: string;

  @Column({ type: Date })
  invoice_date: Date;

  @Column({ type: Date })
  due_date: Date;

  @Column({ type: 'numeric', precision: 14, scale: 2 })
  amount: number;

  @Column({ type: 'varchar', length: 10, default: 'INR' })
  currency: string;

  @Column({ type: Date })
  scheduled_date: Date;

  @Column({ type: 'varchar', length: 30 })
  schedule_type: 'on_time' | 'early_discount' | 'extended' | 'partial' | 'batched';

  @Column({ type: 'simple-json', default: '{}' })
  optimization: {
    original_due_date: Date;
    days_shifted: number;
    discount_captured: number;
    discount_pct: number;
    cash_flow_impact: number;
    reason: string;
  };

  @Column({ type: 'varchar', length: 20, default: 'scheduled' })
  status: 'scheduled' | 'processing' | 'paid' | 'failed' | 'cancelled' | 'rescheduled';

  @Column({ type: 'simple-json', default: '{}' })
  payment_details: {
    method: 'bank_transfer' | 'check' | 'card' | 'upi' | 'other';
    reference: string;
    bank_account_id: string;
    fees: number;
    net_amount: number;
  };

  @Column({ type: Date, nullable: true })
  paid_date: Date;

  @Column({ type: 'uuid', nullable: true })
  created_by: string;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'created_by' })
  creator: User;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}

/**
 * Cash Position - Real-time cash visibility
 */
@Entity('cash_positions')
@Index(['organization_id', 'date'])
@Index(['organization_id', 'account_id'])
export class CashPosition {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', length: 100 })
  organization_id: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ type: Date })
  date: Date;

  @Column({ type: 'varchar', length: 100 })
  account_id: string;

  @Column({ type: 'varchar', length: 200 })
  account_name: string;

  @Column({ type: 'varchar', length: 20 })
  account_type: 'checking' | 'savings' | 'credit' | 'investment' | 'escrow' | 'other';

  @Column({ type: 'varchar', length: 100, nullable: true })
  bank_name: string;

  @Column({ type: 'varchar', length: 10, default: 'INR' })
  currency: string;

  @Column({ type: 'numeric', precision: 14, scale: 2, default: 0 })
  opening_balance: number;

  @Column({ type: 'numeric', precision: 14, scale: 2, default: 0 })
  total_inflows: number;

  @Column({ type: 'numeric', precision: 14, scale: 2, default: 0 })
  total_outflows: number;

  @Column({ type: 'numeric', precision: 14, scale: 2, default: 0 })
  closing_balance: number;

  @Column({ type: 'numeric', precision: 14, scale: 2, default: 0 })
  available_balance: number;

  @Column({ type: 'simple-json', default: '{}' })
  inflow_breakdown: Record<string, number>;

  @Column({ type: 'simple-json', default: '{}' })
  outflow_breakdown: Record<string, number>;

  @Column({ type: 'simple-json', default: '{}' })
  pending_transactions: {
    incoming: Array<{ id: string; amount: number; expected_date: string; source: string }>;
    outgoing: Array<{ id: string; amount: number; expected_date: string; purpose: string }>;
  };

  @Column({ type: 'boolean', default: false })
  is_reconciled: boolean;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}

/**
 * Financing Optimization - Debt/equity optimization
 */
@Entity('financing_optimization')
@Index(['organization_id', 'analysis_date'])
export class FinancingOptimization {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', length: 100 })
  organization_id: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ type: Date })
  analysis_date: Date;

  @Column({ type: 'simple-json', default: '{}' })
  current_debt: {
    total_debt: number;
    short_term_debt: number;
    long_term_debt: number;
    weighted_avg_cost: number;
    weighted_avg_maturity_years: number;
    debt_to_equity: number;
    interest_coverage: number;
    debt_service_coverage: number;
  };

  @Column({ type: 'simple-json', default: '{}' })
  optimization_opportunities: Array<{
    type: 'refinance' | 'restructure' | 'early_repay' | 'new_facility' | 'convert' | 'hedge';
    description: string;
    current_cost: number;
    proposed_cost: number;
    annual_savings: number;
    implementation_cost: number;
    payback_months: number;
    risk_level: 'low' | 'medium' | 'high';
    status: 'identified' | 'analyzing' | 'approved' | 'implementing' | 'implemented' | 'rejected';
  }>;

  @Column({ type: 'simple-json', default: '{}' })
  facility_analysis: Array<{
    facility_id: string;
    facility_type: string;
    lender: string;
    outstanding: number;
    limit: number;
    utilization_pct: number;
    interest_rate: number;
    maturity_date: string;
    covenants: string[];
    cost_of_carry: number;
    optimization_potential: number;
  }>;

  @Column({ type: 'simple-json', default: '{}' })
  hedging_analysis: {
    exposure: number;
    current_hedge_ratio: number;
    recommended_hedge_ratio: number;
    instruments: Array<{ type: string; notional: number; cost: number; effectiveness: number }>;
    var_reduction: number;
  };

  @Column({ type: 'simple-json', default: '{}' })
  liquidity_buffer: {
    current_buffer_days: number;
    target_buffer_days: number;
    buffer_composition: Record<string, number>;
    stress_test_results: Array<{ scenario: string; survival_days: number; shortfall: number }>;
  };

  @CreateDateColumn()
  created_at: Date;
}

/**
 * Cash Flow Scenarios - What-if analysis
 */
@Entity('cash_flow_scenarios')
@Index(['organization_id', 'scenario_name'])
@Index(['organization_id', 'created_at'])
export class CashFlowScenario {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', length: 100 })
  organization_id: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ type: 'varchar', length: 200 })
  scenario_name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ type: 'varchar', length: 30 })
  scenario_type: 'base' | 'optimistic' | 'pessimistic' | 'stress_test' | 'custom';

  @Column({ type: 'simple-json', default: '{}' })
  assumptions: {
    revenue_growth: number;
    expense_growth: number;
    dpo_change: number;
    dso_change: number;
    dio_change: number;
    capex_plan: number;
    debt_repayment: number;
    new_financing: number;
    fx_impact: number;
    seasonality: Record<string, number>;
  };

  @Column({ type: 'simple-json', default: '[]' })
  projections: Array<{
    period: string;
    opening_balance: number;
    operating_inflow: number;
    operating_outflow: number;
    investing_flow: number;
    financing_flow: number;
    net_flow: number;
    closing_balance: number;
    minimum_balance: number;
    covenant_risk: boolean;
  }>;

  @Column({ type: 'simple-json', default: '{}' })
  key_metrics: {
    min_cash_balance: number;
    max_cash_balance: number;
    avg_cash_balance: number;
    cash_burn_rate: number;
    runway_months: number;
    covenant_breach_probability: number;
    liquidity_stress_events: number;
  };

  @Column({ type: 'boolean', default: false })
  is_active: boolean;

  @Column({ type: 'uuid', nullable: true })
  created_by: string;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'created_by' })
  creator: User;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}

export * from './cash-flow-optimization.entity';
