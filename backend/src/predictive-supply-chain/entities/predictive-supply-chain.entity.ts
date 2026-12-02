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
  OneToOne,
} from 'typeorm';
import { Organization } from '../../iam/entities/organization.entity';
import { User } from '../../iam/entities/user.entity';
import { Product } from '../../catalog/entities/product.entity';
import { SupplierProfile } from '../../public-profile/entities/supplier-profile.entity';

export enum ForecastModelType {
  ARIMA = 'arima',
  SARIMA = 'sarima',
  PROPHET = 'prophet',
  ETS = 'ets',
  HOLT_WINTERS = 'holt_winters',
  LINEAR_REGRESSION = 'linear_regression',
  RANDOM_FOREST = 'random_forest',
  XGBOOST = 'xgboost',
  LIGHTGBM = 'lightgbm',
  LSTM = 'lstm',
  GRU = 'gru',
  TRANSFORMER = 'transformer',
  ENSEMBLE = 'ensemble',
  CUSTOM = 'custom',
}

export enum ForecastFrequency {
  HOURLY = 'hourly',
  DAILY = 'daily',
  WEEKLY = 'weekly',
  MONTHLY = 'monthly',
  QUARTERLY = 'quarterly',
  YEARLY = 'yearly',
}

export enum ForecastStatus {
  DRAFT = 'draft',
  TRAINING = 'training',
  VALIDATING = 'validating',
  ACTIVE = 'active',
  ARCHIVED = 'archived',
  FAILED = 'failed',
}

export enum ScenarioType {
  BASELINE = 'baseline',
  OPTIMISTIC = 'optimistic',
  PESSIMISTIC = 'pessimistic',
  STRESS_TEST = 'stress_test',
  WHAT_IF = 'what_if',
  MONTE_CARLO = 'monte_carlo',
  SEASONAL_ADJUSTMENT = 'seasonal_adjustment',
  PROMOTION_IMPACT = 'promotion_impact',
  NEW_PRODUCT_LAUNCH = 'new_product_launch',
  SUPPLY_DISRUPTION = 'supply_disruption',
  DEMAND_SURGE = 'demand_surge',
  ECONOMIC_SHOCK = 'economic_shock',
}

export enum InventoryPolicyType {
  FIXED_ORDER_QUANTITY = 'fixed_order_quantity',
  FIXED_TIME_PERIOD = 'fixed_time_period',
  MIN_MAX = 'min_max',
  BASE_STOCK = 'base_stock',
  S_S_POLICY = 's_s_policy',
  R_Q_POLICY = 'r_q_policy',
  DDMRP = 'ddmrp',
  CUSTOM = 'custom',
}

export enum ReplenishmentTriggerType {
  REORDER_POINT = 'reorder_point',
  TIME_BASED = 'time_based',
  DEMAND_BASED = 'demand_based',
  FORECAST_BASED = 'forecast_based',
  DDMRP_BUFFER = 'ddmrp_buffer',
  KANBAN = 'kanban',
  VMI = 'vmi',
  CONSIGNMENT = 'consignment',
}

export enum NetworkOptimizationObjective {
  MINIMIZE_COST = 'minimize_cost',
  MINIMIZE_TIME = 'minimize_time',
  MINIMIZE_CARBON = 'minimize_carbon',
  MAXIMIZE_SERVICE_LEVEL = 'maximize_service_level',
  MAXIMIZE_UTILIZATION = 'maximize_utilization',
  BALANCED = 'balanced',
  CUSTOM = 'custom',
}

export enum DisruptionType {
  SUPPLIER_FAILURE = 'supplier_failure',
  TRANSPORT_DELAY = 'transport_delay',
  NATURAL_DISASTER = 'natural_disaster',
  GEOPOLITICAL = 'geopolitical',
  PANDEMIC = 'pandemic',
  CYBER_ATTACK = 'cyber_attack',
  QUALITY_ISSUE = 'quality_issue',
  REGULATORY_CHANGE = 'regulatory_change',
  DEMAND_SPIKE = 'demand_spike',
  CAPACITY_CONSTRAINT = 'capacity_constraint',
  FINANCIAL_DISTRESS = 'financial_distress',
  LABOR_DISPUTE = 'labor_dispute',
}

