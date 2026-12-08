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
import { Contract } from '../../contracts/entities/contract.entity';
import { Supplier } from '../../supplier-lifecycle-management/entities/supplier.entity';

export enum ContractAnalysisType {
  RISK_ASSESSMENT = 'risk_assessment',
  COMPLIANCE_CHECK = 'compliance_check',
  FINANCIAL_ANALYSIS = 'financial_analysis',
  PERFORMANCE_REVIEW = 'performance_review',
  RENEWAL_ANALYSIS = 'renewal_analysis',
  NEGOTIATION_PREP = 'negotiation_prep',
  OBLIGATION_EXTRACTION = 'obligation_extraction',
  CLAUSE_COMPARISON = 'clause_comparison',
  REGULATORY_IMPACT = 'regulatory_impact',
  TERM_OPTIMIZATION = 'term_optimization',
}

export enum ContractRiskLevel {
  LOW = 'low',
  MEDIUM = 'medium',
  HIGH = 'high',
  CRITICAL = 'critical',
}

export enum ContractInsightType {
  RISK = 'risk',
  OPPORTUNITY = 'opportunity',
  COMPLIANCE_GAP = 'compliance_gap',
  COST_SAVINGS = 'cost_savings',
  PERFORMANCE_ISSUE = 'performance_issue',
  RENEWAL_RECOMMENDATION = 'renewal_recommendation',
  NEGOTIATION_LEVERAGE = 'negotiation_leverage',
  OBLIGATION_ALERT = 'obligation_alert',
  REGULATORY_CHANGE = 'regulatory_change',
  BENCHMARK_DEVIATION = 'benchmark_deviation',
}

export enum InsightSeverity {
  INFO = 'info',
  WARNING = 'warning',
  HIGH = 'high',
  CRITICAL = 'critical',
}

@Entity('contract_intelligence_analyses')
@Index(['organizationId', 'analysisType', 'status'])
@Index(['contractId', 'analysisType'])
@Index(['supplierId', 'status'])
export class ContractIntelligenceAnalysis {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organizationId: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ type: 'uuid' })
  contractId: string;

  @ManyToOne(() => Contract)
  @JoinColumn({ name: 'contract_id' })
  contract: Contract;

  @Column({ type: 'uuid', nullable: true })
  supplierId: string;

  @ManyToOne(() => Supplier)
  @JoinColumn({ name: 'supplier_id' })
  supplier: Supplier;

  @Column({
    type: 'enum',
    enum: ContractAnalysisType,
  })
  analysisType: ContractAnalysisType;

  @Column({ length: 255 })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ length: 50, default: 'pending' })
  status: 'pending' | 'processing' | 'completed' | 'failed';

  @Column({ type: 'jsonb', default: {} })
  inputParameters: Record<string, any>;

  @Column({ type: 'jsonb', default: {} })
  results: {
    overallScore: number;
    riskLevel: ContractRiskLevel;
    riskScore: number;
    complianceScore: number;
    financialHealthScore: number;
    performanceScore: number;
    keyMetrics: Record<string, number>;
    clauseAnalysis: Array<{
      clauseId: string;
      clauseType: string;
      title: string;
      riskLevel: ContractRiskLevel;
      issues: Array<{ issue: string; severity: InsightSeverity; recommendation: string }>;
      benchmarkComparison: { marketStandard: string; deviation: string; impact: string };
      negotiability: 'high' | 'medium' | 'low';
    }>;
    obligationSummary: {
      totalObligations: number;
      buyerObligations: number;
      supplierObligations: number;
      criticalObligations: number;
      upcomingDeadlines: Array<{ obligation: string; dueDate: Date; party: 'buyer' | 'supplier'; criticality: string }>;
    };
    financialSummary: {
      totalValue: number;
      currency: string;
      paymentTerms: string;
      pricingModel: string;
      volumeDiscounts: Array<{ threshold: number; discount: number }>;
      priceEscalation: { hasEscalation: boolean; mechanism: string; cap: number };
      costDrivers: Array<{ driver: string; impact: number; controllability: string }>;
    };
    performanceIndicators: {
      slaCompliance: number;
      deliveryPerformance: number;
      qualityMetrics: number;
      issueResolutionTime: number;
      customerSatisfaction: number;
    };
    renewalAnalysis: {
      daysToExpiry: number;
      autoRenewal: boolean;
      renewalWindow: string;
      marketAlternatives: number;
      switchingCost: number;
      recommendedAction: 'renew' | 'renegotiate' | 'replace' | 'extend';
      negotiationLeverage: Array<{ factor: string; strength: number; description: string }>;
    };
    regulatoryImpact: {
      applicableRegulations: Array<{ regulation: string; jurisdiction: string; complianceStatus: string; riskLevel: ContractRiskLevel }>;
      upcomingChanges: Array<{ regulation: string; effectiveDate: Date; impact: string; actionRequired: string }>;
      dataPrivacyClauses: boolean;
      exportControls: boolean;
      sanctionsCompliance: boolean;
    };
  };

  @Column({ type: 'jsonb', default: [] })
  insights: Array<{
    id: string;
    type: ContractInsightType;
    title: string;
    description: string;
    severity: InsightSeverity;
    clauseReferences: string[];
    financialImpact: number;
    currency: string;
    confidence: number;
    recommendedAction: string;
    actionPriority: 'immediate' | 'short_term' | 'medium_term' | 'long_term';
    actionOwner: string;
    estimatedEffort: string;
    dependencies: string[];
    tags: string[];
  }>;

  @Column({ type: 'jsonb', default: {} })
  aiAnalysis: {
    executiveSummary: string;
    keyFindings: string[];
    riskNarrative: string;
    opportunityNarrative: string;
    negotiationStrategy: string;
    comparativeBenchmarking: string;
    predictiveOutlook: string;
  };

  @Column({ type: 'jsonb', default: {} })
  metadata: {
    documentVersion: string;
    pagesAnalyzed: number;
    clausesExtracted: number;
    entitiesIdentified: number;
    processingTimeMs: number;
    modelVersion: string;
    dataQualityScore: number;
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

  @Column({ type: 'int', default: 1 })
  version: number;

  @Column({ type: 'uuid', nullable: true })
  previousVersionId: string;

  @ManyToOne(() => ContractIntelligenceAnalysis)
  @JoinColumn({ name: 'previous_version_id' })
  previousVersion: ContractIntelligenceAnalysis;

  @OneToMany(() => ContractIntelligenceAnalysis, (a) => a.previousVersion)
  versions: ContractIntelligenceAnalysis[];
}

