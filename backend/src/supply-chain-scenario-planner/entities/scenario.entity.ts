import {
  Entity,
  Column,
  PrimaryGeneratedColumn,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
  ManyToOne,
  JoinColumn,
  OneToMany,
} from 'typeorm';
import { Organization } from '../../iam/entities/organization.entity';
import { User } from '../../iam/entities/user.entity';

export enum ScenarioType {
  SUPPLY_DISRUPTION = 'supply_disruption',
  DEMAND_SPIKE = 'demand_spike',
  COST_INCREASE = 'cost_increase',
  NEW_MARKET = 'new_market',
  REGULATORY = 'regulatory',
  SUSTAINABILITY = 'sustainability',
  DEMAND_SHOCK = 'demand_shock',
  PRICE_SPIKE = 'price_spike',
  CAPACITY_CONSTRAINT = 'capacity_constraint',
  LOGISTICS_BREAKDOWN = 'logistics_breakdown',
  REGULATORY_CHANGE = 'regulatory_change',
  GEOPOLITICAL_EVENT = 'geopolitical_event',
  NATURAL_DISASTER = 'natural_disaster',
  CYBER_ATTACK = 'cyber_attack',
  PANDEMIC = 'pandemic',
  CURRENCY_FLUCTUATION = 'currency_fluctuage',
  TRADE_POLICY_CHANGE = 'trade_policy_change',
  SUPPLIER_BANKRUPTCY = 'supplier_bankruptcy',
  QUALITY_CRISIS = 'quality_crisis',
  CUSTOM = 'custom',
}

export enum ScenarioStatus {
  DRAFT = 'draft',
  ACTIVE = 'active',
  RUNNING = 'running',
  COMPLETED = 'completed',
  FAILED = 'failed',
  ARCHIVED = 'archived',
}

export enum ScenarioSeverity {
  LOW = 'low',
  MEDIUM = 'medium',
  HIGH = 'high',
  CRITICAL = 'critical',
}

export enum TimeHorizon {
  IMMEDIATE = 'immediate',
  SHORT_TERM = 'short_term',
  MEDIUM_TERM = 'medium_term',
  LONG_TERM = 'long_term',
  STRATEGIC = 'strategic',
  QUARTERLY = 'quarterly',
  ANNUAL = 'annual',
}

@Entity('supply_chain_scenarios')
@Index(['organizationId', 'scenarioType', 'status'])
@Index(['organizationId', 'createdAt'])
@Index(['organizationId', 'name'])
export class SupplyChainScenario {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  @Index()
  organizationId: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ type: 'varchar', length: 255 })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ type: 'enum', enum: ScenarioType })
  scenarioType: ScenarioType;

  @Column({ type: 'enum', enum: ScenarioStatus, default: ScenarioStatus.DRAFT })
  status: ScenarioStatus;

  @Column({ type: 'enum', enum: ScenarioSeverity })
  severity: ScenarioSeverity;

  @Column({ type: 'enum', enum: TimeHorizon })
  timeHorizon: TimeHorizon;

  @Column({ type: 'jsonb' })
  assumptions: Record<string, any>;

  @Column({ type: 'jsonb' })
  parameters: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  initialConditions: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  shockDefinition: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  results: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  impactAnalysis: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  mitigationStrategies: Array<{
    strategyId: string;
    name: string;
    description: string;
    category: 'sourcing' | 'inventory' | 'logistics' | 'production' | 'financial' | 'collaboration';
    priority: 'low' | 'medium' | 'high' | 'critical';
    estimatedCost: number;
    estimatedTimeToImplement: number; // days
    effectiveness: number; // 0-1
    riskReduction: number; // 0-1
    dependencies: string[];
    kpis: string[];
    owner: string;
    status: 'proposed' | 'approved' | 'in_progress' | 'implemented' | 'completed';
  }>;

  @Column({ type: 'jsonb', nullable: true })
  monteCarloResults: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  sensitivityAnalysis: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  stressTestResults: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  kpiImpacts: Record<string, {
    baseline: number;
    projected: number;
    changePercent: number;
    confidence: number;
  }>;

  @Column({ type: 'jsonb', nullable: true })
  affectedEntities: Array<{
    entityType: string;
    entityId: string;
    impactLevel: 'low' | 'medium' | 'high' | 'critical';
    impactMetrics: Record<string, number>;
  }>;

  @Column({ type: 'jsonb', nullable: true })
  supplyChainMap: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  networkAnalysis: Record<string, any>;

  @Column({ type: 'uuid', nullable: true })
  createdByUserId: string;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'created_by_user_id' })
  createdByUser: User;

  @Column({ type: 'uuid', nullable: true })
  lastRunByUserId: string;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'last_run_by_user_id' })
  lastRunByUser: User;

  @Column({ type: 'timestamp with time zone', nullable: true })
  lastRunAt: Date;

  @Column({ type: 'int', default: 0 })
  runCount: number;

  @Column({ type: 'int', nullable: true })
  lastRunDurationMs: number;

  @Column({ type: 'boolean', default: false })
  isTemplate: boolean;

  @Column({ type: 'uuid', nullable: true })
  templateId: string;

  @Column({ type: 'jsonb', nullable: true })
  tags: string[];

  @Column({ type: 'jsonb', nullable: true })
  metadata: Record<string, any>;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;

  @OneToMany(() => ScenarioRun, run => run.scenario)
  runs: ScenarioRun[];

  @OneToMany(() => ScenarioComparison, comparison => comparison.baseScenario)
  baseComparisons: ScenarioComparison[];

  @OneToMany(() => ScenarioComparison, comparison => comparison.comparisonScenario)
  comparisonComparisons: ScenarioComparison[];
}

