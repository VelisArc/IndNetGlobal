import {
  Entity,
  PrimaryColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
} from 'typeorm';

export enum OptimizationType {
  INVENTORY = 'inventory',
  PROCUREMENT = 'procurement',
  LOGISTICS = 'logistics',
  SUPPLIER_SELECTION = 'supplier_selection',
  PRICING = 'pricing',
  PRODUCTION = 'production',
  WORKFORCE = 'workforce',
  CAPACITY = 'capacity',
  ROUTING = 'routing',
  SCHEDULING = 'scheduling',
  RESOURCE_ALLOCATION = 'resource_allocation',
  PORTFOLIO = 'portfolio',
  CUSTOM = 'custom',
}

export enum OptimizationMethod {
  LINEAR_PROGRAMMING = 'linear_programming',
  INTEGER_PROGRAMMING = 'integer_programming',
  MIXED_INTEGER_PROGRAMMING = 'mixed_integer_programming',
  QUADRATIC_PROGRAMMING = 'quadratic_programming',
  NONLINEAR_PROGRAMMING = 'nonlinear_programming',
  GENETIC_ALGORITHM = 'genetic_algorithm',
  SIMULATED_ANNEALING = 'simulated_annealing',
  PARTICLE_SWARM = 'particle_swarm',
  ANT_COLONY = 'ant_colony',
  GRADIENT_DESCENT = 'gradient_descent',
  NEWTON_METHOD = 'newton_method',
  INTERIOR_POINT = 'interior_point',
  BRANCH_AND_BOUND = 'branch_and_bound',
  CUTTING_PLANE = 'cutting_plane',
  DYNAMIC_PROGRAMMING = 'dynamic_programming',
  REINFORCEMENT_LEARNING = 'reinforcement_learning',
  BAYESIAN_OPTIMIZATION = 'bayesian_optimization',
  CUSTOM = 'custom',
}

export enum OptimizationObjective {
  MINIMIZE_COST = 'minimize_cost',
  MAXIMIZE_PROFIT = 'maximize_profit',
  MINIMIZE_TIME = 'minimize_time',
  MAXIMIZE_SERVICE_LEVEL = 'maximize_service_level',
  MINIMIZE_RISK = 'minimize_risk',
  MAXIMIZE_SUSTAINABILITY = 'maximize_sustainability',
  MAXIMIZE_THROUGHPUT = 'maximize_throughput',
  MINIMIZE_WASTE = 'minimize_waste',
  MAXIMIZE_UTILIZATION = 'maximize_utilization',
  CUSTOM = 'custom',
}

export enum OptimizationStatus {
  DRAFT = 'draft',
  FORMULATING = 'formulating',
  SOLVING = 'solving',
  COMPLETED = 'completed',
  FEASIBLE = 'feasible',
  SOLVED = 'solved',
  FAILED = 'failed',
  INFEASIBLE = 'infeasible',
  UNBOUNDED = 'unbounded',
  TIMEOUT = 'timeout',
  CANCELLED = 'cancelled',
}

export interface OptimizationRequest {
  organization_id: string;
  created_by: string;
  name: string;
  description?: string;
  type: OptimizationType;
  method: OptimizationMethod;
  objective: OptimizationObjective;
  variables: Variable[];
  constraints: Constraint[];
  parameters?: Record<string, any>;
  objective_weights?: Record<string, number>;
  solver_config?: SolverConfig;
  tags?: string[];
}

export interface Variable {
  name: string;
  type: 'continuous' | 'integer' | 'binary' | 'semi_continuous' | 'semi_integer';
  lower_bound: number;
  upper_bound: number;
  initial_value?: number;
  objective_coefficient?: number;
}

export interface Constraint {
  name: string;
  type: 'linear' | 'quadratic' | 'conic' | 'sos1' | 'sos2' | 'indicator' | 'logical' | 'custom';
  expression: string;
  sense: '<=' | '>=' | '=' | '!=';
  rhs: number;
  lazy?: boolean;
  user_cut?: boolean;
}

export interface SolverConfig {
  time_limit?: number;
  node_limit?: number;
  solution_limit?: number;
  gap_tolerance?: number;
  feasibility_tolerance?: number;
  threads?: number;
  emphasis?: 'feasibility' | 'optimality' | 'balanced';
  presolve?: number;
  cuts?: number;
  heuristics?: number;
  parallel_mode?: number;
  log_level?: number;
}

@Entity('optimizations')
@Index(['organizationId', 'status'])
@Index(['type', 'status'])
@Index(['method', 'status'])
@Index(['createdBy'])
export class Optimization {
  @PrimaryColumn('uuid')
  id: string;

  @Column({ name: 'organization_id', type: 'uuid' })
  organizationId: string;

  @Column({ name: 'created_by', type: 'uuid' })
  createdBy: string;

  @Column('varchar', { length: 255 })
  name: string;

  @Column('text', { nullable: true })
  description: string;

