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
  Check,
} from 'typeorm';
import { Organization } from '../../iam/entities/organization.entity';
import { User } from '../../iam/entities/user.entity';

// Supply Chain Orchestrator - Multi-tier supply chain orchestration engine

export enum OrchestrationJobType {
  DEMAND_FORECAST = 'demand_forecast',
  SUPPLY_PLANNING = 'supply_planning',
  EXECUTION_PLANNING = 'execution_planning',
  EXCEPTION_HANDLING = 'exception_handling',
  DISRUPTION_RESPONSE = 'disruption_response',
  SUSTAINABILITY_OPTIMIZATION = 'sustainability_optimization',
  COST_MINIMIZATION = 'cost_minimization',
  RISK_MITIGATION = 'risk_mitigation',
}

export enum OrchestrationStatus {
  DRAFT = 'draft',
  RUNNING = 'running',
  COMPLETED = 'completed',
  FAILED = 'failed',
  CANCELLED = 'cancelled',
  PAUSED = 'paused',
}

export enum NodeType {
  SUPPLIER = 'supplier',
  MANUFACTURER = 'manufacturer',
  DISTRIBUTOR = 'distributor',
  RETAILER = 'retailer',
  CONSUMER = 'consumer',
  FULFILLMENT_CENTER = 'fulfillment_center',
  CROSS_DOCK = 'cross_dock',
  VIRTUAL = 'virtual',
  CUSTOM = 'custom',
}

export enum ConnectionType {
  PROCUREMENT = 'procurement',
  MANUFACTURING = 'manufacturing',
  DISTRIBUTION = 'distribution',
  FULFILLMENT = 'fulfillment',
  TRANSPORTATION = 'transportation',
  FINANCIAL = 'financial',
  INFORMATION = 'information',
}

export enum DisruptionType {
  SUPPLY_CHAIN = 'supply_chain',
  DEMAND_SHOCK = 'demand_shock',
  WEATHER = 'weather',
  TRANSPORTATION = 'transportation',
  POLITICAL = 'political',
  FINANCIAL = 'financial',
  NATURAL_DISASTER = 'natural_disaster',
  CYBER_ATTACK = 'cyber_attack',
}

export const OptimizationGoal = {
  COST: 'cost',
  SPEED: 'speed',
  SUSTAINABILITY: 'sustainability',
  RISK: 'risk',
  BALANCE: 'balance',
} as const;
export type OptimizationGoal = (typeof OptimizationGoal)[keyof typeof OptimizationGoal];

@Entity('sc_orchestration_jobs')
@Index(['organization_id', 'job_type'], { unique: false })
@Index(['organization_id', 'status'])
export class SupplyChainOrchestrationJob {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ type: 'varchar', length: 50 })
  job_type: OrchestrationJobType;

  @Column({ type: 'varchar', length: 100 })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ type: 'varchar', length: 20, default: 'draft' })
  status: OrchestrationStatus;

  @Column({ type: 'simple-json', nullable: true })
  configuration: {
    time_horizon_days: number;
    decision_frequency: 'daily' | 'weekly' | 'biweekly' | 'monthly';
    optimization_goal: OptimizationGoal;
    constraints: Record<string, any>;
    simulation_runs: number;
    confidence_level: number;
  };

  @Column({ type: 'simple-json', nullable: true })
  triggers: {
    type: 'manual' | 'scheduled' | 'event' | 'threshold';
    cron_expression?: string;
    event_type?: string;
    threshold_config?: Record<string, any>;
  }[];

  @Column({ type: 'uuid', nullable: true })
  created_by_id: string;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'created_by_id' })
  created_by: User;

  @Column({ type: 'uuid', nullable: true })
  last_run_by_id: string;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'last_run_by_id' })
  last_run_by: User;

  @Column({ nullable: true })
  started_at: Date;

  @Column({ nullable: true })
  completed_at: Date;

  @Column({ type: 'simple-json', nullable: true })
  error_details: Record<string, any>;

  @Column({ type: 'uuid', nullable: true })
  parent_job_id: string;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}

