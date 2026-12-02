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
import { Product } from '../../catalog/entities/product.entity';

export enum SpendAnalysisType {
  CATEGORY = 'category',
  SUPPLIER = 'supplier',
  REGION = 'region',
  BUSINESS_UNIT = 'business_unit',
  CONTRACT = 'contract',
  PAYMENT_TERMS = 'payment_terms',
  MAVERICK = 'maverick',
  TAIL_SPEND = 'tail_spend',
  CONSOLIDATION_OPPORTUNITY = 'consolidation_opportunity',
  PRICE_VARIANCE = 'price_variance',
  DEMAND_FORECAST = 'demand_forecast',
  BUDGET_VARIANCE = 'budget_variance',
}

export enum SpendInsightType {
  COST_SAVINGS = 'cost_savings',
  COST_AVOIDANCE = 'cost_avoidance',
  PROCESS_IMPROVEMENT = 'process_improvement',
  RISK_MITIGATION = 'risk_mitigation',
  COMPLIANCE = 'compliance',
  SUSTAINABILITY = 'sustainability',
  SUPPLIER_CONSOLIDATION = 'supplier_consolidation',
  VOLUME_LEVERAGE = 'volume_leverage',
  PAYMENT_OPTIMIZATION = 'payment_optimization',
  CONTRACT_RENEGOTIATION = 'contract_renegotiation',
  DEMAND_MANAGEMENT = 'demand_management',
  INVENTORY_OPTIMIZATION = 'inventory_optimization',
}

export enum InsightStatus {
  IDENTIFIED = 'identified',
  VALIDATED = 'validated',
  IN_PROGRESS = 'in_progress',
  IMPLEMENTED = 'implemented',
  REJECTED = 'rejected',
  MONITORING = 'monitoring',
}

@Entity('spend_intelligence_analyses')
@Index(['organizationId', 'analysisType', 'periodStart', 'periodEnd'])
@Index(['categoryId', 'analysisType'])
@Index(['supplierId', 'analysisType'])
export class SpendIntelligenceAnalysis {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organizationId: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({
    type: 'enum',
    enum: SpendAnalysisType,
  })
  analysisType: SpendAnalysisType;

  @Column({ length: 255 })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ type: Date })
  periodStart: Date;

  @Column({ type: Date })
  periodEnd: Date;

  @Column({ type: 'uuid', nullable: true })
  categoryId: string;

  @Column({ type: 'uuid', nullable: true })
  supplierId: string;

  @Column({ type: 'uuid', nullable: true })
  businessUnitId: string;

  @Column({ type: 'uuid', nullable: true })
  regionId: string;

  @Column({ type: 'jsonb', default: {} })
  filters: Record<string, any>;

  @Column({ type: 'jsonb', default: {} })
  results: {
    totalSpend: number;
    currency: string;
    transactionCount: number;
    uniqueSuppliers: number;
    uniqueCategories: number;
    topSuppliers: Array<{
      supplierId: string;
      supplierName: string;
      spend: number;
      percentage: number;
      transactionCount: number;
    }>;
    topCategories: Array<{
      categoryId: string;
      categoryName: string;
      spend: number;
      percentage: number;
      supplierCount: number;
    }>;
    spendByRegion: Array<{ region: string; spend: number; percentage: number }>;
    spendByBusinessUnit: Array<{ businessUnit: string; spend: number; percentage: number }>;
    monthlyTrend: Array<{ month: string; spend: number; transactionCount: number }>;
    priceVariance: {
      averageUnitPrice: number;
      priceStdDev: number;
      minPrice: number;
      maxPrice: number;
      coefficientOfVariation: number;
    };
    paymentTermsAnalysis: {
      averageDays: number;
      termsDistribution: Record<string, number>;
      earlyPaymentDiscountCapture: number;
      latePaymentPenalties: number;
    };
    contractCoverage: {
      contractedSpend: number;
      nonContractedSpend: number;
      coveragePercentage: number;
      expiringContracts: number;
    };
    maverickSpend: {
      amount: number;
      percentage: number;
      transactionCount: number;
      topMaverickCategories: Array<{ category: string; amount: number }>;
      topMaverickSuppliers: Array<{ supplier: string; amount: number }>;
    };
    tailSpend: {
      amount: number;
      percentage: number;
      supplierCount: number;
      transactionCount: number;
      consolidationPotential: number;
    };
  };

  @Column({ type: 'jsonb', default: {} })
  benchmarks: {
    industryAverage: number;
    peerGroupAverage: number;
    bestInClass: number;
    organizationRank: number;
    percentile: number;
  };

  @Column({ type: 'jsonb', default: [] })
  insights: Array<{
    id: string;
    type: SpendInsightType;
    title: string;
    description: string;
    estimatedSavings: number;
    currency: string;
    confidence: number;
    priority: 'high' | 'medium' | 'low';
    effort: 'low' | 'medium' | 'high';
    timeline: string;
    status: InsightStatus;
    assignedTo?: string;
    dependencies: string[];
    tags: string[];
    supportingData: Record<string, any>;
  }>;

  @Column({ type: 'jsonb', default: {} })
  aiAnalysis: {
    summary: string;
    keyFindings: string[];
    anomalies: Array<{ type: string; description: string; severity: string; impact: number }>;
    predictions: Array<{ metric: string; currentValue: number; predictedValue: number; timeHorizon: string; confidence: number }>;
    recommendations: Array<{ action: string; rationale: string; expectedImpact: number; confidence: number }>;
  };

  @Column({ type: 'jsonb', default: {} })
  metadata: {
    dataQualityScore: number;
    completeness: number;
    freshness: number;
    sourceSystems: string[];
    transformationRules: string[];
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

  @Column({ type: 'int', default: 0 })
  version: number;
}

