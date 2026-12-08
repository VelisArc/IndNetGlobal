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
 * Digital Twin Network Nodes - Facilities, warehouses, suppliers, customers, transport hubs
 */
@Entity('scdt_network_nodes')
@Index(['organization_id', 'node_type'])
@Index(['organization_id', 'external_id'])
@Index(['organization_id', 'status'])
export class SCDTNetworkNode {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', length: 100 })
  organization_id: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ type: 'varchar', length: 50 })
  node_type: 'supplier' | 'manufacturing' | 'warehouse' | 'distribution_center' | 'cross_dock' | 'retail' | 'customer' | 'port' | 'transport_hub' | 'virtual' | 'factory' | 'store';

  @Column({ type: 'varchar', length: 200 })
  external_id: string; // Reference to supplier_id, warehouse_id, etc;

  @Column({ type: 'varchar', length: 300 })
  name: string;

  @Column({ type: 'simple-json', default: '{}' })
  location: {
    address: string;
    city: string;
    state: string;
    country: string;
    postal_code: string;
    latitude: number;
    longitude: number;
    timezone: string;
  };

  @Column({ type: 'simple-json', default: '{}' })
  capacity: {
    storage_capacity: number; // in cubic meters or pallets
    throughput_capacity: number; // units per day
    dock_doors: number;
    labor_shifts: number;
    equipment: string[];
  };

  @Column({ type: 'simple-json', default: '{}' })
  operating_hours: {
    timezone: string;
    schedule: Array<{ day: number; open: string; close: string }>; // 0-6 for days
    holidays: string[];
  };

  @Column({ type: 'simple-json', default: '{}' })
  cost_structure: {
    fixed_cost_per_day: number;
    variable_cost_per_unit: number;
    labor_cost_per_hour: number;
    energy_cost_per_unit: number;
    currency: string;
  };

  @Column({ type: 'simple-json', default: '{}' })
  performance_profile: {
    reliability: number; // 0-1
    quality_rating: number; // 0-5
    avg_processing_time_hours: number;
    max_throughput_utilization: number; // 0-1
  };

  @Column({ type: 'simple-json', default: '{}' })
  risk_factors: {
    natural_disaster_risk: number; // 0-1
    geopolitical_risk: number;
    labor_disruption_risk: number;
    cyber_risk: number;
    single_point_of_failure: boolean;
  };

  @Column({ type: 'simple-json', default: '[]' })
  certifications: string[];

  @Column({ type: 'varchar', length: 20, default: 'active' })
  status: 'active' | 'inactive' | 'maintenance' | 'decommissioned' | 'planned';

  @Column({ type: 'simple-json', default: '{}' })
  metadata: Record<string, any>;

  @Column({ type: 'uuid', nullable: true })
  created_by: string;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'created_by' })
  creator: User;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;

  @OneToMany(() => SCDTNetworkEdge, edge => edge.source)
  outgoing_edges: SCDTNetworkEdge[];

  @OneToMany(() => SCDTNetworkEdge, edge => edge.target)
  incoming_edges: SCDTNetworkEdge[];
}

/**
 * Digital Twin Network Edges - Transportation lanes, material flows
 */