@Entity('contract_intelligence_insights')
@Index(['organizationId', 'status', 'severity'])
@Index(['contractId', 'type'])
@Index(['supplierId', 'status'])
@Index(['actionOwnerId', 'status'])
export class ContractIntelligenceInsight {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organizationId: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ type: 'uuid' })
  contractId: string;

  @ManyToOne(() => Contract)
  @JoinColumn({ name: 'contract_id' })
  contract: Contract;

  @Column({ type: 'uuid', nullable: true })
  supplierId: string;

  @ManyToOne(() => Supplier)
  @JoinColumn({ name: 'supplier_id' })
  supplier: Supplier;

  @Column({ type: 'uuid' })
  analysisId: string;

  @ManyToOne(() => ContractIntelligenceAnalysis)
  @JoinColumn({ name: 'analysis_id' })
  analysis: ContractIntelligenceAnalysis;

  @Column({
    type: 'enum',
    enum: ContractInsightType,
  })
  type: ContractInsightType;

  @Column({ length: 255 })
  title: string;

  @Column({ type: 'text' })
  description: string;

  @Column({
    type: 'enum',
    enum: InsightSeverity,
    default: InsightSeverity.WARNING,
  })
  severity: InsightSeverity;

  @Column({ type: 'jsonb', default: [] })
  clauseReferences: Array<{
    clauseId: string;
    clauseType: string;
    excerpt: string;
    location: { page: number; section: string };
  }>;

  @Column({ type: 'decimal', precision: 18, scale: 2, default: 0 })
  financialImpact: number;

  @Column({ length: 3, default: 'USD' })
  currency: string;

  @Column({ type: 'decimal', precision: 5, scale: 2, default: 0 })
  confidence: number;

  @Column({ length: 50 })
  recommendedAction: string;

  @Column({ length: 50 })
  actionPriority: 'immediate' | 'short_term' | 'medium_term' | 'long_term';

  @Column({ type: 'uuid', nullable: true })
  actionOwnerId: string;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'action_owner_id' })
  actionOwner: User;

  @Column({ length: 50 })
  estimatedEffort: 'low' | 'medium' | 'high';

  @Column({ type: 'jsonb', default: [] })
  dependencies: string[];

  @Column({ type: 'jsonb', default: [] })
  tags: string[];

  @Column({ length: 50, default: 'open' })
  status: 'open' | 'in_progress' | 'resolved' | 'dismissed' | 'deferred';

  @Column({ type: 'jsonb', default: {} })
  resolution: {
    actionTaken: string;
    outcome: string;
    actualFinancialImpact: number;
    lessonsLearned: string;
    resolvedById: string;
    resolvedAt: Date;
  };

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
  dueDate: Date;

  @Column({ type: 'timestamp', nullable: true })
  resolvedAt: Date;
}

