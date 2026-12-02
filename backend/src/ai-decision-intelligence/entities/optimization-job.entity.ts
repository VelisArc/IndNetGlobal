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

export enum OptimizationType {
  LINEAR_PROGRAMMING = 'linear_programming',
  INTEGER_PROGRAMMING = 'integer_programming',
  MIXED_INTEGER_PROGRAMMING = 'mixed_integer_programming',
  QUADRATIC_PROGRAMMING = 'quadratic_programming',
  NONLINEAR_OPTIMIZATION = 'nonlinear_optimization',
  MULTI_OBJECTIVE = 'multi_objective',
  STOCHASTIC_OPTIMIZATION = 'stochastic_optimization',
  ROBUST_OPTIMIZATION = 'robust_optimization',
  HEURISTIC = 'heuristic',
  METAHEURISTIC = 'metaheuristic',
  GENETIC_ALGORITHM = 'genetic_algorithm',
  SIMULATED_ANNEALING = 'simulated_annealing',
  PARTICLE_SWARM = 'particle_swarm',
  ANT_COLONY = 'ant_colony',
  REINFORCEMENT_LEARNING = 'reinforcement_learning',
  BAYESIAN_OPTIMIZATION = 'bayesian_optimization',
}

export enum OptimizationStatus {
  DRAFT = 'draft',
  QUEUED = 'queued',
  RUNNING = 'running',
  COMPLETED = 'completed',
  FAILED = 'failed',
  CANCELLED = 'cancelled',
  PARTIAL = 'partial',
}

export enum OptimizationDomain {
  PROCUREMENT = 'procurement',
  INVENTORY = 'inventory',
  LOGISTICS = 'logistics',
  PRODUCTION = 'production',
  WORKFORCE = 'workforce',
  FINANCE = 'finance',
  SUPPLIER_MANAGEMENT = 'supplier_management',
  CONTRACT_MANAGEMENT = 'contract_management',
  SUSTAINABILITY = 'sustainability',
  NETWORK_DESIGN = 'network_design',
  MULTI_DOMAIN = 'multi_domain',
}

export interface OptimizationProblem {
  domain: OptimizationDomain;
  variables: Array<{
    name: string;
    type: 'continuous' | 'integer' | 'binary' | 'categorical';
    lowerBound?: number;
    upperBound?: number;
    categories?: string[];
    initialValue?: any;
  }>;
  objectives: Array<{
    name: string;
    expression: string;
    direction: 'minimize' | 'maximize';
    weight: number;
    target?: number;
  }>;
  constraints: Array<{
    name: string;
    expression: string;
    type: 'equality' | 'inequality_leq' | 'inequality_geq';
    penalty?: number;
    isHard: boolean;
  }>;
  parameters: Record<string, any>;
  dataSources: Array<{
    name: string;
    type: 'database' | 'api' | 'file' | 'manual';
    query?: string;
    endpoint?: string;
    refreshRate?: string;
  }>;
}

export interface OptimizationSolution {
  variables: Record<string, any>;
  objectives: Record<string, number>;
  constraintViolations: Array<{
    constraint: string;
    violation: number;
    isHard: boolean;
  }>;
  feasibility: boolean;
  optimalityGap?: number;
  solverStatus: 'optimal' | 'feasible' | 'infeasible' | 'unbounded' | 'time_limit' | 'iteration_limit' | 'unknown';
  iterations: number;
  solveTimeMs: number;
  dualValues?: Record<string, number>;
  reducedCosts?: Record<string, number>;
  basisStatus?: Record<string, string>;
}

export interface OptimizationResults {
  bestSolution: OptimizationSolution;
  alternativeSolutions: OptimizationSolution[];
  paretoFrontier?: OptimizationSolution[];
  convergenceHistory: Array<{
    iteration: number;
    bestObjective: number;
    bestFeasibleObjective?: number;
    infeasibility: number;
  }>;
  sensitivityAnalysis?: Array<{
    constraint: string;
    shadowPrice: number;
    allowableIncrease: number;
    allowableDecrease: number;
  }>;
  scenarioAnalysis?: Array<{
    scenario: string;
    solution: OptimizationSolution;
    probability: number;
  }>;
  robustnessMetrics?: {
    worstCaseObjective: number;
    expectedObjective: number;
    stdDevObjective: number;
    cvObjective: number;
  };
}

@Entity('ai_optimization_jobs')
@Index(['organization_id', 'status'])
@Index(['organization_id', 'type'])
@Index(['organization_id', 'domain'])
@Index(['organization_id', 'model_id'])
@Index(['organization_id', 'created_at'])
export class OptimizationJob {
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
    enum: OptimizationType,
  })
  type: OptimizationType;

  @Column({
    name: 'domain',
    type: 'enum',
    enum: OptimizationDomain,
  })
  domain: OptimizationDomain;

  @Column({
    name: 'status',
    type: 'enum',
    enum: OptimizationStatus,
    default: OptimizationStatus.DRAFT,
  })
  status: OptimizationStatus;

  @Column({ name: 'name', length: 255 })
  name: string;

  @Column({ name: 'description', type: 'text', nullable: true })
  description: string;

  @Column({ name: 'problem', type: 'jsonb' })
  problem: OptimizationProblem;

  @Column({ name: 'results', type: 'jsonb', nullable: true })
  results: OptimizationResults;

  @Column({ name: 'solver_config', type: 'jsonb', nullable: true })
  solver_config: {
    solver: 'cbc' | 'glpk' | 'gurobi' | 'cplex' | 'xpress' | 'scip' | 'ortools' | 'custom';
    options: Record<string, any>;
    timeLimitSeconds?: number;
    iterationLimit?: number;
    mipGap?: number;
    threads?: number;
    presolve?: boolean;
    heuristics?: boolean;
    cuts?: boolean;
  };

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

  @Column({ name: 'best_objective', type: 'decimal', precision: 20, scale: 6, nullable: true })
  best_objective: number;

  @Column({ name: 'tags', type: 'text', array: true, default: [] })
  tags: string[];

  @Column({ name: 'metadata', type: 'jsonb', nullable: true })
  metadata: Record<string, any>;

  @CreateDateColumn({ name: 'created_at' })
  created_at: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updated_at: Date;
}