@Entity('scdt_network_edges')
@Index(['organization_id', 'edge_type'])
@Index(['source_id', 'target_id'])
export class SCDTNetworkEdge {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', length: 100 })
  organization_id: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ type: 'uuid' })
  source_id: string;

  @ManyToOne(() => SCDTNetworkNode, node => node.outgoing_edges)
  @JoinColumn({ name: 'source_id' })
  source: SCDTNetworkNode;

  @Column({ type: 'uuid' })
  target_id: string;

  @ManyToOne(() => SCDTNetworkNode, node => node.incoming_edges)
  @JoinColumn({ name: 'target_id' })
  target: SCDTNetworkNode;

  @Column({ type: 'varchar', length: 50 })
  edge_type: 'road' | 'rail' | 'sea' | 'air' | 'pipeline' | 'conveyor' | 'virtual' | 'multi_modal' | 'warehouse_customer';

  @Column({ type: 'simple-json', default: '{}' })
  transport_mode: {
    primary: 'truck' | 'rail' | 'vessel' | 'air' | 'pipeline' | 'intermodal';
    vehicle_type?: string;
    carrier?: string;
  };

  @Column({ type: 'simple-json', default: '{}' })
  distance: {
    km: number;
    miles: number;
    transit_time_hours: number;
    transit_time_variability_hours: number; // Standard deviation
  };

  @Column({ type: 'simple-json', default: '{}' })
  cost: {
    fixed_cost_per_shipment: number;
    variable_cost_per_kg: number;
    variable_cost_per_km: number;
    currency: string;
    fuel_surcharge_pct: number;
  };

  @Column({ type: 'simple-json', default: '{}' })
  capacity: {
    max_weight_kg: number;
    max_volume_m3: number;
    max_pallets: number;
    frequency_per_week: number;
  };

  @Column({ type: 'simple-json', default: '{}' })
  service_level: {
    on_time_reliability: number; // 0-1
    damage_rate: number; // 0-1
    loss_rate: number; // 0-1
    tracking_visibility: boolean;
  };

  @Column({ type: 'simple-json', default: '{}' })
  constraints: {
    hazmat_allowed: boolean;
    temperature_controlled: boolean;
    max_dimensions: { length: number; width: number; height: number };
    restricted_countries: string[];
    customs_requirements: string[];
  };

  @Column({ type: 'simple-json', default: '{}' })
  carbon_footprint: {
    co2e_per_kg_km: number;
    co2e_per_shipment: number;
  };

  @Column({ type: 'varchar', length: 20, default: 'active' })
  status: 'active' | 'inactive' | 'disrupted' | 'maintenance' | 'planned';

  @Column({ type: 'simple-json', default: '{}' })
  metadata: Record<string, any>;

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
 * Digital Twin Product Flows - BOM-based material flows through the network
 */
@Entity('scdt_product_flows')
@Index(['organization_id', 'product_id'])
@Index(['organization_id', 'status'])
export class SCDTProductFlow {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', length: 100 })
  organization_id: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ type: 'varchar', length: 200 })
  product_id: string;

  @Column({ type: 'varchar', length: 300 })
  product_name: string;

  @Column({ type: 'varchar', length: 100, nullable: true })
  category: string;

  @Column({ type: 'simple-json', default: '{}' })
  bill_of_materials: Array<{
    component_id: string;
    component_name: string;
    quantity_per_unit: number;
    unit_of_measure: string;
    source_node_id: string; // Supplier node
    alternative_sources: string[];
    criticality: 'critical' | 'high' | 'medium' | 'low';
    lead_time_days: number;
    cost_per_unit: number;
  }>;

  @Column({ type: 'simple-json', default: '{}' })
  manufacturing_flow: Array<{
    step: number;
    node_id: string; // Manufacturing/assembly node
    process_name: string;
    cycle_time_hours: number;
    yield_rate: number; // 0-1
    labor_required: number;
    equipment_required: string[];
    quality_checkpoints: string[];
  }>;

  @Column({ type: 'simple-json', default: '{}' })
  distribution_flow: Array<{
    step: number;
    from_node_id: string;
    to_node_id: string;
    edge_id: string;
    transport_mode: string;
    frequency: string; // 'daily', 'weekly', 'on_demand'
    batch_size: number;
    transit_time_hours: number;
    inventory_policy: 'make_to_stock' | 'make_to_order' | 'assemble_to_order' | 'engineer_to_order';
    safety_stock_days: number;
  }>;

  @Column({ type: 'simple-json', default: '{}' })
  demand_profile: {
    avg_daily_demand: number;
    demand_variability: number; // CV
    seasonality_pattern: number[]; // 12 months
    peak_demand_multiplier: number;
    forecast_horizon_days: number;
  };

  @Column({ type: 'simple-json', default: '{}' })
  inventory_policy: {
    reorder_point: number;
    order_quantity: number;
    max_stock: number;
    review_period_days: number;
    service_level_target: number; // 0-1
  };

  @Column({ type: 'varchar', length: 20, default: 'draft' })
  status: 'draft' | 'active' | 'simulating' | 'optimized' | 'archived';

  @Column({ type: 'simple-json', default: '{}' })
  simulation_results: {
    total_lead_time_days: number;
    total_cost_per_unit: number;
    carbon_footprint_per_unit: number;
    service_level_achieved: number;
    inventory_investment: number;
    bottleneck_nodes: string[];
    risk_score: number;
  };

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
 * Simulation Scenarios - What-if analysis configurations
 */