@Entity('sc_connections')
@Index(['organization_id', 'source_node_id', 'target_node_id'], { unique: true })
export class SupplyChainConnection {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ type: 'uuid' })
  source_node_id: string;

  @Column({ type: 'uuid' })
  target_node_id: string;

  @Column({ type: 'varchar', length: 50 })
  connection_type: ConnectionType;

  @Column({ type: 'simple-json', nullable: true })
  properties: {
    lead_time_days: number;
    capacity_units: number;
    capacity_uom: string;
    cost_per_unit: number;
    currency: string;
    transit_time_days: number;
    reliability_score: number; // 0-100
    last_shipment_at?: string;
    carrier?: string;
    transport_mode: 'road' | 'rail' | 'air' | 'sea' | 'pipeline' | 'multimodal';
    tracking_enabled: boolean;
    documentation_required: boolean;
  };

  @Column({ type: 'boolean', default: true })
  is_active: boolean;

  @Column({ type: 'simple-json', nullable: true })
  metadata: Record<string, any>;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}

@Entity('sc_nodes')
@Index(['organization_id', 'node_type', 'external_id'], { unique: false })
export class SupplyChainNode {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ length: 100 })
  name: string;

  @Column({ length: 20 })
  node_type: NodeType;

  @Column({ type: 'varchar', length: 100, nullable: true })
  external_id: string; // External system ID

  @Column({ type: 'simple-json', nullable: true })
  location: {
    address?: string;
    city?: string;
    state?: string;
    country?: string;
    postal_code?: string;
    latitude?: number;
    longitude?: number;
    zone?: string;
  };

  @Column({ type: 'simple-json', nullable: true })
  capabilities: {
    production_capacity: number;
    production_uom: string;
    min_order_qty: number;
    lead_time_days_min: number;
    lead_time_days_max: number;
    quality_rating: number; // 0-100
    sustainability_score: number; // 0-100
    financial_health: number; // 0-100
    risk_score: number; // 0-100
  }[];

  @Column({ type: 'simple-json', nullable: true })
  attributes: Record<string, any>;

  @Column({ type: 'boolean', default: true })
  is_active: boolean;

  @Column({ type: 'uuid', nullable: true })
  supplier_profile_id: string;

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

@Entity('sc_edges')
@Index(['organization_id', 'source_node_id', 'target_node_id'], { unique: true })
export class SupplyChainEdge {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @Column({ type: 'uuid' })
  source_node_id: string;

  @Column({ type: 'uuid' })
  target_node_id: string;

  @Column({ type: 'simple-json', nullable: true })
  weight: number;

  @Column({ type: 'simple-json', nullable: true })
  constraints: {
    max_capacity: number;
    min_capacity: number;
    cost_function: string;
    time_windows?: Array<{ start: string; end: string }>;
    seasonality_factors?: Record<string, number>;
  };

  @Column({ type: 'boolean', default: true })
  is_active: boolean;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}

@Entity('sc_executions')
@Index(['organization_id', 'job_id', 'started_at'])
export class OrchestrationExecution {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @Column({ type: 'uuid' })
  job_id: string;

  @Column({ type: 'varchar', length: 20 })
  status: OrchestrationStatus;

  @Column({ type: 'simple-json', nullable: true })
  input_state: Record<string, any>;

  @Column({ type: 'simple-json', nullable: true })
  output_state: Record<string, any>;

  @Column({ type: 'simple-json', nullable: true })
  performance_metrics: {
    execution_time_ms: number;
    iterations: number;
    convergence_score: number;
    objective_value: number;
    resource_utilization: Record<string, number>;
  };

  @Column({ type: 'simple-json', nullable: true })
  recommendations: Array<{
    priority: 'high' | 'medium' | 'low';
    action_type: string;
    target: string;
    expected_impact: number;
    confidence: number;
    action_details: Record<string, any>;
  }>;

  @Column({ type: 'uuid', nullable: true })
  triggered_by_user_id: string;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'triggered_by_user_id' })
  triggered_by_user: User;

  @Column({ nullable: true })
  started_at: Date;

  @Column({ nullable: true })
  completed_at: Date;

  @Column({ type: 'simple-json', nullable: true })
  error_details: Record<string, any>;

  @CreateDateColumn()
  created_at: Date;
}

@Entity('sc_execution_steps')
@Index(['execution_id', 'step_number'])
export class ExecutionStep {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  execution_id: string;