@Entity('spend_intelligence_insights')
@Index(['organizationId', 'status'])
@Index(['analysisId', 'type'])
@Index(['priority', 'status'])
@Index(['assignedToId', 'status'])
export class SpendIntelligenceInsight {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organizationId: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ type: 'uuid' })
  analysisId: string;

  @ManyToOne(() => SpendIntelligenceAnalysis)
  @JoinColumn({ name: 'analysis_id' })
  analysis: SpendIntelligenceAnalysis;

  @Column({
    type: 'enum',
    enum: SpendInsightType,
  })
  type: SpendInsightType;

  @Column({ length: 255 })
  title: string;

  @Column({ type: 'text' })
  description: string;

  @Column({ type: 'decimal', precision: 18, scale: 2 })
  estimatedSavings: number;

  @Column({ length: 3, default: 'USD' })
  currency: string;

  @Column({ type: 'decimal', precision: 5, scale: 2, default: 0 })
  confidence: number;

  @Column({ length: 20 })
  priority: 'high' | 'medium' | 'low';

  @Column({ length: 20 })
  effort: 'low' | 'medium' | 'high';

  @Column({ length: 50 })
  timeline: string;

  @Column({
    type: 'enum',
    enum: InsightStatus,
    default: InsightStatus.IDENTIFIED,
  })
  status: InsightStatus;

  @Column({ type: 'uuid', nullable: true })
  assignedToId: string;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'assigned_to_id' })
  assignedTo: User;

  @Column({ type: 'jsonb', default: {} })
  businessCase: {
    problemStatement: string;
    proposedSolution: string;
    quantifiedBenefits: Array<{ benefit: string; value: number; unit: string; confidence: number }>;
    costs: Array<{ cost: string; value: number; unit: string; type: 'one_time' | 'recurring' }>;
    roi: number;
    paybackPeriodMonths: number;
    npv: number;
    risks: Array<{ risk: string; likelihood: string; impact: string; mitigation: string }>;
  };

  @Column({ type: 'jsonb', default: {} })
  implementationPlan: {
    phases: Array<{
      name: string;
      description: string;
      startDate: Date;
      endDate: Date;
      owner: string;
      deliverables: string[];
      dependencies: string[];
      milestones: Array<{ name: string; date: Date; criteria: string }>;
    }>;
    resources: Array<{ role: string; count: number; duration: string; cost: number }>;
    stakeholders: Array<{ name: string; role: string; influence: string; engagement: string }>;
    changeManagement: { required: boolean; plan: string; trainingNeeded: boolean };
  };

  @Column({ type: 'jsonb', default: {} })
  tracking: {
    actualSavings: number;
    actualCosts: number;
    progressPercentage: number;
    milestonesCompleted: number;
    milestonesTotal: number;
    lastUpdateAt: Date;
    blockers: Array<{ description: string; severity: string; owner: string; resolution: string }>;
    lessonsLearned: string[];
  };

  @Column({ type: 'jsonb', default: [] })
  supportingEvidence: Array<{
    type: 'document' | 'data' | 'analysis' | 'benchmark' | 'supplier_quote' | 'market_data';
    reference: string;
    description: string;
    url?: string;
    metadata: Record<string, any>;
  }>;

  @Column({ type: 'jsonb', default: [] })
  comments: Array<{
    userId: string;
    userName: string;
    comment: string;
    timestamp: Date;
    type: 'note' | 'decision' | 'question' | 'update';
  }>;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;

  @Column({ type: 'timestamp', nullable: true })
  validatedAt: Date;

  @Column({ type: 'uuid', nullable: true })
  validatedById: string;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'validated_by_id' })
  validatedBy: User;

  @Column({ type: 'timestamp', nullable: true })
  implementedAt: Date;

  @Column({ type: 'uuid', nullable: true })
  implementedById: string;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'implemented_by_id' })
  implementedBy: User;
}

