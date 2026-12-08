import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
} from 'typeorm';

export enum ScenarioType {
  WHAT_IF = 'what_if',
  MONTE_CARLO = 'monte_carlo',
  STRESS_TEST = 'stress_test',
  SENSITIVITY = 'sensitivity',
  OPTIMIZATION = 'optimization',
  FORECAST = 'forecast',
  CONTINGENCY = 'contingency',
}

export enum ScenarioStatus {
  DRAFT = 'draft',
  RUNNING = 'running',
  COMPLETED = 'completed',
  FAILED = 'failed',
  ARCHIVED = 'archived',
}

export enum ScenarioScope {
  PROCUREMENT = 'procurement',
  INVENTORY = 'inventory',
  SUPPLY_CHAIN = 'supply_chain',
  FINANCE = 'finance',
  SALES = 'sales',
  OPERATIONS = 'operations',
  LOGISTICS = 'logistics',
  MANUFACTURING = 'manufacturing',
  ENTERPRISE_WIDE = 'enterprise_wide',
  CROSS_FUNCTIONAL = 'cross_functional',
}

@Entity('predictive_scenarios')
@Index(['organization_id', 'scenario_type'])
@Index(['organization_id', 'status'])
@Index(['organization_id', 'scope'])
@Index(['created_by'])
export class PredictiveScenarioEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'organization_id' })
  organization_id: string;

  @Column({ name: 'name', length: 300 })
  name: string;

  @Column({ name: 'description', type: 'text', nullable: true })
  description: string;

  @Column({
    name: 'scenario_type',
    type: 'enum',
    enum: ScenarioType,
  })
  scenario_type: ScenarioType;

  @Column({
    name: 'scope',
    type: 'enum',
    enum: ScenarioScope,
  })
  scope: ScenarioScope;

  @Column({
    name: 'status',
    type: 'enum',
    enum: ScenarioStatus,
    default: ScenarioStatus.DRAFT,
  })
  status: ScenarioStatus;

  @Column({ name: 'base_assumptions', type: 'jsonb', default: {} })
  base_assumptions: Record<string, any>;

  @Column({ name: 'variable_parameters', type: 'jsonb', default: [] })
  variable_parameters: Array<{
    name: string;
    type: 'continuous' | 'discrete' | 'categorical';
    min?: number;
    max?: number;
    values?: any[];
    distribution?: 'uniform' | 'normal' | 'triangular' | 'beta';
    distribution_params?: Record<string, number>;
    correlation_with?: Array<{ parameter: string; coefficient: number }>;
  }>;

  @Column({ name: 'constraints', type: 'jsonb', default: [] })
  constraints: Array<{
    expression: string;
    type: 'hard' | 'soft';
    penalty?: number;
  }>;

  @Column({ name: 'objectives', type: 'jsonb', default: [] })
  objectives: Array<{
    name: string;
    expression: string;
    direction: 'maximize' | 'minimize' | 'target';
    weight: number;
    target_value?: number;
  }>;

  @Column({ name: 'simulation_config', type: 'jsonb', default: {} })
  simulation_config: Record<string, any>;

  @Column({ name: 'iterations', type: 'int', default: 10000 })
  iterations: number;

  @Column({ name: 'random_seed', type: 'int', nullable: true })
  random_seed: number;

  @Column({ name: 'parallel_workers', type: 'int', default: 4 })
  parallel_workers: number;

  @Column({ name: 'timeout_minutes', type: 'int', default: 60 })
  timeout_minutes: number;

  @Column({ name: 'results', type: 'jsonb', nullable: true })
  results: Record<string, any>;

  @Column({ name: 'summary_statistics', type: 'jsonb', nullable: true })
  summary_statistics: Record<string, any>;

  @Column({ name: 'percentiles', type: 'jsonb', nullable: true })
  percentiles: Record<string, Record<string, number>>;

  @Column({ name: 'optimal_parameters', type: 'jsonb', nullable: true })
  optimal_parameters: Record<string, any>;

  @Column({ name: 'pareto_frontier', type: 'jsonb', nullable: true })
  pareto_frontier: any[];

  @Column({ name: 'sensitivity_analysis', type: 'jsonb', nullable: true })
  sensitivity_analysis: Record<string, any>;

  @Column({ name: 'risk_metrics', type: 'jsonb', nullable: true })
  risk_metrics: Record<string, any>;

  @Column({ name: 'convergence_data', type: 'jsonb', nullable: true })
  convergence_data: Record<string, any>;

  @Column({ name: 'execution_time_seconds', type: 'decimal', precision: 10, scale: 3, nullable: true })
  execution_time_seconds: number;

  @Column({ name: 'completed_iterations', type: 'int', default: 0 })
  completed_iterations: number;

  @Column({ name: 'failed_iterations', type: 'int', default: 0 })
  failed_iterations: number;

  @Column({ name: 'started_at', type: 'timestamptz', nullable: true })
  started_at: Date;

  @Column({ name: 'completed_at', type: 'timestamptz', nullable: true })
  completed_at: Date;

  @Column({ name: 'error_message', type: 'text', nullable: true })
  error_message: string;

  @Column({ name: 'tags', type: 'jsonb', default: [] })
  tags: string[];

  @Column({ name: 'metadata', type: 'jsonb', default: {} })
  metadata: Record<string, any>;

  @Column({ name: 'is_template', default: false })
  is_template: boolean;

  @Column({ name: 'template_id', nullable: true })
  template_id: string;

  @Column({ name: 'version', type: 'int', default: 1 })
  version: number;

  @Column({ name: 'parent_scenario_id', nullable: true })
  parent_scenario_id: string;

  @Column({ name: 'created_by', nullable: true })
  created_by: string;

  @Column({ name: 'updated_by', nullable: true })
  updated_by: string;

  @CreateDateColumn({ name: 'created_at' })
  created_at: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updated_at: Date;

  @Column({ name: 'shared_with', type: 'jsonb', default: [] })
  shared_with: string[];

  @Column({ name: 'annotations', type: 'jsonb', default: [] })
  annotations: Array<{
    user_id: string;
    text: string;
    timestamp: Date;
    parameter_context?: Record<string, any>;
  }>;
}