export enum RiskLevel {
  VERY_LOW = 'very_low',
  LOW = 'low',
  MEDIUM = 'medium',
  HIGH = 'high',
  VERY_HIGH = 'very_high',
  CRITICAL = 'critical',
}

@Entity('demand_forecasts')
@Index(['organization_id', 'product_id'])
@Index(['organization_id', 'model_id'])
@Index(['organization_id', 'status'])
@Index(['forecast_date'])
export class DemandForecast {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organization_id: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ type: 'uuid', nullable: true })
  product_id: string;

  @ManyToOne(() => Product)
  @JoinColumn({ name: 'product_id' })
  product: Product;

  @Column({ type: 'uuid', nullable: true })
  category_id: string;

  @Column({ type: 'uuid', nullable: true })
  location_id: string;

  @Column({ type: 'uuid', nullable: true })
  customer_id: string;

  @Column({ type: 'uuid', nullable: true })
  model_id: string;

  @ManyToOne(() => ForecastModel)
  @JoinColumn({ name: 'model_id' })
  model: ForecastModel;

  @Column()
  forecast_date: Date;

  @Column({ type: 'decimal', precision: 15, scale: 3 })
  predicted_quantity: number;

  @Column({ type: 'decimal', precision: 15, scale: 3, nullable: true })
  lower_bound: number;

  @Column({ type: 'decimal', precision: 15, scale: 3, nullable: true })
  upper_bound: number;

  @Column({ type: 'decimal', precision: 5, scale: 2, nullable: true })
  confidence_level: number;

  @Column({ type: 'simple-json', nullable: true })
  prediction_intervals: Array<{
    level: number;
    lower: number;
    upper: number;
  }>;

  @Column({ type: 'simple-json', nullable: true })
  components: {
    trend?: number;
    seasonal?: number;
    cyclical?: number;
    irregular?: number;
    holiday_effect?: number;
    promotion_effect?: number;
    external_factors?: Record<string, number>;
  };

  @Column({ type: 'simple-json', nullable: true })
  actuals: {
    actual_quantity?: number;
    variance?: number;
    variance_percentage?: number;
    absolute_error?: number;
    squared_error?: number;
  };

  @Column({ type: 'simple-json', nullable: true })
  features: Record<string, any>;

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

@Entity('forecast_models')
@Index(['organization_id', 'name', 'version'], { unique: true })
@Index(['organization_id', 'model_type'])
@Index(['organization_id', 'status'])
export class ForecastModel {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organization_id: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ length: 200 })
  name: string;

  @Column({ length: 50 })
  version: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({
    type: 'simple-enum',
    enum: ForecastModelType,
  })
  model_type: ForecastModelType;

  @Column({ type: 'simple-json', nullable: true })
  framework: {
    name: string;
    version: string;
    language: 'python' | 'r' | 'julia' | 'javascript' | 'custom';
  };

  @Column({ type: 'simple-json' })
  hyperparameters: Record<string, any>;

  @Column({ type: 'simple-json', nullable: true })
  training_config: {
    features: string[];
    target: string;
    lookback_window: number;
    forecast_horizon: number;
    frequency: ForecastFrequency;
    train_split: number;
    validation_split: number;
    test_split: number;
    cross_validation: {
      enabled: boolean;
      folds: number;
      strategy: 'time_series' | 'blocked' | 'rolling';
    };
    preprocessing: Array<{
      step: string;
      config: Record<string, any>;
    }>;
  };

  @Column({
    type: 'simple-enum',
    enum: ForecastStatus,
    default: ForecastStatus.DRAFT,
  })
  status: ForecastStatus;

  @Column({ type: 'simple-json', nullable: true })
  performance_metrics: {
    train: Record<string, number>;
    validation: Record<string, number>;
    test: Record<string, number>;
    backtest: Record<string, number>;
  };

  @Column({ type: 'simple-json', nullable: true })
  feature_importance: Record<string, number>;

  @Column({ type: 'simple-json', nullable: true })
  model_artifact: {
    storage_path: string;
    format: 'pickle' | 'joblib' | 'onnx' | 'saved_model' | 'pt' | 'h5' | 'pmml' | 'custom';
    size_bytes: number;
    checksum: string;
    metadata?: Record<string, any>;
  };

  @Column({ type: 'simple-json', nullable: true })
  drift_config: {
    enabled: boolean;
    detection_method: 'psi' | 'ks' | 'chi_square' | 'js_divergence' | 'wasserstein' | 'custom';
    threshold: number;
    reference_window_days: number;
    check_frequency_hours: number;
    features_to_monitor: string[];
    alert_channels: string[];
  };

  @Column({ type: 'simple-json', nullable: true })
  explainability: {
    shap_values?: any;
    lime_explanations?: any;
    partial_dependence?: any;
    feature_interactions?: any;
  };

  @Column({ nullable: true })
  last_trained_at: Date;

  @Column({ type: 'int', default: 0 })
  training_duration_seconds: number;

  @Column({ type: 'simple-json', nullable: true })
  training_history: Array<{
    epoch: number;
    metrics: Record<string, number>;
    timestamp: string;
  }>;

  @Column({ type: 'uuid', nullable: true })
  trained_by_id: string;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'trained_by_id' })
  trained_by: User;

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

