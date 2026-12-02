import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  ManyToOne,
  JoinColumn,
  Index,
  OneToMany,
} from 'typeorm';
import { Organization } from '../../iam/entities/organization.entity';
import { User } from '../../iam/entities/user.entity';
import { Supplier } from '../../supplier-lifecycle-management/entities/supplier.entity';

export enum RiskCategory {
  FINANCIAL = 'financial',
  OPERATIONAL = 'operational',
  STRATEGIC = 'strategic',
  COMPLIANCE = 'compliance',
  REPUTATIONAL = 'reputational',
  CYBER = 'cyber',
  GEOPOLITICAL = 'geopolitical',
  ENVIRONMENTAL = 'environmental',
  SUPPLY_CHAIN = 'supply_chain',
  TALENT = 'talent',
}

export enum RiskSeverity {
  LOW = 'low',
  MEDIUM = 'medium',
  HIGH = 'high',
  CRITICAL = 'critical',
}

export enum RiskStatus {
  IDENTIFIED = 'identified',
  ASSESSING = 'assessing',
  MONITORING = 'monitoring',
  MITIGATING = 'mitigating',
  RESOLVED = 'resolved',
  ACCEPTED = 'accepted',
}

export enum PredictionHorizon {
  IMMEDIATE = 'immediate',     // 0-30 days
  SHORT_TERM = 'short_term',   // 30-90 days
  MEDIUM_TERM = 'medium_term', // 90-365 days
  LONG_TERM = 'long_term',     // 1+ years
}

@Entity('predictive_risk_assessments')
@Index(['organizationId', 'status', 'severity'])
@Index(['entityType', 'entityId'])
@Index(['riskCategory', 'predictionHorizon'])
@Index(['supplierId', 'status'])
export class PredictiveRiskAssessment {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organizationId: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ length: 50 })
  entityType: 'supplier' | 'category' | 'region' | 'facility' | 'contract' | 'portfolio' | 'market' | 'system';

  @Column({ type: 'uuid' })
  entityId: string;

  @Column({ length: 255 })
  entityName: string;

  @Column({ type: 'uuid', nullable: true })
  supplierId: string;

  @ManyToOne(() => Supplier)
  @JoinColumn({ name: 'supplier_id' })
  supplier: Supplier;

  @Column({
    type: 'enum',
    enum: RiskCategory,
  })
  riskCategory: RiskCategory;

  @Column({ length: 100 })
  riskTitle: string;

  @Column({ type: 'text' })
  riskDescription: string;

  @Column({
    type: 'enum',
    enum: RiskSeverity,
  })
  severity: RiskSeverity;

  @Column({
    type: 'enum',
    enum: RiskStatus,
    default: RiskStatus.IDENTIFIED,
  })
  status: RiskStatus;

  @Column({
    type: 'enum',
    enum: PredictionHorizon,
  })
  predictionHorizon: PredictionHorizon;

  @Column({ type: Date })
  predictedOnsetDate: Date;

  @Column({ type: 'decimal', precision: 5, scale: 2 })
  probability: number; // 0-100

  @Column({ type: 'decimal', precision: 18, scale: 2 })
  potentialImpact: number;

  @Column({ length: 3, default: 'USD' })
  impactCurrency: string;

  @Column({ type: 'jsonb', default: {} })
  impactBreakdown: {
    financial: number;
    operational: number;
    reputational: number;
    regulatory: number;
    strategic: number;
  };

  @Column({ type: 'jsonb', default: {} })
  riskDrivers: Array<{
    driver: string;
    category: string;
    weight: number;
    currentValue: number;
    threshold: number;
    trend: 'improving' | 'stable' | 'deteriorating';
    dataSource: string;
  }>;

  @Column({ type: 'jsonb', default: {} })
  leadingIndicators: Array<{
    indicator: string;
    currentValue: number;
    threshold: number;
    frequency: string;
    dataSource: string;
    lastUpdated: Date;
  }>;

  @Column({ type: 'jsonb', default: {} })
  aiAnalysis: {
    modelVersion: string;
    confidence: number;
    keyFactors: Array<{ factor: string; importance: number; direction: 'positive' | 'negative' }>;
    scenarioAnalysis: Array<{
      scenario: string;
      probability: number;
      impact: number;
      description: string;
    }>;
    similarHistoricalEvents: Array<{
      event: string;
      date: Date;
      outcome: string;
      lessons: string;
    }>;
  };

  @Column({ type: 'jsonb', default: {} })
  mitigation: {
    strategies: Array<{
      strategy: string;
      type: 'avoid' | 'reduce' | 'transfer' | 'accept';
      cost: number;
      effectiveness: number;
      implementationTime: string;
      owner: string;
      status: 'planned' | 'in_progress' | 'completed';
      kpis: string[];
    }>;
    residualRisk: number;
    costBenefitRatio: number;
    recommendedStrategy: string;
  };

  @Column({ type: 'jsonb', default: {} })
  monitoring: {
    kpis: Array<{ kpi: string; threshold: number; frequency: string; alertEnabled: boolean }>;
    dataSources: string[];
    reviewCadence: string;
    escalationThreshold: number;
  };

  @Column({ type: 'uuid', nullable: true })
  createdById: string;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'created_by_id' })
  createdBy: User;

  @Column({ type: 'uuid', nullable: true })
  assignedToId: string;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'assigned_to_id' })
  assignedTo: User;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;

  @Column({ type: 'timestamp', nullable: true })
  reviewedAt: Date;

  @Column({ type: 'uuid', nullable: true })
  reviewedById: string;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'reviewed_by_id' })
  reviewedBy: User;
}