@Entity('contract_clause_library')
@Index(['organizationId', 'clauseType', 'category'])
@Index(['clauseType', 'isStandard'])
export class ContractClauseLibrary {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organizationId: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ length: 100 })
  clauseType: string;

  @Column({ length: 100 })
  category: string;

  @Column({ length: 255 })
  title: string;

  @Column({ type: 'text' })
  standardText: string;

  @Column({ type: 'text', nullable: true })
  fallbackText: string;

  @Column({ type: 'text', nullable: true })
  explanation: string;

  @Column({ type: 'jsonb', default: {} })
  variables: Array<{
    name: string;
    type: 'string' | 'number' | 'date' | 'boolean' | 'list' | 'jsonb';
    description: string;
    required: boolean;
    defaultValue?: any;
    validationRules?: Record<string, any>;
  }>;

  @Column({ type: 'jsonb', default: {} })
  riskProfile: {
    inherentRisk: ContractRiskLevel;
    keyRisks: string[];
    mitigations: string[];
    negotiability: 'high' | 'medium' | 'low';
    marketPosition: 'buyer_favorable' | 'balanced' | 'supplier_favorable';
  };

  @Column({ type: 'jsonb', default: {} })
  compliance: {
    regulations: string[];
    jurisdictions: string[];
    mandatory: boolean;
    certifications: string[];
  };

  @Column({ type: 'jsonb', default: {} })
  benchmarks: {
    marketUsage: number;
    averageNegotiationRounds: number;
    typicalConcessions: string[];
    winRate: number;
  };

  @Column({ type: 'boolean', default: false })
  isStandard: boolean;

  @Column({ type: 'boolean', default: false })
  isApproved: boolean;

  @Column({ type: 'uuid', nullable: true })
  approvedById: string;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'approved_by_id' })
  approvedBy: User;

  @Column({ type: 'timestamp', nullable: true })
  approvedAt: Date;

  @Column({ type: 'uuid', nullable: true })
  createdById: string;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'created_by_id' })
  createdBy: User;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;

  @Column({ type: 'int', default: 1 })
  version: number;

  @Column({ type: 'jsonb', default: {} })
  usageStats: {
    timesUsed: number;
    contractsApplied: number;
    negotiationSuccessRate: number;
    averageModificationRate: number;
  };
}

@Entity('contract_negotiation_playbooks')
@Index(['organizationId', 'category', 'status'])
export class ContractNegotiationPlaybook {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organizationId: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ length: 255 })
  name: string;

  @Column({ length: 100 })
  category: string;

  @Column({ length: 50 })
  contractType: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ type: 'jsonb', default: {} })
  strategy: {
    objectives: Array<{ objective: string; priority: number; measurable: boolean }>;
    walkAwayPoints: Array<{ term: string; threshold: string; rationale: string }>;
    concessionFramework: Array<{ term: string; maxConcession: string; tradeOffs: string[] }>;
    psychologicalTactics: string[];
    timelineStrategy: string;
  };

  @Column({ type: 'jsonb', default: {} })
  clauseGuidance: Array<{
    clauseType: string;
    position: 'aggressive' | 'moderate' | 'accommodating';
    targetLanguage: string;
    fallbackLanguage: string;
    walkAwayLanguage: string;
    keyArguments: string[];
    supplierCounterArguments: Array<{ argument: string; rebuttal: string }>;
    marketData: { benchmark: string; source: string; date: Date };
  }>;

  @Column({ type: 'jsonb', default: {} })
  supplierProfiles: Array<{
    supplierArchetype: string;
    characteristics: string[];
    negotiationStyle: string;
    likelyConcessions: string[];
    redFlags: string[];
    recommendedApproach: string;
  }>;

  @Column({ type: 'jsonb', default: {} })
  escalationPaths: Array<{
    trigger: string;
    escalateTo: string;
    authority: string;
    template: string;
  }>;

  @Column({ length: 50, default: 'draft' })
  status: 'draft' | 'review' | 'approved' | 'archived';

  @Column({ type: 'uuid', nullable: true })
  createdById: string;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'created_by_id' })
  createdBy: User;

  @Column({ type: 'uuid', nullable: true })
  approvedById: string;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'approved_by_id' })
  approvedBy: User;

  @Column({ type: 'timestamp', nullable: true })
  approvedAt: Date;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;

  @Column({ type: 'int', default: 1 })
  version: number;

  @Column({ type: 'jsonb', default: {} })
  usageStats: {
    timesUsed: number;
    successfulNegotiations: number;
    averageSavings: number;
    averageCycleTimeReduction: number;
  };
}

@Entity('contract_benchmark_data')
@Index(['clauseType', 'industry', 'region', 'effectiveDate'])
export class ContractBenchmarkData {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ length: 100 })
  clauseType: string;

  @Column({ length: 100 })
  industry: string;

  @Column({ length: 100 })
  region: string;

  @Column({ length: 100 })
  companySize: 'small' | 'medium' | 'large' | 'enterprise';

  @Column({ length: 255 })
  term: string;

  @Column({ type: 'jsonb' })
  statistics: {
    mean: number;
    median: number;
    stdDev: number;
    percentiles: { p25: number; p50: number; p75: number; p90: number };
    sampleSize: number;
    min: number;
    max: number;
  };

  @Column({ type: 'jsonb', default: {} })
  qualitative: {
    commonLanguage: string[];
    rareLanguage: string[];
    negotiationFrequency: number;
    supplierPushbackRate: number;
    litigationRate: number;
  };

  @Column({ type: Date })
  effectiveDate: Date;

  @Column({ type: Date, nullable: true })
  expiryDate: Date;

  @Column({ length: 255 })
  source: string;

  @Column({ type: 'jsonb', default: {} })
  metadata: {
    confidence: number;
    methodology: string;
    geographicCoverage: string[];
    lastUpdated: Date;
  };

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}