@Entity('forecast_scenarios')
@Index(['organization_id', 'model_id'])
@Index(['organization_id', 'scenario_type'])
@Index(['organization_id', 'status'])
export class ForecastScenario {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organization_id: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ type: 'uuid' })
  model_id: string;

  @ManyToOne(() => ForecastModel)
  @JoinColumn({ name: 'model_id' })
  model: ForecastModel;

  @Column({ length: 200 })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({
    type: 'simple-enum',
    enum: ScenarioType,
  })
  scenario_type: ScenarioType;

  @Column({ type: 'simple-json' })
  parameters: Record<string, any>;

  @Column({ type: 'simple-json', nullable: true })
  assumptions: Array<{
    factor: string;
    value: any;
    confidence: number;
    source: string;
  }>;

  @Column({ type: 'simple-json', nullable: true })
  simulation_config: {
    method: 'deterministic' | 'monte_carlo' | 'bootstrap' | 'bayesian';
    iterations?: number;
    random_seed?: number;
    confidence_levels?: number[];
  };

  @Column({ type: 'simple-json', nullable: true })
  results: {
    forecasts: Array<{
      date: Date;
      predicted_quantity: number;
      lower_bound?: number;
      upper_bound?: number;
      product_id?: string;
      location_id?: string;
    }>;
    summary_statistics: {
      total_demand: number;
      avg_daily_demand: number;
      peak_demand: number;
      peak_date: Date;
      cv: number;
      seasonality_strength: number;
      trend_strength: number;
    };
    risk_metrics: {
      var_95?: number;
      var_99?: number;
      cvar_95?: number;
      max_drawdown?: number;
      probability_of_stockout?: number;
      expected_shortage?: number;
    };
  };

  @Column({ type: 'varchar', default: 'draft' })
  status: 'draft' | 'running' | 'completed' | 'failed';

  @Column({ type: 'uuid', nullable: true })
  created_by_id: string;
  @ManyToOne(() => User)
  @JoinColumn({ name: 'created_by_id' })
  created_by: User;
  @CreateDateColumn()
  created_at: Date;
  @UpdateDateColumn()
  updated_at: Date;
  @Column({ nullable: true })
  completed_at: Date;
}