@Entity('predictive_risk_models')
@Index(['organizationId', 'modelType', 'status'])
export class PredictiveRiskModel {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organizationId: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ length: 100 })
  name: string;

  @Column({ length: 50 })
  modelType: 'supplier_financial_distress' | 'supplier_operational_disruption' | 'geopolitical_risk' | 'cyber_risk' | 'compliance_risk' | 'demand_disruption' | 'price_volatility' | 'quality_failure' | 'esg_risk' | 'concentration_risk';

  @Column({ length: 50 })
  status: 'training' | 'active' | 'deprecated' | 'archived';

  @Column({ type: 'jsonb', default: {} })
  configuration: {
    algorithm: string;
    hyperparameters: Record<string, any>;
    features: string[];
    targetVariable: string;
    trainingWindow: string;
    predictionHorizon: PredictionHorizon;
    retrainingFrequency: string;
    featureEngineering: string[];
  };

  @Column({ type: 'jsonb', default: {} })
  performance: {
    accuracy: number;
    precision: number;
    recall: number;
    f1Score: number;
    auc: number;
    logLoss: number;
    calibrationScore: number;
    lastEvaluatedAt: Date;
    evaluationDatasetSize: number;
    backtestResults: Record<string, number>;
  };

  @Column({ type: 'jsonb', default: {} })
  trainingMetadata: {
    trainingDataStart: Date;
    trainingDataEnd: Date;
    sampleCount: number;
    positiveClassRatio: number;
    featureImportance: Record<string, number>;
    trainingDurationMinutes: number;
    computeResources: string;
    version: string;
  };

  @Column({ type: 'jsonb', default: {} })
  deployment: {
    endpoint: string;
    apiKey: string;
    scalingConfig: Record<string, any>;
    monitoringEnabled: boolean;
    alertThresholds: Record<string, number>;
    abTestConfig: { enabled: boolean; controlModelId: string; trafficSplit: number };
  };

  @Column({ type: 'jsonb', default: {} })
  explainability: {
    shapValuesEnabled: boolean;
    limeEnabled: boolean;
    featureInteractionEnabled: boolean;
    globalExplanations: Record<string, any>;
  };

  @Column({ type: 'uuid', nullable: true })
  createdById: string;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'created_by_id' })
  createdBy: User;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;

  @Column({ type: 'timestamp', nullable: true })
  lastRetrainedAt: Date;

  @Column({ type: 'timestamp', nullable: true })
  nextRetrainAt: Date;
}