@Entity('spend_intelligence_models')
@Index(['organizationId', 'modelType', 'status'])
export class SpendIntelligenceModel {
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
  modelType: 'price_prediction' | 'demand_forecast' | 'supplier_risk' | 'maverick_detection' | 'consolidation_scoring' | 'anomaly_detection' | 'category_clustering';

  @Column({ length: 50 })
  status: 'training' | 'active' | 'deprecated' | 'archived';

  @Column({ type: 'jsonb', default: {} })
  configuration: {
    algorithm: string;
    hyperparameters: Record<string, any>;
    features: string[];
    targetVariable: string;
    trainingWindow: string;
    predictionHorizon: string;
    retrainingFrequency: string;
  };

  @Column({ type: 'jsonb', default: {} })
  performance: {
    accuracy: number;
    precision: number;
    recall: number;
    f1Score: number;
    mae: number;
    rmse: number;
    mape: number;
    r2Score: number;
    lastEvaluatedAt: Date;
    evaluationDatasetSize: number;
  };

  @Column({ type: 'jsonb', default: {} })
  trainingMetadata: {
    trainingDataStart: Date;
    trainingDataEnd: Date;
    sampleCount: number;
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

@Entity('spend_intelligence_predictions')
@Index(['organizationId', 'modelId', 'predictionDate'])
@Index(['entityType', 'entityId', 'predictionDate'])
export class SpendIntelligencePrediction {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organizationId: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ type: 'uuid' })
  modelId: string;

  @ManyToOne(() => SpendIntelligenceModel)
  @JoinColumn({ name: 'model_id' })
  model: SpendIntelligenceModel;

  @Column({ length: 50 })
  entityType: 'supplier' | 'category' | 'product' | 'contract' | 'region' | 'business_unit';

  @Column({ type: 'uuid' })
  entityId: string;

  @Column({ length: 255 })
  entityName: string;

  @Column({ type: Date })
  predictionDate: Date;

  @Column({ type: 'jsonb' })
  predictions: Record<string, {
    predictedValue: number;
    confidenceInterval: { lower: number; upper: number };
    confidence: number;
    factors: Array<{ factor: string; impact: number; direction: 'positive' | 'negative' }>;
  }>;

  @Column({ type: 'jsonb', nullable: true })
  actuals: Record<string, number>;

  @Column({ type: 'jsonb', default: {} })
  accuracy: Record<string, {
    mae: number;
    mape: number;
    withinConfidenceInterval: boolean;
  }>;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}