@Entity('scdt_simulation_scenarios')
@Index(['organization_id', 'status'])
@Index(['organization_id', 'scenario_type'])
export class SCDTSimulationScenario {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', length: 100 })
  organization_id: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ type: 'varchar', length: 300 })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ type: 'varchar', length: 50 })
  scenario_type: 'baseline' | 'demand_surge' | 'demand_drop' | 'supplier_disruption' | 'transport_disruption' | 'capacity_expansion' | 'network_redesign' | 'cost_optimization' | 'service_improvement' | 'risk_mitigation' | 'sustainability' | 'custom';

  @Column({ type: 'simple-json', default: '{}' })
  parameters: {
    demand_changes: Array<{ product_id: string; multiplier: number; start_date: string; end_date: string }>;
    supplier_disruptions: Array<{ node_id: string; severity: number; start_date: string; duration_days: number; affected_products: string[] }>;
    transport_disruptions: Array<{ edge_id: string; severity: number; start_date: string; duration_days: number; alternative_edges: string[] }>;
    capacity_changes: Array<{ node_id: string; capacity_multiplier: number; effective_date: string }>;
    cost_changes: Array<{ element_type: 'node' | 'edge'; element_id: string; cost_multiplier: number }>;
    policy_changes: Array<{ policy: string; old_value: any; new_value: any }>;
  };

  @Column({ type: 'simple-json', default: '{}' })
  simulation_config: {
    horizon_days: number;
    time_step_hours: number;
    monte_carlo_runs: number;
    confidence_level: number;
    optimization_objectives: Array<{ objective: 'cost' | 'service_level' | 'lead_time' | 'carbon' | 'risk'; weight: number; target?: number }>;
    constraints: Record<string, any>;
  };

  @Column({ type: 'varchar', length: 30, default: 'configured' })
  status: 'configured' | 'queued' | 'running' | 'completed' | 'failed' | 'cancelled';

  @Column({ type: 'simple-json', default: '{}' })
  results: {
    kpis: Record<string, { baseline: number; scenario: number; change_pct: number }>;
    product_level: Array<{ product_id: string; metrics: Record<string, number> }>;
    node_level: Array<{ node_id: string; metrics: Record<string, number> }>;
    edge_level: Array<{ edge_id: string; metrics: Record<string, number> }>;
    bottlenecks: Array<{ element_id: string; type: 'node' | 'edge'; severity: number; description: string }>;
    risk_events: Array<{ event: string; probability: number; impact: number; mitigation: string }>;
    cost_breakdown: Record<string, number>;
    carbon_breakdown: Record<string, number>;
    service_level_by_product: Record<string, number>;
    inventory_snapshots: Array<{ day: number; total_inventory_value: number; stockouts: number }>;
  };

  @Column({ type: 'simple-json', default: '{}' })
  execution_log: {
    started_at: string;
    completed_at?: string;
    duration_seconds?: number;
    iterations_completed?: number;
    convergence_achieved?: boolean;
    error_message?: string;
  };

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
 * Real-time Digital Twin State - Live synchronization with actual operations
 */
