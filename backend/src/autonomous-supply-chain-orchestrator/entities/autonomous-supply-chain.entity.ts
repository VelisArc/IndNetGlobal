import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
  OneToMany,
  ManyToOne,
  JoinColumn,
} from 'typeorm';

export enum OrchestrationStatus {
  PENDING = 'pending',
  PLANNING = 'planning',
  EXECUTING = 'executing',
  MONITORING = 'monitoring',
  COMPLETED = 'completed',
  FAILED = 'failed',
  CANCELLED = 'cancelled',
  REQUIRES_APPROVAL = 'requires_approval',
}

export enum DecisionType {
  SOURCING = 'sourcing',
  INVENTORY = 'inventory',
  LOGISTICS = 'logistics',
  PRODUCTION = 'production',
  DEMAND = 'demand',
  RISK = 'risk',
  COST = 'cost',
  SUSTAINABILITY = 'sustainability',
}

export enum ActionType {
  CREATE_PO = 'create_po',
  ADJUST_INVENTORY = 'adjust_inventory',
  REROUTE_SHIPMENT = 'reroute_shipment',
  CHANGE_PRODUCTION = 'change_production',
  UPDATE_FORECAST = 'update_forecast',
  TRIGGER_ALERT = 'trigger_alert',
  NEGOTIATE_CONTRACT = 'negotiate_contract',
  SWITCH_SUPPLIER = 'switch_supplier',
  ALLOCATE_CAPACITY = 'allocate_capacity',
  OPTIMIZE_COST = 'optimize_cost',
}

export enum ExecutionMode {
  AUTONOMOUS = 'autonomous',
  SEMI_AUTONOMOUS = 'semi_autonomous',
  HUMAN_IN_LOOP = 'human_in_loop',
  MANUAL = 'manual',
}

@Entity('asco_orchestration_plans')
@Index(['name'], { unique: true })
@Index(['status'])
@Index(['scope', 'status'])
export class OrchestrationPlanEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ length: 255 })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({
    type: 'enum',
    enum: ['end_to_end', 'procurement', 'inventory', 'logistics', 'production', 'demand_planning', 'risk_management'],
  })
  scope: string;

  @Column({
    type: 'enum',
    enum: OrchestrationStatus,
    default: OrchestrationStatus.PENDING,
  })
  status: OrchestrationStatus;

  @Column({ type: 'jsonb', nullable: true })
  objectives: Array<{
    id: string;
    type: 'cost' | 'service_level' | 'inventory' | 'sustainability' | 'risk' | 'speed' | 'quality';
    target: number;
    weight: number;
    unit: string;
    currentValue?: number;
  }>;

  @Column({ type: 'jsonb', nullable: true })
  constraints: Array<{
    id: string;
    type: 'budget' | 'capacity' | 'lead_time' | 'compliance' | 'contract' | 'sustainability' | 'risk';
    expression: string;
    severity: 'hard' | 'soft';
    penalty?: number;
  }>;

  @Column({ type: 'jsonb', nullable: true })
  timeHorizon: {
    start: Date;
    end: Date;
    granularity: 'hour' | 'day' | 'week' | 'month';
    replanningFrequency: string; // cron expression
  };

  @Column({ type: 'jsonb', nullable: true })
  executionConfig: {
    mode: ExecutionMode;
    autoApproveThreshold?: number; // confidence score 0-1
    maxParallelActions?: number;
    rollbackOnFailure?: boolean;
    notificationChannels?: string[];
    escalationRules?: Array<{
      condition: string;
      action: 'notify' | 'pause' | 'escalate' | 'rollback';
      recipients: string[];
    }>;
  };

  @Column({ type: 'jsonb', nullable: true })
  metadata: {
    createdBy?: string;
    approvedBy?: string;
    version?: string;
    tags?: string[];
    businessContext?: string;
  };

  @Column({ type: 'jsonb', nullable: true })
  statistics: {
    totalDecisions?: number;
    autonomousDecisions?: number;
    humanDecisions?: number;
    avgConfidence?: number;
    costSavings?: number;
    serviceLevelImprovement?: number;
    executionTimeMs?: number;
  };

  @Column({ nullable: true })
  startedAt: Date;

  @Column({ nullable: true })
  completedAt: Date;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;

  @Column({ nullable: true })
  deletedAt: Date;

  // Relations
  @OneToMany(() => OrchestrationDecisionEntity, (decision) => decision.plan)
  decisions: OrchestrationDecisionEntity[];

  @OneToMany(() => OrchestrationActionEntity, (action) => action.plan)
  actions: OrchestrationActionEntity[];

  @OneToMany(() => OrchestrationExecutionEntity, (execution) => execution.plan)
  executions: OrchestrationExecutionEntity[];
}