@Entity('inventory_optimization')
@Index(['organization_id', 'product_id'])
@Index(['organization_id', 'location_id'])
@Index(['organization_id', 'policy_type'])
export class InventoryOptimization {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organization_id: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ type: 'uuid' })
  product_id: string;

  @ManyToOne(() => Product)
  @JoinColumn({ name: 'product_id' })
  product: Product;

  @Column({ type: 'uuid', nullable: true })
  location_id: string;

  @Column({ type: 'uuid', nullable: true })
  supplier_id: string;

  @ManyToOne(() => SupplierProfile)
  @JoinColumn({ name: 'supplier_id' })
  supplier: SupplierProfile;

  @Column({
    type: 'simple-enum',
    enum: InventoryPolicyType,
  })
  policy_type: InventoryPolicyType;

  @Column({ type: 'simple-json' })
  policy_parameters: {
    reorder_point?: number;
    order_quantity?: number;
    min_level?: number;
    max_level?: number;
    base_stock_level?: number;
    review_period_days?: number;
    lead_time_days: number;
    lead_time_std_dev?: number;
    service_level_target: number;
    safety_stock?: number;
    ddmrp_buffer_profile?: {
      green_zone: number;
      yellow_zone: number;
      red_zone: number;
      red_base: number;
    };
  };

  @Column({ type: 'simple-json' })
  cost_parameters: {
    holding_cost_per_unit_per_year: number;
    ordering_cost_per_order: number;
    shortage_cost_per_unit: number;
    unit_cost: number;
    discount_schedule?: Array<{ min_qty: number; discount_pct: number }>;
  };

  @Column({ type: 'simple-json' })
  demand_parameters: {
    avg_daily_demand: number;
    demand_std_dev: number;
    demand_distribution: 'normal' | 'lognormal' | 'poisson' | 'negative_binomial' | 'gamma' | 'empirical';
    seasonality_factors?: Record<string, number>;
    trend_factor?: number;
    cv: number;
  };

  @Column({ type: 'simple-json', nullable: true })
  optimization_results: {
    optimal_reorder_point: number;
    optimal_order_quantity: number;
    optimal_min_level: number;
    optimal_max_level: number;
    optimal_base_stock: number;
    expected_annual_cost: number;
    holding_cost: number;
    ordering_cost: number;
    shortage_cost: number;
    total_cost: number;
    service_level_achieved: number;
    fill_rate: number;
    inventory_turns: number;
    avg_inventory_level: number;
    max_inventory_level: number;
    order_frequency_per_year: number;
  };

  @Column({ type: 'simple-json', nullable: true })
  sensitivity_analysis: Array<{
    parameter: string;
    base_value: number;
    tested_values: number[];
    cost_impact: number[];
    service_level_impact: number[];
  }>;

  @Column({ type: 'simple-json', nullable: true })
  simulation_results: {
    method: 'monte_carlo' | 'discrete_event' | 'analytical';
    iterations: number;
    service_level_distribution: Record<string, number>;
    cost_distribution: Record<string, number>;
    stockout_frequency: number;
    avg_backorder_duration: number;
  };

  @Column({ type: 'varchar', default: 'draft' })
  status: 'draft' | 'optimized' | 'validated' | 'implemented' | 'archived';

  @Column({ type: 'uuid', nullable: true })
  created_by_id: string;
  @ManyToOne(() => User)
  @JoinColumn({ name: 'created_by_id' })
  created_by: User;
  @CreateDateColumn()
  created_at: Date;
  @UpdateDateColumn()
  updated_at: Date;
  @Column({ nullable: true })
  implemented_at: Date;
}

@Entity('replenishment_plans')
@Index(['organization_id', 'product_id'])
@Index(['organization_id', 'location_id'])
@Index(['organization_id', 'status'])
@Index(['trigger_date'])
export class ReplenishmentPlan {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organization_id: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ type: 'uuid' })
  product_id: string;

  @ManyToOne(() => Product)
  @JoinColumn({ name: 'product_id' })
  product: Product;

  @Column({ type: 'uuid', nullable: true })
  location_id: string;

  @Column({ type: 'uuid', nullable: true })
  supplier_id: string;

  @ManyToOne(() => SupplierProfile)
  @JoinColumn({ name: 'supplier_id' })
  supplier: SupplierProfile;

  @Column({
    type: 'simple-enum',
    enum: ReplenishmentTriggerType,
  })
  trigger_type: ReplenishmentTriggerType;

  @Column({ type: 'simple-json' })
  trigger_config: Record<string, any>;

  @Column({ type: 'decimal', precision: 15, scale: 3 })
  recommended_quantity: number;

  @Column({ type: 'decimal', precision: 15, scale: 3, nullable: true })
  min_quantity: number;

  @Column({ type: 'decimal', precision: 15, scale: 3, nullable: true })
  max_quantity: number;

  @Column({ type: 'simple-json', nullable: true })
  context: {
    current_inventory: number;
    on_order_quantity: number;
    forecast_demand: number;
    safety_stock: number;
    days_of_supply: number;
    urgency: 'low' | 'medium' | 'high' | 'critical';
  };

  @Column({ type: 'simple-json', nullable: true })
  constraints: {
    min_order_qty?: number;
    max_order_qty?: number;
    order_multiple?: number;
    packaging_qty?: number;
    supplier_min_order?: number;
    budget_limit?: number;
    capacity_limit?: number;
  };

  @Column({ type: 'simple-json', nullable: true })
  cost_analysis: {
    unit_cost: number;
    total_cost: number;
    holding_cost_impact: number;
    shortage_cost_avoided: number;
    transport_cost: number;
    total_landed_cost: number;
  };

  @Column()
  trigger_date: Date;

  @Column({ nullable: true })
  due_date: Date;

  @Column({ type: 'varchar', default: 'pending' })
  status: 'pending' | 'approved' | 'ordered' | 'partial' | 'completed' | 'cancelled' | 'overdue';

  @Column({ type: 'uuid', nullable: true })
  approved_by_id: string;
  @ManyToOne(() => User)
  @JoinColumn({ name: 'approved_by_id' })
  approved_by: User;
  @Column({ nullable: true })
  approved_at: Date;
  @Column({ type: 'uuid', nullable: true })
  linked_po_id: string;
  @Column({ nullable: true })
  completed_at: Date;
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