@Entity('scenario_runs')
@Index(['organizationId', 'scenarioId', 'createdAt'])
@Index(['status'])
@Index(['runType'])
export class ScenarioRun {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  @Index()
  organizationId: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ type: 'uuid' })
  @Index()
  scenarioId: string;

  @ManyToOne(() => SupplyChainScenario, scenario => scenario.runs)
  @JoinColumn({ name: 'scenario_id' })
  scenario: SupplyChainScenario;

  @Column({ type: 'varchar', length: 50 })
  runId: string; // e.g., "RUN-2024-001"

  @Column({ type: 'enum', enum: ['full', 'quick', 'monte_carlo', 'sensitivity', 'stress_test'], default: 'full' })
  runType: string;

  @Column({ type: 'enum', enum: ['pending', 'running', 'completed', 'failed', 'cancelled'], default: 'pending' })
  status: string;

  @Column({ type: 'jsonb', nullable: true })
  inputParameters: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  results: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  kpiResults: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  executionLog: Array<{
    timestamp: Date;
    step: string;
    status: 'started' | 'completed' | 'failed' | 'warning';
    message: string;
    durationMs?: number;
  }>;

  @Column({ type: 'text', nullable: true })
  errorMessage: string;

  @Column({ type: 'jsonb', nullable: true })
  errorDetails: Record<string, any>;

  @Column({ type: 'int', nullable: true })
  durationMs: number;

  @Column({ type: 'jsonb', nullable: true })
  resourceUsage: Record<string, any>;

  @Column({ type: 'uuid', nullable: true })
  triggeredByUserId: string;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'triggered_by_user_id' })
  triggeredByUser: User;

  @Column({ type: 'timestamp with time zone', nullable: true })
  startedAt: Date;

  @Column({ type: 'timestamp with time zone', nullable: true })
  completedAt: Date;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}

@Entity('scenario_comparisons')
@Index(['organizationId', 'baseScenarioId'])
@Index(['organizationId', 'comparisonScenarioId'])
export class ScenarioComparison {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  @Index()
  organizationId: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ type: 'uuid' })
  @Index()
  baseScenarioId: string;

  @ManyToOne(() => SupplyChainScenario, scenario => scenario.baseComparisons)
  @JoinColumn({ name: 'base_scenario_id' })
  baseScenario: SupplyChainScenario;

  @Column({ type: 'uuid' })
  @Index()
  comparisonScenarioId: string;

  @ManyToOne(() => SupplyChainScenario, scenario => scenario.comparisonComparisons)
  @JoinColumn({ name: 'comparison_scenario_id' })
  comparisonScenario: SupplyChainScenario;

  @Column({ type: 'jsonb', nullable: true })
  differences: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  kpiDeltas: Record<string, {
    baseValue: number;
    comparisonValue: number;
    absoluteChange: number;
    percentChange: number;
  }>;

  @Column({ type: 'jsonb', nullable: true })
  recommendations: string[];

  @Column({ type: 'uuid', nullable: true })
  createdByUserId: string;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'created_by_user_id' })
  createdByUser: User;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}

@Entity('scenario_templates')
@Index(['organizationId', 'scenarioType'])
@Index(['isPublic'])
export class ScenarioTemplate {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  @Index()
  organizationId: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ type: 'varchar', length: 255 })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ type: 'enum', enum: ScenarioType })
  scenarioType: ScenarioType;

  @Column({ type: 'enum', enum: TimeHorizon })
  defaultTimeHorizon: TimeHorizon;

  @Column({ type: 'enum', enum: ScenarioSeverity })
  defaultSeverity: ScenarioSeverity;

  @Column({ type: 'jsonb' })
  defaultAssumptions: Record<string, any>;

  @Column({ type: 'jsonb' })
  defaultParameters: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  defaultShockDefinition: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  suggestedMitigations: Array<{
    name: string;
    description: string;
    category: string;
    priority: string;
    estimatedCost: number;
    estimatedTimeToImplement: number;
  }>;

  @Column({ type: 'jsonb', nullable: true })
  defaultTags: string[];

  @Column({ type: 'boolean', default: false })
  isPublic: boolean;

  @Column({ type: 'boolean', default: true })
  isActive: boolean;

  @Column({ type: 'int', default: 0 })
  usageCount: number;

  @Column({ type: 'uuid', nullable: true })
  createdByUserId: string;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'created_by_user_id' })
  createdByUser: User;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}

@Entity('what_if_analyses')
@Index(['organizationId', 'scenarioId'])
@Index(['organizationId', 'status'])
export class WhatIfAnalysis {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  @Index()
  organizationId: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ type: 'uuid', nullable: true })
  scenarioId: string;

  @ManyToOne(() => SupplyChainScenario)
  @JoinColumn({ name: 'scenario_id' })
  scenario: SupplyChainScenario;

  @Column({ type: 'varchar', length: 255 })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ type: 'jsonb' })
  variableChanges: Array<{
    variablePath: string;
    originalValue: any;
    newValue: any;
    changeType: 'absolute' | 'percentage' | 'multiplier';
  }>;

  @Column({ type: 'jsonb', nullable: true })
  baselineResults: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  projectedResults: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  deltaAnalysis: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  sensitivityScores: Record<string, number>;

  @Column({ type: 'enum', enum: ['pending', 'running', 'completed', 'failed'], default: 'pending' })
  status: string;

  @Column({ type: 'uuid', nullable: true })
  createdByUserId: string;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'created_by_user_id' })
  createdByUser: User;

  @Column({ type: 'timestamp with time zone', nullable: true })
  completedAt: Date;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}