@Entity('asco_orchestration_decisions')
@Index(['planId', 'status'])
@Index(['planId', 'type'])
@Index(['planId', 'createdAt'])
export class OrchestrationDecisionEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'planId' })
  planId: string;

  @Column({
    type: 'enum',
    enum: DecisionType,
  })
  type: DecisionType;

  @Column({ length: 500 })
  title: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ type: 'jsonb' })
  context: Record<string, any>; // Current state, forecasts, constraints

  @Column({ type: 'jsonb' })
  options: Array<{
    id: string;
    name: string;
    description: string;
    predictedOutcomes: Record<string, number>;
    confidence: number;
    riskScore: number;
    cost: number;
    feasibility: number;
  }>;

  @Column({ type: 'jsonb', nullable: true })
  selectedOption: {
    id: string;
    reason: string;
    confidence: number;
    approvedBy?: string;
    approvedAt?: Date;
  };

  @Column({ type: 'jsonb', nullable: true })
  aiReasoning: {
    model: string;
    prompt: string;
    response: string;
    confidence: number;
    factors: Array<{ factor: string; weight: number; value: number }>;
  };

  @Column({
    type: 'enum',
    enum: ['pending', 'analyzing', 'recommended', 'approved', 'rejected', 'executed', 'failed'],
    default: 'pending',
  })
  status: string;

  @Column({ type: 'jsonb', nullable: true })
  humanReview: {
    reviewerId?: string;
    reviewerName?: string;
    comment?: string;
    reviewedAt?: Date;
    overrideReason?: string;
  };

  @Column({ nullable: true })
  executedAt: Date;

  @CreateDateColumn({ name: 'createdAt' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updatedAt' })
  updatedAt: Date;

  // Relations
  @ManyToOne(() => OrchestrationPlanEntity, (plan) => plan.decisions, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'planId' })
  plan: OrchestrationPlanEntity;

  @OneToMany(() => OrchestrationActionEntity, (action) => action.decision)
  actions: OrchestrationActionEntity[];
}

@Entity('asco_orchestration_actions')
@Index(['planId', 'status'])
@Index(['planId', 'type'])
@Index(['decisionId'])
export class OrchestrationActionEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'planId' })
  planId: string;

  @Column({ name: 'decisionId', nullable: true })
  decisionId: string;

  @Column({
    type: 'enum',
    enum: ActionType,
  })
  type: ActionType;

  @Column({ length: 500 })
  title: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ type: 'jsonb' })
  parameters: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  targetSystems: Array<{
    system: string;
    endpoint: string;
    method: string;
    payload: Record<string, any>;
    authentication?: Record<string, any>;
  }>;

  @Column({
    type: 'enum',
    enum: ['pending', 'queued', 'executing', 'completed', 'failed', 'rolled_back', 'cancelled'],
    default: 'pending',
  })
  status: string;

  @Column({ type: 'jsonb', nullable: true })
  executionResult: {
    success: boolean;
    response?: Record<string, any>;
    error?: string;
    durationMs?: number;
    retries?: number;
  };

  @Column({ type: 'jsonb', nullable: true })
  rollbackPlan: {
    actions: Array<{
      type: ActionType;
      parameters: Record<string, any>;
    }>;
    triggered: boolean;
    triggeredAt?: Date;
  };

  @Column({ nullable: true })
  scheduledAt: Date;

  @Column({ nullable: true })
  startedAt: Date;

  @Column({ nullable: true })
  completedAt: Date;

  @Column({ type: 'jsonb', nullable: true })
  metadata: {
    priority?: 'low' | 'medium' | 'high' | 'critical';
    dependencies?: string[]; // action IDs
    tags?: string[];
    costEstimate?: number;
  };

  @CreateDateColumn({ name: 'createdAt' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updatedAt' })
  updatedAt: Date;

  // Relations
  @ManyToOne(() => OrchestrationPlanEntity, (plan) => plan.actions, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'planId' })
  plan: OrchestrationPlanEntity;

  @ManyToOne(() => OrchestrationDecisionEntity, (decision) => decision.actions, { onDelete: 'SET NULL' })
  @JoinColumn({ name: 'decisionId' })
  decision: OrchestrationDecisionEntity;
}