@Entity('supply_chain_network')
@Index(['organization_id', 'name'])
@Index(['organization_id', 'status'])
export class SupplyChainNetwork {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organization_id: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ length: 200 })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ type: 'simple-json' })
  nodes: Array<{
    node_id: string;
    name: string;
    type: 'supplier' | 'plant' | 'warehouse' | 'distribution_center' | 'cross_dock' | 'retail' | 'customer' | 'port' | 'terminal';
    location: {
      address: string;
      city: string;
      region: string;
      country: string;
      coordinates: { lat: number; lng: number };
      timezone: string;
    };
    capacity: {
      storage_capacity?: number;
      throughput_capacity?: number;
      processing_capacity?: number;
      unit: string;
    };
    costs: {
      fixed_cost_per_period: number;
      variable_cost_per_unit: number;
      handling_cost_per_unit: number;
      storage_cost_per_unit_per_period: number;
    };
    operating_schedule: {
      days_per_week: number;
      hours_per_day: number;
      shifts_per_day: number;
      holidays: string[];
    };
    service_levels: {
      lead_time_days: number;
      reliability: number;
      fill_rate: number;
    };
    inventory_policies: string[];
  }>;

  @Column({ type: 'simple-json' })
  edges: Array<{
    edge_id: string;
    from_node: string;
    to_node: string;
    mode: 'truck' | 'rail' | 'sea' | 'air' | 'pipeline' | 'conveyor' | 'digital';
    distance_km: number;
    transit_time_days: number;
    transit_time_std_dev: number;
    capacity_per_period: number;
    cost_per_unit: number;
    cost_per_km: number;
    carbon_per_unit_km: number;
    reliability: number;
    frequency_per_period: number;
    min_shipment_size: number;
    max_shipment_size: number;
    consolidation_allowed: boolean;
    dedicated: boolean;
  }>;

  @Column({ type: 'simple-json' })
  products: Array<{
    product_id: string;
    source_nodes: string[];
    demand_nodes: string[];
    bill_of_materials: Array<{
      component_product_id: string;
      quantity_per_unit: number;
      source_node: string;
    }>;
    demand_profile: {
      avg_daily_demand: number;
      demand_pattern: 'steady' | 'seasonal' | 'lumpy' | 'erratic' | 'trending';
      cv: number;
    };
  }>;

  @Column({ type: 'simple-json', nullable: true })
  constraints: {
    max_inventory_per_node?: Record<string, number>;
    min_service_level?: number;
    max_lead_time_days?: number;
    carbon_budget?: number;
    budget_limit?: number;
    capacity_limits?: Record<string, number>;
    flow_constraints?: Array<{
      from_node: string;
      to_node: string;
      min_flow: number;
      max_flow: number;
    }>;
  };

  @Column({ type: 'varchar', default: 'draft' })
  status: 'draft' | 'validated' | 'active' | 'archived';

  @Column({ type: 'simple-json', nullable: true })
  validation_results: {
    feasible: boolean;
    violations: Array<{
      constraint: string;
      severity: 'warning' | 'error';
      message: string;
    }>;
    warnings: string[];
  };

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