  @ManyToOne(() => OrchestrationExecution)
  @JoinColumn({ name: 'execution_id' })
  execution: OrchestrationExecution;

  @Column({ type: 'int' })
  step_number: number;

  @Column({ length: 100 })
  step_type: string;

  @Column({ type: 'simple-json', nullable: true })
  input: Record<string, any>;

  @Column({ type: 'simple-json', nullable: true })
  output: Record<string, any>;

  @Column({ type: 'varchar', length: 20, default: 'pending' })
  status: 'pending' | 'processing' | 'completed' | 'failed' | 'skipped';

  @Column({ type: 'simple-json', nullable: true })
  metrics: Record<string, any>;

  @Column({ nullable: true })
  started_at: Date;

  @Column({ nullable: true })
  completed_at: Date;

  @Column({ type: 'text', nullable: true })
  error_message: string;

  @CreateDateColumn()
  created_at: Date;
}

@Entity('sc_resource_allocations')
@Index(['organization_id', 'resource_id', 'allocated_period'])
export class ResourceAllocation {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @Column({ length: 100 })
  resource_id: string;

  @Column({ length: 50 })
  resource_type: string;

  @Column({ type: 'simple-json' })
  allocation: {
    start_date: string;
    end_date: string;
    quantity: number;
    uom: string;
    utilization_rate: number;
    priority: number;
  };

  @Column({ type: 'simple-json', nullable: true })
  source: Record<string, any>;

  @Column({ type: 'simple-json', nullable: true })
  destination: Record<string, any>;

  @Column({ type: 'uuid', nullable: true })
  allocation_job_id: string;

  @Column({ type: 'varchar', length: 20, default: 'active' })
  status: 'active' | 'pending' | 'completed' | 'failed' | 'cancelled';

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}

@Entity('sc_snapshots')
@Index(['organization_id', 'snapshot_type', 'created_at'])
export class SupplyChainSnapshot {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @Column({ length: 50 })
  snapshot_type: 'state' | 'model' | 'hierarchy' | 'performance';

  @Column({ type: 'simple-json' })
  data: Record<string, any>;

  @Column({ type: 'simple-json', nullable: true })
  metadata: {
    version: string;
    model_type?: string;
    created_by?: string;
    notes?: string;
  };

  @Column({ type: 'varchar', length: 20, default: 'active' })
  status: 'active' | 'archived' | 'deleted';

  @CreateDateColumn()
  created_at: Date;
}

@Entity('sc_forecast_inputs')
@Index(['organization_id', 'input_type', 'period'])
export class ForecastInput {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @Column({ length: 50 })
  input_type: 'demand' | 'supply' | 'financial' | 'external';

  @Column({ length: 20 })
  period: string; // YYYY-MM or YYYY-QN

  @Column({ type: 'simple-json' })
  data: Record<string, any>;

  @Column({ type: 'simple-json', nullable: true })
  quality_metrics: {
    completeness: number;
    accuracy: number;
    timeliness: number;
    consistency: number;
  };

  @Column({ length: 100, nullable: true })
  source: string;

  @Column({ type: 'varchar', length: 20, default: 'validated' })
  validation_status: 'raw' | 'validated' | 'flagged' | 'rejected';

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

@Entity('sc_optimization_results')
@Index(['organization_id', 'job_id', 'optimization_goal'])
export class OptimizationResult {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @Column({ type: 'uuid' })
  job_id: string;

  @Column({ length: 50 })
  optimization_goal: OptimizationGoal;

  @Column({ type: 'simple-json' })
  solution: Record<string, any>;

  @Column({ type: 'simple-json' })
  metrics: {
    objective_value: number;
    gap_percentage: number;
    iterations: number;
    solve_time_ms: number;
    status: 'optimal' | 'feasible' | 'infeasible' | 'unbounded' | 'error';
  };

  @Column({ type: 'simple-json', nullable: true })
  sensitivity_analysis: Record<string, any>;

  @Column({ type: 'simple-json', nullable: true })
  constraint_violations: Array<{
    constraint_id: string;
    violation_amount: number;
  }>;

  @Column({ length: 100, nullable: true })
  solver_used: string;

  @Column({ length: 20, default: 'completed' })
  status: 'running' | 'completed' | 'failed' | 'timeout';

  @CreateDateColumn()
  created_at: Date;
}