@Entity('asco_orchestration_executions')
@Index(['planId', 'status'])
@Index(['planId', 'startedAt'])
export class OrchestrationExecutionEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'planId' })
  planId: string;

  @Column({
    type: 'enum',
    enum: ['scheduled', 'triggered', 'manual', 'continuous'],
  })
  triggerType: string;

  @Column({
    type: 'enum',
    enum: ['running', 'completed', 'failed', 'cancelled', 'partial'],
    default: 'running',
  })
  status: string;

  @Column({ type: 'jsonb', nullable: true })
  inputParameters: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  results: {
    decisionsMade?: number;
    actionsExecuted?: number;
    actionsSuccessful?: number;
    actionsFailed?: number;
    objectivesAchieved?: Record<string, boolean>;
    kpiChanges?: Record<string, { before: number; after: number; change: number }>;
    costImpact?: number;
    riskImpact?: number;
  };

  @Column({ type: 'jsonb', nullable: true })
  errorInfo: {
    message?: string;
    failedDecisionId?: string;
    failedActionId?: string;
    recoveryAction?: string;
  };

  @Column({ name: 'startedAt' })
  startedAt: Date;

  @Column({ name: 'completedAt', nullable: true })
  completedAt: Date;

  @Column({ name: 'durationMs', nullable: true })
  durationMs: number;

  @CreateDateColumn({ name: 'createdAt' })
  createdAt: Date;

  // Relations
  @ManyToOne(() => OrchestrationPlanEntity, (plan) => plan.executions, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'planId' })
  plan: OrchestrationPlanEntity;
}

@Entity('asco_supply_chain_state')
@Index(['entityType', 'entityId'])
@Index(['timestamp'])
export class SupplyChainStateEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ length: 100, name: 'entityType' })
  entityType: string; // supplier, warehouse, product, route, facility, etc;

  @Column({ length: 255, name: 'entityId' })
  entityId: string;

  @Column({ type: 'jsonb' })
  state: Record<string, any>; // Current state snapshot

  @Column({ type: 'jsonb', nullable: true })
  metrics: Record<string, number>; // KPIs

  @Column({ type: 'jsonb', nullable: true })
  alerts: Array<{
    id: string;
    type: string;
    severity: 'info' | 'warning' | 'critical';
    message: string;
    acknowledged: boolean;
  }>;

  @Column({ type: 'jsonb', nullable: true })
  predictions: Record<string, any>; // ML predictions

  @Column({ type: 'timestamp with time zone', name: 'timestamp', default: () => 'CURRENT_TIMESTAMP' })
  timestamp: Date;

  @CreateDateColumn({ name: 'createdAt' })
  createdAt: Date;
}

@Entity('asco_optimization_models')
@Index(['name'], { unique: true })
@Index(['type', 'status'])
export class OptimizationModelEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ length: 255 })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({
    type: 'enum',
    enum: ['linear', 'integer', 'mixed_integer', 'nonlinear', 'stochastic', 'reinforcement_learning', 'genetic_algorithm', 'simulation'],
  })
  type: string;

  @Column({
    type: 'enum',
    enum: ['draft', 'training', 'validated', 'deployed', 'deprecated'],
    default: 'draft',
  })
  status: string;

  @Column({ type: 'jsonb', nullable: true })
  formulation: {
    objective: string; // maximize/minimize expression
    variables: Array<{
      name: string;
      type: 'continuous' | 'integer' | 'binary';
      lowerBound?: number;
      upperBound?: number;
    }>;
    constraints: Array<{
      name: string;
      expression: string;
      type: 'equality' | 'inequality';
    }>;
  };

  @Column({ type: 'jsonb', nullable: true })
  trainingConfig: {
    algorithm: string;
    hyperparameters: Record<string, any>;
    trainingData?: string; // reference to dataset
    validationData?: string;
  };

  @Column({ type: 'jsonb', nullable: true })
  performance: {
    objectiveValue?: number;
    solveTimeMs?: number;
    gap?: number;
    iterations?: number;
    validationScore?: number;
  };

  @Column({ type: 'jsonb', nullable: true })
  metadata: {
    createdBy?: string;
    version?: string;
    tags?: string[];
    businessContext?: string;
  };

  @Column({ nullable: true })
  deployedAt: Date;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;

  @Column({ nullable: true })
  deletedAt: Date;
}

@Entity('asco_digital_twin_scenarios')
@Index(['name'])
@Index(['status'])
export class DigitalTwinScenarioEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ length: 255 })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({
    type: 'enum',
    enum: ['what_if', 'stress_test', 'optimization', 'simulation', 'forecast'],
  })
  type: string;

  @Column({ type: 'jsonb' })
  configuration: {
    timeHorizon: { start: Date; end: Date; step: string };
    initialState: Record<string, any>;
    perturbations: Array<{
      target: string;
      type: 'parameter_change' | 'event' | 'disruption' | 'policy_change';
      magnitude: number;
      probability?: number;
      timing?: Date;
    }>;
    models: string[]; // optimization model IDs
  };

  @Column({
    type: 'enum',
    enum: ['pending', 'running', 'completed', 'failed'],
    default: 'pending',
  })
  status: string;

  @Column({ type: 'jsonb', nullable: true })
  results: {
    trajectories: Record<string, any[]>; // variable -> time series
    kpis: Record<string, any>;
    insights: string[];
    recommendations: string[];
  };

  @Column({ nullable: true })
  startedAt: Date;

  @Column({ nullable: true })
  completedAt: Date;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;

  @Column({ nullable: true })
  deletedAt: Date;
}