@Entity('scdt_real_time_state')
@Index(['organization_id', 'node_id', 'timestamp'])
@Index(['organization_id', 'product_id', 'timestamp'])
export class SCDTRealTimeState {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', length: 100 })
  organization_id: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ type: 'uuid', nullable: true })
  node_id: string;

  @ManyToOne(() => SCDTNetworkNode)
  @JoinColumn({ name: 'node_id' })
  node: SCDTNetworkNode;

  @Column({ type: 'uuid', nullable: true })
  edge_id: string;

  @ManyToOne(() => SCDTNetworkEdge)
  @JoinColumn({ name: 'edge_id' })
  edge: SCDTNetworkEdge;

  @Column({ type: 'varchar', length: 200, nullable: true })
  product_id: string;

  @Column({ type: 'varchar', length: 50 })
  state_type: 'inventory' | 'in_transit' | 'production' | 'order' | 'shipment' | 'capacity' | 'disruption' | 'quality';

  @Column({ type: 'simple-json', default: '{}' })
  state_data: Record<string, any>;

  @Column({ type: Date })
  timestamp: Date;

  @Column({ type: 'varchar', length: 50, default: 'actual' })
  source: 'actual' | 'predicted' | 'simulated' | 'manual';

  @Column({ type: 'simple-json', default: '{}' })
  metadata: Record<string, any>;

  @CreateDateColumn()
  created_at: Date;
}

/**
 * Optimization Runs - Mathematical optimization results
 */
@Entity('scdt_optimization_runs')
@Index(['organization_id', 'optimization_type'])
@Index(['organization_id', 'status'])
export class SCDTOptimizationRun {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', length: 100 })
  organization_id: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ type: 'varchar', length: 300 })
  name: string;

  @Column({ type: 'varchar', length: 50 })
  optimization_type: 'network_design' | 'inventory_optimization' | 'transport_optimization' | 'production_scheduling' | 'supplier_selection' | 'risk_mitigation' | 'multi_objective' | 'multi_echelon' | 'supplier_allocation' | 'carbon_optimization';

  @Column({ type: 'simple-json', default: '{}' })
  problem_definition: {
    objective_function: string; // Mathematical formulation
    decision_variables: Array<{ name: string; type: 'continuous' | 'integer' | 'binary'; bounds: [number, number] }>;
    constraints: Array<{ name: string; type: 'equality' | 'inequality'; expression: string }>;
    parameters: Record<string, number>;
  };

  @Column({ type: 'simple-json', default: '{}' })
  solver_config: {
    solver: 'cbc' | 'gurobi' | 'cplex' | 'ortools' | 'custom' | 'glpk' | 'highs' | 'genetic' | 'simulated_annealing';
    time_limit_seconds: number;
    gap_tolerance: number;
    threads: number;
    heuristic_enabled: boolean;
  };

  @Column({ type: 'varchar', length: 30, default: 'formulated' })
  status: 'formulated' | 'solving' | 'optimal' | 'feasible' | 'infeasible' | 'unbounded' | 'time_limit' | 'failed';

  @Column({ type: 'simple-json', default: '{}' })
  solution: {
    objective_value: number;
    variable_values: Record<string, number>;
    constraint_slacks: Record<string, number>;
    solve_time_seconds: number;
    gap: number;
    status_details: string;
  };

  @Column({ type: 'simple-json', default: '{}' })
  sensitivity_analysis: {
    shadow_prices: Record<string, number>;
    reduced_costs: Record<string, number>;
    range_analysis: Record<string, { lower: number; upper: number }>;
  };

  @Column({ type: 'simple-json', default: '{}' })
  business_interpretation: {
    recommended_actions: Array<{ action: string; impact: string; effort: string; priority: string }>;
    cost_savings: number;
    service_improvement: number;
    risk_reduction: number;
    carbon_reduction: number;
    implementation_timeline: string;
  };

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
 * Digital Twin Alerts - Real-time anomaly detection
 */
