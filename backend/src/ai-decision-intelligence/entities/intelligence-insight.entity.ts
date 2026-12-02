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

export enum InsightType {
  COST_SAVING_OPPORTUNITY = 'cost_saving_opportunity',
  RISK_ALERT = 'risk_alert',
  PERFORMANCE_DEVIATION = 'performance_deviation',
  TREND_DETECTION = 'trend_detection',
  ANOMALY_DETECTION = 'anomaly_detection',
  OPTIMIZATION_SUGGESTION = 'optimization_suggestion',
  COMPLIANCE_GAP = 'compliance_gap',
  MARKET_OPPORTUNITY = 'market_opportunity',
  SUPPLIER_ISSUE = 'supplier_issue',
  INVENTORY_OPTIMIZATION = 'inventory_optimization',
  DEMAND_SHIFT = 'demand_shift',
  CASH_FLOW_RISK = 'cash_flow_risk',
  CONTRACT_RISK = 'contract_risk',
  SUSTAINABILITY_IMPROVEMENT = 'sustainability_improvement',
  WORKFORCE_OPTIMIZATION = 'workforce_optimization',
  PROCESS_IMPROVEMENT = 'process_improvement',
  STRATEGIC_RECOMMENDATION = 'strategic_recommendation',
  CUSTOM = 'custom',
}

export enum InsightSeverity {
  INFO = 'info',
  LOW = 'low',
  MEDIUM = 'medium',
  HIGH = 'high',
  CRITICAL = 'critical',
}

export enum InsightStatus {
  NEW = 'new',
  ACKNOWLEDGED = 'acknowledged',
  INVESTIGATING = 'investigating',
  ACTION_PLANNED = 'action_planned',
  ACTION_IN_PROGRESS = 'action_in_progress',
  RESOLVED = 'resolved',
  DISMISSED = 'dismissed',
  FALSE_POSITIVE = 'false_positive',
}

export enum InsightSource {
  AI_MODEL = 'ai_model',
  RULE_ENGINE = 'rule_engine',
  STATISTICAL_ANALYSIS = 'statistical_analysis',
  USER_SUBMITTED = 'user_submitted',
  EXTERNAL_FEED = 'external_feed',
  CROSS_MODULE_CORRELATION = 'cross_module_correlation',
  SCENARIO_SIMULATION = 'scenario_simulation',
  PATTERN_MINING = 'pattern_mining',
}

export interface InsightEvidence {
  dataPoints: Array<{
    source: string;
    metric: string;
    value: any;
    timestamp: Date;
    weight: number;
  }>;
  correlations: Array<{
    factor1: string;
    factor2: string;
    correlation: number;
    pValue: number;
  }>;
  trends: Array<{
    metric: string;
    direction: 'increasing' | 'decreasing' | 'stable' | 'volatile';
    slope: number;
    rSquared: number;
    period: string;
  }>;
  anomalies: Array<{
    metric: string;
    expectedValue: number;
    actualValue: number;
    deviation: number;
    method: string;
  }>;
  benchmarks: Array<{
    metric: string;
    currentValue: number;
    benchmarkValue: number;
    percentile: number;
    source: string;
  }>;
}

export interface InsightAction {
  id: string;
  title: string;
  description: string;
  type: 'immediate' | 'short_term' | 'long_term' | 'strategic';
  priority: 'low' | 'medium' | 'high' | 'critical';
  estimatedEffort: { value: number; unit: 'hours' | 'days' | 'weeks' | 'months' };
  estimatedImpact: {
    financial?: { value: number; currency: string; confidence: number };
    risk?: { reduction: number; confidence: number };
    efficiency?: { improvement: number; confidence: number };
    compliance?: { improvement: number };
    sustainability?: { co2eReduction: number; confidence: number };
  };
  owner: string;
  ownerRole?: string;
  deadline: Date;
  dependencies: string[];
  prerequisites: string[];
  successCriteria: Array<{ metric: string; target: number; measurement: string }>;
  resources: Array<{ type: string; description: string; quantity: number }>;
  risks: Array<{ description: string; likelihood: number; impact: number; mitigation: string }>;
  status: 'not_started' | 'in_progress' | 'completed' | 'blocked' | 'cancelled';
  progress: number;
  actualStartDate?: Date;
  actualCompletionDate?: Date;
  notes?: string;
}