@Entity('network_optimization_runs')
@Index(['organization_id', 'network_id'])
@Index(['organization_id', 'objective'])
@Index(['organization_id', 'status'])
export class NetworkOptimizationRun {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organization_id: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ type: 'uuid' })
  network_id: string;

  @ManyToOne(() => SupplyChainNetwork)
  @JoinColumn({ name: 'network_id' })
  network: SupplyChainNetwork;

  @Column({ length: 200 })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({
    type: 'simple-enum',
    enum: NetworkOptimizationObjective,
  })
  objective: NetworkOptimizationObjective;

  @Column({ type: 'simple-json' })
  solver_config: {
    solver: 'ortools' | 'gurobi' | 'cplex' | 'cbc' | 'scip' | 'highs' | 'custom';
    time_limit_seconds: number;
    optimality_gap: number;
    threads: number;
    emphasis: 'balanced' | 'feasibility' | 'optimality' | 'best_bound';
    custom_parameters?: Record<string, any>;
  };

  @Column({ type: 'simple-json', nullable: true })
  objective_weights: {
    cost: number;
    time: number;
    carbon: number;
    service_level: number;
    utilization: number;
    risk: number;
  };

  @Column({ type: 'simple-json', nullable: true })
  constraints: Record<string, any>;

  @Column({ type: 'simple-json', nullable: true })
  solution: {
    status: 'optimal' | 'feasible' | 'infeasible' | 'unbounded' | 'timeout' | 'error';
    objective_value: number;
    flows: Array<{
      edge_id: string;
      from_node: string;
      to_node: string;
      product_id: string;
      flow_quantity: number;
      flow_cost: number;
      flow_time: number;
      flow_carbon: number;
      utilization: number;
    }>;
    node_inventory: Array<{
      node_id: string;
      product_id: string;
      inventory_level: number;
      inventory_cost: number;
    }>;
    service_levels: Record<string, number>;
    total_cost: number;
    total_time: number;
    total_carbon: number;
    gap: number;
    solve_time_seconds: number;
  };

  @Column({ type: 'simple-json', nullable: true })
  sensitivity_analysis: {
    shadow_prices: Record<string, number>;
    reduced_costs: Record<string, number>;
    range_analysis: Record<string, { min: number; max: number }>;
  };

  @Column({ type: 'simple-json', nullable: true })
  scenario_comparison: Array<{
    scenario_name: string;
    objective_value: number;
    key_differences: Record<string, any>;
  }>;

  @Column({ type: 'varchar', default: 'pending' })
  status: 'pending' | 'running' | 'completed' | 'failed' | 'cancelled';

  @Column({ type: 'uuid', nullable: true })
  created_by_id: string;
  @ManyToOne(() => User)
  @JoinColumn({ name: 'created_by_id' })
  created_by: User;
  @CreateDateColumn()
  created_at: Date;
  @UpdateDateColumn()
  updated_at: Date;
  @Column({ nullable: true })
  completed_at: Date;
}

