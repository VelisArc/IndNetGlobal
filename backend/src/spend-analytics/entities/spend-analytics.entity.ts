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
  Unique,
} from 'typeorm';
import { Organization } from '../../iam/entities/organization.entity';
import { User } from '../../iam/entities/user.entity';

/**
 * Spend Cube - Multi-dimensional spend analysis
 */
@Entity('spend_cube')
@Index(['organization_id', 'period'])
@Index(['organization_id', 'category_id'])
@Index(['organization_id', 'supplier_id'])
@Index(['organization_id', 'business_unit_id'])
export class SpendCube {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', length: 100 })
  organization_id: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ type: 'varchar', length: 20 })
  period: string; // YYYY-MM or YYYY-QN or YYYY

  @Column({ type: 'varchar', length: 100, nullable: true })
  category_id: string;

  @Column({ type: 'varchar', length: 200, nullable: true })
  category_name: string;

  @Column({ type: 'varchar', length: 100, nullable: true })
  subcategory_id: string;

  @Column({ type: 'varchar', length: 200, nullable: true })
  subcategory_name: string;

  @Column({ type: 'varchar', length: 100, nullable: true })
  supplier_id: string;

  @Column({ type: 'varchar', length: 300, nullable: true })
  supplier_name: string;

  @Column({ type: 'varchar', length: 100, nullable: true })
  business_unit_id: string;

  @Column({ type: 'varchar', length: 200, nullable: true })
  business_unit_name: string;

  @Column({ type: 'varchar', length: 100, nullable: true })
  region_id: string;

  @Column({ type: 'varchar', length: 200, nullable: true })
  region_name: string;

  @Column({ type: 'numeric', precision: 14, scale: 2, default: 0 })
  spend_amount: number;

  @Column({ type: 'numeric', precision: 14, scale: 2, default: 0 })
  spend_amount_local: number;

  @Column({ type: 'varchar', length: 10, default: 'INR' })
  currency: string;

  @Column({ type: 'numeric', precision: 10, scale: 4, default: 1 })
  exchange_rate: number;

  @Column({ type: 'int', default: 0 })
  transaction_count: number;

  @Column({ type: 'int', default: 0 })
  po_count: number;

  @Column({ type: 'int', default: 0 })
  invoice_count: number;

  @Column({ type: 'numeric', precision: 5, scale: 2, default: 0 })
  contract_coverage_pct: number;

  @Column({ type: 'numeric', precision: 5, scale: 2, default: 0 })
  maverick_spend_pct: number;

  @Column({ type: 'simple-json', default: '{}' })
  metadata: Record<string, any>;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}

/**
 * Category Strategy - Strategic category management
 */