export interface InsightImpact {
  financial: {
    estimatedSavings?: number;
    estimatedCost?: number;
    currency: string;
    confidence: number;
    paybackPeriodMonths?: number;
    npv?: number;
    roi?: number;
  };
  operational: {
    efficiencyGain?: number;
    timeSaving?: number;
    qualityImprovement?: number;
    capacityIncrease?: number;
  };
  risk: {
    riskReduction?: number;
    riskCategories: string[];
    residualRisk: number;
  };
  compliance: {
    regulationsAddressed: string[];
    gapsClosed: number;
  };
  sustainability: {
    co2eReduction?: number;
    wasteReduction?: number;
    waterSaving?: number;
    circularityImprovement?: number;
  };
  strategic: {
    alignmentScore: number;
    competitiveAdvantage: string[];
    capabilitiesBuilt: string[];
  };
}

@Entity('ai_intelligence_insights')
@Index(['organization_id', 'status'])
@Index(['organization_id', 'type'])
@Index(['organization_id', 'severity'])
@Index(['organization_id', 'source'])
@Index(['organization_id', 'created_at'])
@Index(['entity_type', 'entity_id'])
@Index(['status', 'severity', 'created_at'])
export class IntelligenceInsight {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'organization_id', type: 'uuid' })
  organization_id: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({
    name: 'type',
    type: 'enum',
    enum: InsightType,
  })
  type: InsightType;

  @Column({
    name: 'severity',
    type: 'enum',
    enum: InsightSeverity,
    default: InsightSeverity.MEDIUM,
  })
  severity: InsightSeverity;

  @Column({
    name: 'status',
    type: 'enum',
    enum: InsightStatus,
    default: InsightStatus.NEW,
  })
  status: InsightStatus;

  @Column({
    name: 'source',
    type: 'enum',
    enum: InsightSource,
    default: InsightSource.AI_MODEL,
  })
  source: InsightSource;

  @Column({ name: 'source_model_id', type: 'uuid', nullable: true })
  source_model_id: string;

  @Column({ name: 'source_rule_id', type: 'uuid', nullable: true })
  source_rule_id: string;

  @Column({ name: 'title', length: 500 })
  title: string;

  @Column({ name: 'description', type: 'text' })
  description: string;

  @Column({ name: 'summary', type: 'text', nullable: true })
  summary: string;

  @Column({ name: 'entity_type', length: 100, nullable: true })
  entity_type: string;

  @Column({ name: 'entity_id', type: 'uuid', nullable: true })
  entity_id: string;

  @Column({ name: 'related_entities', type: 'jsonb', nullable: true })
  related_entities: Array<{ type: string; id: string; relationship: string }>;

  @Column({ name: 'evidence', type: 'jsonb', nullable: true })
  evidence: InsightEvidence;

  @Column({ name: 'actions', type: 'jsonb', default: [] })
  actions: InsightAction[];

  @Column({ name: 'impact', type: 'jsonb', nullable: true })
  impact: InsightImpact;

  @Column({ name: 'confidence', type: 'decimal', precision: 4, scale: 3, default: 0.5 })
  confidence: number;

  @Column({ name: 'tags', type: 'text', array: true, default: [] })
  tags: string[];

  @Column({ name: 'acknowledged_by', type: 'uuid', nullable: true })
  acknowledged_by: string;

  @ManyToOne(() => User, { nullable: true })
  @JoinColumn({ name: 'acknowledged_by' })
  acknowledger: User;

  @Column({ name: 'acknowledged_at', type: 'timestamptz', nullable: true })
  acknowledged_at: Date;

  @Column({ name: 'assigned_to', type: 'uuid', nullable: true })
  assigned_to: string;

  @ManyToOne(() => User, { nullable: true })
  @JoinColumn({ name: 'assigned_to' })
  assignee: User;

  @Column({ name: 'resolved_by', type: 'uuid', nullable: true })
  resolved_by: string;

  @ManyToOne(() => User, { nullable: true })
  @JoinColumn({ name: 'resolved_by' })
  resolver: User;

  @Column({ name: 'resolved_at', type: 'timestamptz', nullable: true })
  resolved_at: Date;

  @Column({ name: 'resolution_notes', type: 'text', nullable: true })
  resolution_notes: string;

  @Column({ name: 'dismissed_by', type: 'uuid', nullable: true })
  dismissed_by: string;

  @ManyToOne(() => User, { nullable: true })
  @JoinColumn({ name: 'dismissed_by' })
  dismisser: User;

  @Column({ name: 'dismissed_at', type: 'timestamptz', nullable: true })
  dismissed_at: Date;

  @Column({ name: 'dismissal_reason', type: 'text', nullable: true })
  dismissal_reason: string;

  @Column({ name: 'metadata', type: 'jsonb', nullable: true })
  metadata: Record<string, any>;

  @Column({ name: 'expires_at', type: 'timestamptz', nullable: true })
  expires_at: Date;

  @CreateDateColumn({ name: 'created_at' })
  created_at: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updated_at: Date;
}