import {
  Entity,
  Column,
  PrimaryGeneratedColumn,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
  ManyToOne,
  JoinColumn,
} from 'typeorm';
import { Organization } from '../../iam/entities/organization.entity';
import { User } from '../../iam/entities/user.entity';
import { DecisionModel } from './decision-model.entity';

export enum SimulationType {
  WHAT_IF_ANALYSIS = 'what_if_analysis',
  MONTE_CARLO = 'monte_carlo',
  STRESS_TEST = 'stress_test',
  SENSITIVITY_ANALYSIS = 'sensitivity_analysis',
  SCENARIO_PLANNING = 'scenario_planning',
  OPTIMIZATION = 'optimization',
  BACKTESTING = 'backtesting',
  COUNTERFACTUAL = 'counterfactual',
}

export enum SimulationStatus {
  DRAFT = 'draft',
  QUEUED = 'queued',
  RUNNING = 'running',
  COMPLETED = 'completed',
  FAILED = 'failed',
  CANCELLED = 'cancelled',
}

export interface SimulationParameters {
  baseScenario: Record<string, any>;
  variables: Array<{
    name: string;
    type: 'continuous' | 'discrete' | 'categorical';
    distribution?: 'uniform' | 'normal' | 'lognormal' | 'triangular' | 'beta' | 'custom';
    min?: number;
    max?: number;
    mean?: number;
    stdDev?: number;
    categories?: Array<{ value: any; probability: number }>;
    correlation?: Record<string, number>;
  }>;
  constraints: Array<{
    expression: string;
    type: 'hard' | 'soft';
    penalty?: number;
  }>;
  objectives: Array<{
    name: string;
    expression: string;
    direction: 'maximize' | 'minimize' | 'target';
    target?: number;
    weight: number;
  }>;
  iterations?: number;
  confidenceLevel?: number;
  randomSeed?: number;
  parallelism?: number;
  timeoutMinutes?: number;
}

export interface SimulationResults {
  summary: {
    totalIterations: number;
    successfulIterations: number;
    failedIterations: number;
    executionTimeMs: number;
    randomSeedUsed: number;
  };
  objectives: Array<{
    name: string;
    mean: number;
    stdDev: number;
    min: number;
    max: number;
    percentiles: Record<string, number>;
    probabilityOfSuccess: number;
  }>;
  variables: Array<{
    name: string;
    mean: number;
    stdDev: number;
    min: number;
    max: number;
    sensitivity: number;
    importance: number;
  }>;
  correlations: Array<{
    variable1: string;
    variable2: string;
    correlation: number;
  }>;
  scenarios: Array<{
    id: string;
    name: string;
    parameters: Record<string, any>;
    objectives: Record<string, number>;
    probability: number;
    rank: number;
  }>;
  riskMetrics?: {
    var95: number;
    var99: number;
    cvar95: number;
    cvar99: number;
    maxDrawdown: number;
    probabilityOfLoss: number;
  };
  convergence?: {
    converged: boolean;
    iterationsToConverge: number;
    gelmanRubin?: number;
  };
}

export interface SimulationComparison {
  baselineScenarioId: string;
  comparisonScenarioIds: string[];
  metrics: Array<{
    name: string;
    baseline: number;
    comparisons: Array<{ scenarioId: string; value: number; delta: number; deltaPercent: number }>;
  }>;
  tradeoffs: Array<{
    metric1: string;
    metric2: string;
    paretoFrontier: Array<{ scenarioId: string; metric1: number; metric2: number }>;
  }>;
}

@Entity('ai_scenario_simulations')
@Index(['organization_id', 'status'])
@Index(['organization_id', 'type'])
@Index(['organization_id', 'model_id'])
@Index(['organization_id', 'created_at'])
export class ScenarioSimulation {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'organization_id', type: 'uuid' })
  organization_id: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ name: 'model_id', type: 'uuid', nullable: true })
  model_id: string;

  @ManyToOne(() => DecisionModel, { nullable: true })
  @JoinColumn({ name: 'model_id' })
  model: DecisionModel;

  @Column({
    name: 'type',
    type: 'enum',
    enum: SimulationType,
  })
  type: SimulationType;

  @Column({
    name: 'status',
    type: 'enum',
    enum: SimulationStatus,
    default: SimulationStatus.DRAFT,
  })
  status: SimulationStatus;

  @Column({ name: 'name', length: 255 })
  name: string;

  @Column({ name: 'description', type: 'text', nullable: true })
  description: string;

  @Column({ name: 'parameters', type: 'jsonb' })
  parameters: SimulationParameters;

  @Column({ name: 'results', type: 'jsonb', nullable: true })
  results: SimulationResults;

  @Column({ name: 'comparison', type: 'jsonb', nullable: true })
  comparison: SimulationComparison;

  @Column({ name: 'created_by', type: 'uuid' })
  created_by: string;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'created_by' })
  creator: User;

  @Column({ name: 'started_at', type: 'timestamptz', nullable: true })
  started_at: Date;

  @Column({ name: 'completed_at', type: 'timestamptz', nullable: true })
  completed_at: Date;

  @Column({ name: 'error_message', type: 'text', nullable: true })
  error_message: string;

  @Column({ name: 'progress', type: 'int', default: 0 })
  progress: number;

  @Column({ name: 'current_iteration', type: 'int', default: 0 })
  current_iteration: number;

  @Column({ name: 'tags', type: 'text', array: true, default: [] })
  tags: string[];

  @Column({ name: 'metadata', type: 'jsonb', nullable: true })
  metadata: Record<string, any>;

  @CreateDateColumn({ name: 'created_at' })
  created_at: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updated_at: Date;
}