@Entity('spend_category_strategies')
@Index(['organization_id', 'category_id'])
@Index(['organization_id', 'status'])
export class CategoryStrategy {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', length: 100 })
  organization_id: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ type: 'varchar', length: 100 })
  category_id: string;

  @Column({ type: 'varchar', length: 200 })
  category_name: string;

  @Column({ type: 'varchar', length: 100, nullable: true })
  parent_category_id: string;

  @Column({ type: 'varchar', length: 30, default: 'draft' })
  status: 'draft' | 'active' | 'under_review' | 'archived';

  @Column({ type: 'varchar', length: 20, default: 'standard' })
  strategy_type: 'leverage' | 'strategic' | 'bottleneck' | 'routine' | 'critical';

  // Kraljic Matrix Position
  @Column({ type: 'numeric', precision: 5, scale: 2, default: 50 })
  supply_risk_score: number; // 0-100

  @Column({ type: 'numeric', precision: 5, scale: 2, default: 50 })
  profit_impact_score: number; // 0-100

  @Column({ type: 'simple-json', default: '{}' })
  kraljic_position: {
    quadrant: 'leverage' | 'strategic' | 'bottleneck' | 'routine';
    x_position: number; // Profit impact
    y_position: number; // Supply risk
  };

  // Spend Analysis
  @Column({ type: 'numeric', precision: 14, scale: 2, default: 0 })
  annual_spend: number;

  @Column({ type: 'numeric', precision: 5, scale: 2, default: 0 })
  spend_growth_rate: number;

  @Column({ type: 'int', default: 0 })
  supplier_count: number;

  @Column({ type: 'numeric', precision: 5, scale: 2, default: 0 })
  contract_coverage: number;

  @Column({ type: 'numeric', precision: 5, scale: 2, default: 0 })
  maverick_spend_pct: number;

  @Column({ type: 'simple-json', default: '{}' })
  spend_by_supplier: Record<string, number>;

  @Column({ type: 'simple-json', default: '{}' })
  spend_by_region: Record<string, number>;

  @Column({ type: 'simple-json', default: '{}' })
  spend_by_business_unit: Record<string, number>;

  // Supplier Base Analysis
  @Column({ type: 'simple-json', default: '{}' })
  supplier_base: {
    total: number;
    strategic: number;
    preferred: number;
    standard: number;
    transactional: number;
    phase_out: number;
    top_10_concentration: number;
    hhi_index: number; // Herfindahl-Hirschman Index
  };

  // Strategy Definition
  @Column({ type: 'simple-json', default: '{}' })
  strategy: {
    objectives: string[];
    approach: 'consolidate' | 'diversify' | 'develop' | 'substitute' | 'insource' | 'outsource' | 'partner';
    key_initiatives: Array<{
      id: string;
      name: string;
      description: string;
      priority: 'high' | 'medium' | 'low';
      timeline: string;
      owner: string;
      status: 'not_started' | 'in_progress' | 'completed' | 'on_hold';
      savings_target: number;
      savings_achieved: number;
    }>;
    supplier_rationalization: {
      target_supplier_count: number;
      suppliers_to_consolidate: string[];
      suppliers_to_develop: string[];
      suppliers_to_exit: string[];
    };
    risk_mitigation: Array<{
      risk: string;
      mitigation: string;
      owner: string;
      status: 'planned' | 'in_progress' | 'completed';
    }>;
    innovation_opportunities: string[];
    sustainability_goals: string[];
  };

  // Targets & KPIs
  @Column({ type: 'simple-json', default: '{}' })
  targets: {
    savings_target_pct: number;
    savings_target_amount: number;
    contract_coverage_target: number;
    maverick_reduction_target: number;
    supplier_count_target: number;
    diversity_spend_target: number;
    sustainability_target: number;
  };

  @Column({ type: 'simple-json', default: '{}' })
  kpis: {
    current_savings_pct: number;
    current_contract_coverage: number;
    current_maverick_pct: number;
    current_supplier_count: number;
    diversity_spend_pct: number;
    sustainability_score: number;
  };

  // Governance
  @Column({ type: 'uuid', nullable: true })
  category_manager_id: string;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'category_manager_id' })
  categoryManager: User;

  @Column({ type: 'uuid', nullable: true })
  executive_sponsor_id: string;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'executive_sponsor_id' })
  executiveSponsor: User;

  @Column({ type: 'simple-json', default: '[]' })
  steering_committee: Array<{ user_id: string; role: string }>;

  @Column({ type: Date, nullable: true })
  last_reviewed_at: Date;

  @Column({ type: Date, nullable: true })
  next_review_due: Date;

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
 * Savings Tracking - Track realized and pipeline savings
 */
@Entity('savings_tracking')
@Index(['organization_id', 'status'])
@Index(['organization_id', 'category_id'])
@Index(['organization_id', 'fiscal_year'])
@Index(['organization_id', 'initiative_id'])
export class SavingsTracking {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', length: 100 })
  organization_id: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ type: 'varchar', length: 100 })
  initiative_id: string; // Reference to category strategy initiative

  @Column({ type: 'varchar', length: 100, nullable: true })
  category_id: string;

  @Column({ type: 'varchar', length: 200, nullable: true })
  category_name: string;

  @Column({ type: 'varchar', length: 30 })
  fiscal_year: string; // e.g., 'FY2024'

  @Column({ type: 'varchar', length: 20 })
  quarter: 'Q1' | 'Q2' | 'Q3' | 'Q4' | 'FY';

  @Column({ type: 'varchar', length: 50 })
  savings_type: 'price_reduction' | 'volume_consolidation' | 'spec_optimization' | 'payment_terms' | 'demand_management' | 'supplier_rationalization' | 'contract_restructuring' | 'maverick_control' | 'currency' | 'other';

  @Column({ type: 'varchar', length: 300 })
  title: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ type: 'numeric', precision: 14, scale: 2, default: 0 })
  baseline_spend: number;

  @Column({ type: 'numeric', precision: 14, scale: 2, default: 0 })
  target_savings: number;

  @Column({ type: 'numeric', precision: 14, scale: 2, default: 0 })
  validated_savings: number;

  @Column({ type: 'numeric', precision: 14, scale: 2, default: 0 })
  approved_savings: number;

  @Column({ type: 'numeric', precision: 14, scale: 2, default: 0 })
  implemented_savings: number;

  @Column({ type: 'numeric', precision: 14, scale: 2, default: 0 })
  realized_savings: number;

  @Column({ type: 'varchar', length: 30, default: 'identified' })
  status: 'identified' | 'analyzing' | 'validated' | 'approved' | 'implementing' | 'implemented' | 'realized' | 'rejected' | 'deferred';

  @Column({ type: 'simple-json', default: '{}' })
  validation: {
    finance_validated: boolean;
    finance_validated_by: string;
    finance_validated_at: string;
    procurement_validated: boolean;
    procurement_validated_by: string;
    procurement_validated_at: string;
    stakeholder_feedback: Array<{ role: string; feedback: string; sentiment: 'positive' | 'neutral' | 'negative' }>;
    methodology: string;
    assumptions: string[];
    confidence_level: number;
  };

  @Column({ type: 'simple-json', default: '{}' })
  implementation: {
    phases: Array<{
      phase: number;
      name: string;
      start_date: string;
      end_date: string;
      status: 'not_started' | 'in_progress' | 'completed' | 'delayed';
      deliverables: string[];
      owner: string;
    }>;
    current_phase: number;
    timeline_weeks: number;
    elapsed_weeks: number;
    risks: string[];
    dependencies: string[];
  };

  @Column({ type: 'simple-json', default: '{}' })
  tracking: {
    monthly_targets: Record<string, number>; // YYYY-MM -> target
    monthly_actuals: Record<string, number>; // YYYY-MM -> actual
    ytd_target: number;
    ytd_actual: number;
    variance: number;
    variance_pct: number;
  };

  @Column({ type: 'uuid', nullable: true })
  owner_id: string;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'owner_id' })
  owner: User;

  @Column({ type: 'uuid', nullable: true })
  created_by: string;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'created_by' })
  creator: User;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;

  @Column({ type: Date, nullable: true })
  implemented_at: Date;

  @Column({ type: Date, nullable: true })
  realized_at: Date;
}