@Entity('supply_chain_disruptions')
@Index(['organization_id', 'disruption_type'])
@Index(['organization_id', 'risk_level'])
@Index(['organization_id', 'status'])
@Index(['start_date'])
export class SupplyChainDisruption {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organization_id: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ length: 200 })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({
    type: 'simple-enum',
    enum: DisruptionType,
  })
  disruption_type: DisruptionType;

  @Column({
    type: 'simple-enum',
    enum: RiskLevel,
  })
  risk_level: RiskLevel;

  @Column({ type: 'simple-json', nullable: true })
  affected_entities: {
    suppliers: Array<{ supplier_id: string; impact: 'low' | 'medium' | 'high' | 'critical'; details: string }>;
    nodes: Array<{ node_id: string; impact: 'low' | 'medium' | 'high' | 'critical'; details: string }>;
    edges: Array<{ edge_id: string; impact: 'low' | 'medium' | 'high' | 'critical'; details: string }>;
    products: Array<{ product_id: string; impact: 'low' | 'medium' | 'high' | 'critical'; details: string }>;
  };

  @Column({ type: 'simple-json' })
  impact_assessment: {
    demand_impact: {
      affected_products: string[];
      demand_change_percentage: number;
      duration_days: number;
      recovery_curve: 'v_shaped' | 'u_shaped' | 'l_shaped' | 'w_shaped' | 'custom';
    };
    supply_impact: {
      affected_suppliers: string[];
      capacity_reduction_percentage: number;
      lead_time_increase_days: number;
      alternate_sources_available: boolean;
    };
    financial_impact: {
      estimated_revenue_loss: number;
      estimated_cost_increase: number;
      cash_flow_impact: number;
      margin_impact_percentage: number;
    };
    service_impact: {
      otif_reduction: number;
      fill_rate_reduction: number;
      backorder_increase: number;
      customer_satisfaction_impact: number;
    };
  };

  @Column({ type: 'simple-json', nullable: true })
  probability: {
    likelihood: 'rare' | 'unlikely' | 'possible' | 'likely' | 'almost_certain';
    probability_percentage: number;
    time_horizon: 'immediate' | 'short_term' | 'medium_term' | 'long_term';
    triggers: string[];
    early_warning_indicators: string[];
  };

  @Column({ type: 'simple-json', nullable: true })
  mitigation_strategies: Array<{
    strategy_id: string;
    name: string;
    description: string;
    type: 'preventive' | 'detective' | 'corrective' | 'contingency';
    cost: number;
    implementation_time_days: number;
    effectiveness: number;
    residual_risk: RiskLevel;
    responsible_party: string;
    status: 'proposed' | 'approved' | 'implementing' | 'active' | 'tested' | 'completed';
  }>;

  @Column({ type: 'simple-json', nullable: true })
  contingency_plans: Array<{
    plan_id: string;
    trigger_condition: string;
    actions: Array<{
      action: string;
      responsible: string;
      timeline: string;
      resources_needed: string[];
    }>;
    alternate_suppliers: string[];
    alternate_routes: string[];
    safety_stock_activation: boolean;
    demand_management: string[];
  }>;

  @Column()
  start_date: Date;

  @Column({ nullable: true })
  end_date: Date;

  @Column({ nullable: true })
  detected_at: Date;

  @Column({ type: 'varchar', default: 'identified' })
  status: 'identified' | 'monitoring' | 'active' | 'contained' | 'resolved' | 'escalated';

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

@Entity('predictive_supply_chain_kpis')
@Index(['organization_id', 'kpi_type'])
@Index(['organization_id', 'period_start'])
export class PredictiveSupplyChainKPI {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organization_id: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;
  @Column({ type: 'simple-enum', enum: [
    'forecast_accuracy_mape',
    'forecast_accuracy_rmse',
    'forecast_accuracy_mae',
    'forecast_bias',
    'forecast_coverage',
    'inventory_turns',
    'days_of_supply',
    'service_level',
    'fill_rate',
    'otif_rate',
    'stockout_rate',
    'backorder_rate',
    'carrying_cost',
    'ordering_cost',
    'shortage_cost',
    'total_supply_chain_cost',
    'cash_to_cash_cycle',
    'supply_chain_responsiveness',
    'perfect_order_rate',
    'supply_chain_agility',
    'risk_exposure_index',
    'carbon_footprint',
    'network_optimization_savings',
    'scenario_planning_coverage',
  ] })
  kpi_type: string;
  @Column({ length: 100 })
  kpi_name: string;
  @Column({ type: 'decimal', precision: 15, scale: 4 })
  value: number;
  @Column({ length: 50 })
  unit: string;
  @Column()
  period_start: Date;
  @Column()
  period_end: Date;
  @Column({ type: 'simple-json', nullable: true })
  breakdown: Record<string, number>;
  @Column({ type: 'simple-json', nullable: true })
  targets: {
    target_value: number;
    target_date: Date;
    baseline_value?: number;
    trend?: 'improving' | 'stable' | 'declining';
  };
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

export const PredictiveSupplyChainEntities = [
  DemandForecast,
  ForecastModel,
  ForecastScenario,
  InventoryOptimization,
  ReplenishmentPlan,
  SupplyChainNetwork,
  NetworkOptimizationRun,
  SupplyChainDisruption,
  PredictiveSupplyChainKPI,
];