@Entity('scdt_alerts')
@Index(['organization_id', 'status'])
@Index(['organization_id', 'severity', 'status'])
@Index(['organization_id', 'node_id', 'status'])
export class SCDTAlert {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', length: 100 })
  organization_id: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ type: 'uuid', nullable: true })
  node_id: string;

  @ManyToOne(() => SCDTNetworkNode)
  @JoinColumn({ name: 'node_id' })
  node: SCDTNetworkNode;

  @Column({ type: 'uuid', nullable: true })
  edge_id: string;

  @ManyToOne(() => SCDTNetworkEdge)
  @JoinColumn({ name: 'edge_id' })
  edge: SCDTNetworkEdge;

  @Column({ type: 'varchar', length: 200, nullable: true })
  product_id: string;

  @Column({ type: 'varchar', length: 50 })
  alert_type: 'inventory_stockout' | 'inventory_excess' | 'capacity_exceeded' | 'lead_time_violation' | 'cost_overrun' | 'service_level_breach' | 'quality_issue' | 'disruption' | 'demand_anomaly' | 'supplier_risk' | 'transport_delay' | 'carbon_threshold' | 'optimization_trigger_demand_spike' | 'optimization_trigger_inventory_stockout' | 'optimization_trigger_capacity_constraint' | 'optimization_trigger_transport_delay' | 'optimization_trigger_supply_disruption';

  @Column({ type: 'varchar', length: 20 })
  severity: 'info' | 'warning' | 'critical' | 'emergency' | 'low' | 'medium' | 'high';

  @Column({ type: 'varchar', length: 300 })
  title: string;

  @Column({ type: 'text' })
  description: string;

  @Column({ type: 'simple-json', default: '{}' })
  trigger_data: {
    metric: string;
    current_value: number;
    threshold: number;
    deviation_pct: number;
    trend: 'increasing' | 'decreasing' | 'stable';
  };

  @Column({ type: 'simple-json', default: '{}' })
  impact_assessment: {
    affected_products: string[];
    affected_nodes: string[];
    estimated_cost_impact: number;
    estimated_service_impact: number;
    estimated_recovery_time_hours: number;
  };

  @Column({ type: 'simple-json', default: '[]' })
  recommended_actions: Array<{
    action: string;
    priority: 'immediate' | 'urgent' | 'high' | 'medium' | 'low';
    owner_role: string;
    estimated_effort_hours: number;
    automated: boolean;
    automation_script?: string;
  }>;

  @Column({ type: 'varchar', length: 30, default: 'open' })
  status: 'open' | 'acknowledged' | 'investigating' | 'resolving' | 'resolved' | 'false_alarm' | 'suppressed';

  @Column({ type: 'uuid', nullable: true })
  assigned_to: string;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'assigned_to' })
  assignee: User;

  @Column({ type: Date, nullable: true })
  acknowledged_at: Date;

  @Column({ type: Date, nullable: true })
  resolved_at: Date;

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
 * Digital Twin Dashboards - Pre-configured views
 */
@Entity('scdt_dashboards')
@Index(['organization_id', 'dashboard_type'])
export class SCDTDashboard {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', length: 100 })
  organization_id: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ type: 'varchar', length: 300 })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ type: 'varchar', length: 50, default: 'operations' })
  dashboard_type: 'executive' | 'operations' | 'planning' | 'risk' | 'sustainability' | 'financial' | 'custom';

  @Column({ type: 'simple-json', default: '{}' })
  layout: Array<{
    widget_id: string;
    widget_type: 'kpi' | 'chart' | 'map' | 'table' | 'network' | 'gantt' | 'sankey' | 'heatmap';
    title: string;
    position: { x: number; y: number; w: number; h: number };
    config: Record<string, any>;
    data_source: string;
    refresh_interval_seconds: number;
  }>;

  @Column({ type: 'simple-json', default: '{}' })
  filters: Record<string, any>;

  @Column({ type: 'boolean', default: false })
  is_default: boolean;

  @Column({ type: 'uuid', nullable: true })
  created_by: string;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'created_by' })
  creator: User;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;

  @Column({ name: 'configuration', type: 'jsonb', nullable: true })
  configuration: any;
}