/**
 * Maverick Spend Detection
 */
@Entity('maverick_spend_detection')
@Index(['organization_id', 'status'])
@Index(['organization_id', 'supplier_id'])
@Index(['organization_id', 'category_id'])
@Index(['organization_id', 'detected_at'])
export class MaverickSpendDetection {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', length: 100 })
  organization_id: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ type: 'varchar', length: 100, nullable: true })
  po_id: string;

  @Column({ type: 'varchar', length: 100, nullable: true })
  invoice_id: string;

  @Column({ type: 'varchar', length: 100, nullable: true })
  supplier_id: string;

  @Column({ type: 'varchar', length: 300, nullable: true })
  supplier_name: string;

  @Column({ type: 'varchar', length: 100, nullable: true })
  category_id: string;

  @Column({ type: 'varchar', length: 200, nullable: true })
  category_name: string;

  @Column({ type: 'varchar', length: 100, nullable: true })
  business_unit_id: string;

  @Column({ type: 'varchar', length: 200, nullable: true })
  requester_id: string;

  @Column({ type: 'varchar', length: 200, nullable: true })
  requester_name: string;

  @Column({ type: 'numeric', precision: 14, scale: 2, default: 0 })
  spend_amount: number;

  @Column({ type: 'varchar', length: 10, default: 'INR' })
  currency: string;

  @Column({ type: 'varchar', length: 50 })
  detection_type: 'no_contract' | 'off_contract' | 'unauthorized_supplier' | 'price_variance' | 'quantity_variance' | 'unapproved_category' | 'split_po' | 'after_hours';

  @Column({ type: 'varchar', length: 20, default: 'detected' })
  status: 'detected' | 'investigating' | 'justified' | 'approved' | 'rejected' | 'resolved';

  @Column({ type: 'simple-json', default: '{}' })
  detection_details: {
    rule_triggered: string;
    expected_contract_id: string;
    expected_price: number;
    actual_price: number;
    price_variance_pct: number;
    contract_price: number;
    quantity_ordered: number;
    quantity_contracted: number;
    category_requires_approval: boolean;
    approval_workflow_bypassed: boolean;
  };

  @Column({ type: 'simple-json', default: '{}' })
  investigation: {
    investigated_by: string;
    investigated_at: string;
    justification: string;
    root_cause: string;
    corrective_action: string;
    preventative_measure: string;
  };

  @Column({ type: 'simple-json', default: '{}' })
  resolution: {
    resolved_by: string;
    resolved_at: string;
    action_taken: 'contract_created' | 'supplier_added' | 'price_corrected' | 'po_cancelled' | 'retroactive_approval' | 'process_improvement' | 'training' | 'other';
    savings_recovered: number;
    policy_updated: boolean;
  };

  @Column({ type: 'uuid', nullable: true })
  detected_by: string;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'detected_by' })
  detector: User;

  @CreateDateColumn()
  detected_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}

/**
 * Spend Forecasting - Predictive spend analytics
 */