@Entity('predictive_risk_alerts')
@Index(['organizationId', 'status', 'severity'])
@Index(['assessmentId', 'status'])
@Index(['triggeredAt'])
export class PredictiveRiskAlert {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organizationId: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ type: 'uuid' })
  assessmentId: string;

  @ManyToOne(() => PredictiveRiskAssessment)
  @JoinColumn({ name: 'assessment_id' })
  assessment: PredictiveRiskAssessment;

  @Column({ length: 255 })
  title: string;

  @Column({ type: 'text' })
  message: string;

  @Column({
    type: 'enum',
    enum: RiskSeverity,
  })
  severity: RiskSeverity;

  @Column({ length: 50, default: 'open' })
  status: 'open' | 'acknowledged' | 'investigating' | 'resolved' | 'false_positive' | 'suppressed';

  @Column({ type: 'jsonb', default: {} })
  triggerDetails: {
    indicator: string;
    previousValue: number;
    currentValue: number;
    threshold: number;
    breachType: 'threshold_crossed' | 'trend_acceleration' | 'anomaly_detected' | 'model_prediction' | 'manual';
    confidence: number;
  };

  @Column({ type: 'jsonb', default: {} })
  context: {
    affectedEntities: Array<{ type: string; id: string; name: string; impact: string }>;
    correlatedAlerts: string[];
    businessImpact: { financial: number; operational: string; timeline: string };
    recommendedActions: Array<{ action: string; priority: number; owner: string; deadline: Date }>;
  };

  @Column({ type: 'jsonb', default: [] })
  timeline: Array<{
    timestamp: Date;
    event: string;
    actor: string;
    actorType: 'user' | 'system' | 'ai';
    details: Record<string, any>;
  }>;

  @Column({ type: 'uuid', nullable: true })
  assignedToId: string;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'assigned_to_id' })
  assignedTo: User;

  @Column({ type: 'uuid', nullable: true })
  acknowledgedById: string;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'acknowledged_by_id' })
  acknowledgedBy: User;

  @Column({ type: 'timestamp', nullable: true })
  acknowledgedAt: Date;

  @Column({ type: 'timestamp', nullable: true })
  resolvedAt: Date;

  @CreateDateColumn({ name: 'triggeredAt' })
  triggeredAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}

@Entity('predictive_risk_scenarios')
@Index(['organizationId', 'status'])
export class PredictiveRiskScenario {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organizationId: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ length: 255 })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ length: 50 })
  scenarioType: 'monte_carlo' | 'stress_test' | 'what_if' | 'historical_replay' | 'expert_elicitation';

  @Column({ length: 50, default: 'draft' })
  status: 'draft' | 'running' | 'completed' | 'archived';

  @Column({ type: 'jsonb' })
  parameters: {
    timeHorizon: string;
    confidenceLevel: number;
    iterations: number;
    riskFactors: Array<{ factor: string; distribution: string; parameters: Record<string, number> }>;
    correlations: Record<string, number>;
    constraints: Record<string, any>;
  };

  @Column({ type: 'jsonb', nullable: true })
  results: {
    summary: {
      expectedLoss: number;
      var95: number;
      var99: number;
      expectedShortfall: number;
      maxLoss: number;
      probabilityOfLoss: number;
    };
    riskContributions: Array<{ riskCategory: string; contribution: number; percentage: number }>;
    tailEvents: Array<{ scenario: string; probability: number; loss: number; description: string }>;
    sensitivityAnalysis: Array<{ factor: string; elasticity: number; impact: number }>;
    mitigationImpact: Array<{ mitigation: string; lossReduction: number; cost: number; roi: number }>;
  };

  @Column({ type: 'uuid', nullable: true })
  createdById: string;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'created_by_id' })
  createdBy: User;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;

  @Column({ type: 'timestamp', nullable: true })
  completedAt: Date;
}