  @Column({ type: 'enum', enum: Object.values(OptimizationType), enumName: 'optimizations_type_enum' })
  type: OptimizationType;

  @Column({ type: 'enum', enum: Object.values(OptimizationMethod), enumName: 'optimizations_method_enum' })
  method: OptimizationMethod;

  @Column({ type: 'enum', enum: Object.values(OptimizationObjective), enumName: 'optimizations_objective_enum' })
  objective: OptimizationObjective;

  @Column({ type: 'enum', enum: Object.values(OptimizationStatus), enumName: 'optimizations_status_enum', default: OptimizationStatus.DRAFT })
  status: OptimizationStatus;

  @Column('jsonb')
  variables: Variable[];

  @Column('jsonb')
  constraints: Constraint[];

  @Column('jsonb', { nullable: true })
  parameters: Record<string, any>;

  @Column('jsonb', { nullable: true })
  objective_weights: Record<string, number>;

  @Column('jsonb', { nullable: true })
  solver_config: SolverConfig;

  @Column('jsonb', { nullable: true })
  solution: Solution;

  @Column('jsonb', { nullable: true })
  solver_info: SolverInfo;

  @Column('jsonb', { nullable: true })
  dual_values: DualValue[];

  @Column('jsonb', { nullable: true })
  reduced_costs: ReducedCost[];

  @Column('jsonb', { nullable: true })
  sensitivity: SensitivityAnalysis;

  @Column('jsonb', { nullable: true })
  sensitivity_analysis: SensitivityAnalysis;

  @Column('jsonb', { nullable: true })
  scenarios: ScenarioResult[];

  @Column('jsonb', { nullable: true })
  scenario_results: ScenarioRunResult[];

  @Column('jsonb', { nullable: true })
  solver_log: SolverLogEntry[];

  @Column('jsonb', { nullable: true })
  metadata: Record<string, any>;

  @Column('jsonb', { nullable: true })
  tags: string[];

  @Column('timestamp', { nullable: true })
  started_at: Date;

  @Column('timestamp', { nullable: true })
  completed_at: Date;

  @Column('bigint', { nullable: true })
  solve_time_ms: string;

  @Column('int', { default: 0 })
  iterations: number;

  @Column('int', { default: 0 })
  nodes_explored: number;

  @Column('decimal', { precision: 10, scale: 5, nullable: true })
  optimality_gap: string;

  @Column('text', { nullable: true })
  error_message: string;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}

export interface Solution {
  status?: 'optimal' | 'feasible' | 'infeasible' | 'unbounded' | 'optimal_inaccurate' | 'objective_limit' | 'node_limit' | 'time_limit' | 'solution_limit' | 'interrupted';
  objective_value: number;
  variable_values: Record<string, number>;
  constraint_values?: Record<string, number>;
  constraint_slacks?: Record<string, number>;
  dual_values?: Record<string, number>;
  reduced_costs?: Record<string, number>;
  basis_status?: Record<string, 'basic' | 'nonbasic_lower' | 'nonbasic_upper' | 'superbasic'>;
  is_optimal: boolean;
  is_feasible: boolean;
  solver_info: SolverInfo;
}

export interface SolverInfo {
  solver: string;
  version: string;
  iterations: number;
  nodes_explored?: number;
  gap?: number;
  solve_time_ms: number;
  memory_mb?: number;
}

export interface DualValue {
  constraint: string;
  value: number;
  significance: number;
}

export interface ReducedCost {
  variable: string;
  value: number;
  significance: number;
}

export interface SensitivityAnalysis {
  objective_coefficient_ranges?: ObjectiveCoefficientRange[];
  rhs_ranges?: RHSRange[];
  shadow_prices?: Record<string, number>;
  reduced_costs?: Record<string, number>;
  constraint_ranges?: Record<string, unknown>;
  variable_ranges?: Record<string, unknown>;
}

export interface ObjectiveCoefficientRange {
  variable: string;
  current_coefficient: number;
  lower_bound: number;
  upper_bound: number;
}

export interface RHSRange {
  constraint: string;
  current_rhs: number;
  lower_bound: number;
  upper_bound: number;
}

export interface ScenarioResult {
  name: string;
  description: string;
  parameter_changes: Record<string, number>;
  objective_value: number;
  variable_changes: Record<string, number>;
  feasibility: boolean;
  feasibility_gap?: number;
}

export interface ScenarioRunResult {
  name: string;
  parameter_changes: Record<string, any>;
  solution: Solution;
  comparison: {
    objective_change: number;
    variable_changes: Record<string, number>;
  };
}

export interface OptimizationResult {
  optimization: Optimization;
  solution: Solution;
  insights: string[];
  recommendations: string[];
}

export interface SolverLogEntry {
  timestamp: string;
  iteration: number;
  objective_value: number;
  best_bound: number;
  gap: number;
  nodes: number;
  solutions: number;
  status: string;
  message?: string;
}