@Entity('spend_forecasts')
@Index(['organization_id', 'forecast_period'])
@Index(['organization_id', 'category_id'])
@Index(['organization_id', 'model_version'])
export class SpendForecast {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', length: 100 })
  organization_id: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ type: 'varchar', length: 20 })
  forecast_period: string; // YYYY-MM

  @Column({ type: 'varchar', length: 50 })
  forecast_type: 'monthly' | 'quarterly' | 'yearly';

  @Column({ type: 'varchar', length: 100, nullable: true })
  category_id: string;

  @Column({ type: 'varchar', length: 200, nullable: true })
  category_name: string;

  @Column({ type: 'varchar', length: 100, nullable: true })
  supplier_id: string;

  @Column({ type: 'numeric', precision: 14, scale: 2, default: 0 })
  predicted_spend: number;

  @Column({ type: 'numeric', precision: 14, scale: 2, default: 0 })
  confidence_interval_lower: number;

  @Column({ type: 'numeric', precision: 14, scale: 2, default: 0 })
  confidence_interval_upper: number;

  @Column({ type: 'numeric', precision: 5, scale: 2, default: 0 })
  confidence_score: number; // 0-100

  @Column({ type: 'varchar', length: 50 })
  model_version: string;

  @Column({ type: 'simple-json', default: '{}' })
  model_features: Record<string, any>;

  @Column({ type: 'simple-json', default: '{}' })
  feature_importance: Record<string, number>;

  @Column({ type: 'simple-json', default: '{}' })
  scenario_analysis: Record<string, any>;

  @Column({ type: 'varchar', length: 20, default: 'pending' })
  status: 'pending' | 'validated' | 'rejected' | 'expired';

  @Column({ type: 'numeric', precision: 14, scale: 2, nullable: true })
  actual_spend: number;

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
 * Supplier Spend Concentration Analysis
 */
@Entity('supplier_concentration_analysis')
@Index(['organization_id', 'analysis_date'])
export class SupplierConcentrationAnalysis {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', length: 100 })
  organization_id: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ type: Date })
  analysis_date: Date;

  @Column({ type: 'varchar', length: 100, nullable: true })
  category_id: string;

  @Column({ type: 'simple-json', default: '{}' })
  overall_metrics: {
    total_suppliers: number;
    total_spend: number;
    top_1_supplier_pct: number;
    top_5_supplier_pct: number;
    top_10_supplier_pct: number;
    top_20_supplier_pct: number;
    hhi_index: number;
    gini_coefficient: number;
    concentration_risk: 'low' | 'medium' | 'high' | 'critical';
  };

  @Column({ type: 'simple-json', default: '{}' })
  by_category: Record<string, {
    suppliers: number;
    spend: number;
    top_5_pct: number;
    hhi: number;
    risk_level: 'low' | 'medium' | 'high' | 'critical';
  }>;

  @Column({ type: 'simple-json', default: '[]' })
  critical_dependencies: Array<{
    supplier_id: string;
    supplier_name: string;
    category: string;
    spend: number;
    spend_pct_of_category: number;
    spend_pct_of_total: number;
    alternative_suppliers: number;
    risk_score: number;
  }>;

  @Column({ type: 'simple-json', default: '[]' })
  diversification_opportunities: Array<{
    category: string;
    current_supplier_count: number;
    recommended_supplier_count: number;
    potential_savings: number;
    effort_level: 'low' | 'medium' | 'high';
  }>;

  @CreateDateColumn()
  created_at: Date;
}

/**
 * Category Taxonomy - Hierarchical category structure
 */
@Entity('category_taxonomy')
@Index(['organization_id', 'parent_id'])
@Index(['organization_id', 'level'])
@Unique(['organization_id', 'code'])
export class CategoryTaxonomy {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', length: 100 })
  organization_id: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ type: 'varchar', length: 50 })
  code: string;

  @Column({ type: 'varchar', length: 200 })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ type: 'varchar', length: 100, nullable: true })
  parent_id: string;

  @ManyToOne(() => CategoryTaxonomy)
  @JoinColumn({ name: 'parent_id' })
  parent: CategoryTaxonomy;

  @Column({ type: 'int', default: 0 })
  level: number; // 0 = root, 1 = category, 2 = subcategory, etc;

  @Column({ type: 'int', default: 0 })
  sort_order: number;

  @Column({ type: 'boolean', default: true })
  is_active: boolean;

  @Column({ type: 'boolean', default: false })
  is_leaf: boolean;

  @Column({ type: 'simple-json', default: '{}' })
  attributes: {
    unspsc_code: string;
    gpc_code: string;
    custom_fields: Record<string, any>;
  };

  @Column({ type: 'simple-json', default: '{}' })
  sourcing_strategy: {
    preferred_approach: string;
    typical_contract_type: string;
    risk_factors: string[];
    sustainability_requirements: string[];
  };

  @Column({ type: 'uuid', nullable: true })
  category_manager_id: string;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'category_manager_id' })
  categoryManager: User;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}

export * from './spend-analytics.entity';
