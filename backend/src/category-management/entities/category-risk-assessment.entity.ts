import {
  Entity,
  Column,
  PrimaryGeneratedColumn,
  CreateDateColumn,
  UpdateDateColumn,
  ManyToOne,
  JoinColumn,
  Index,
} from 'typeorm';
import { Category } from './category.entity';
import { Organization } from '../../iam/entities/organization.entity';
import { User } from '../../iam/entities/user.entity';

export enum RiskAssessmentType {
  COMPREHENSIVE = 'comprehensive',
  SUPPLY_RISK = 'supply_risk',
  FINANCIAL_RISK = 'financial_risk',
  COMPLIANCE_RISK = 'compliance_risk',
  OPERATIONAL_RISK = 'operational_risk',
  REPUTATIONAL_RISK = 'reputational_risk',
  ESG_RISK = 'esg_risk',
  CYBER_RISK = 'cyber_risk',
  GEOPOLITICAL_RISK = 'geopolitical_risk',
  CLIMATE_RISK = 'climate_risk',
  CONCENTRATION_RISK = 'concentration_risk',
  SINGLE_SOURCE_RISK = 'single_source_risk',
  DEMAND_RISK = 'demand_risk',
  PRICE_VOLATILITY_RISK = 'price_volatility_risk',
  TECHNOLOGY_RISK = 'technology_risk',
  REGULATORY_RISK = 'regulatory_risk',
}

export enum RiskLevel {
  VERY_LOW = 'very_low',
  LOW = 'low',
  MEDIUM = 'medium',
  HIGH = 'high',
  VERY_HIGH = 'very_high',
  CRITICAL = 'critical',
}

export enum RiskTrend {
  IMPROVING = 'improving',
  STABLE = 'stable',
  DETERIORATING = 'deteriorating',
  VOLATILE = 'volatile',
}

@Entity('category_risk_assessments')
@Index(['organizationId', 'type'])
@Index(['categoryId', 'type'])
@Index(['organizationId', 'overallRiskLevel'])
@Index(['assessmentDate'])
export class CategoryRiskAssessment {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organizationId: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organizationId' })
  organization: Organization;

  @Column({ type: 'uuid' })
  categoryId: string;

  @ManyToOne(() => Category, (category) => category.riskAssessments)
  @JoinColumn({ name: 'categoryId' })
  category: Category;

  @Column({ length: 200 })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ type: 'varchar', length: 50 })
  type: RiskAssessmentType;

  @Column({ type: Date })
  assessmentDate: Date;

  @Column({ type: 'varchar', length: 50, default: RiskLevel.MEDIUM })
  overallRiskLevel: RiskLevel;

  @Column({ type: 'int', default: 0 })
  overallRiskScore: number;

  @Column({ type: 'varchar', length: 50, nullable: true })
  riskTrend: RiskTrend;

  @Column({ type: 'simple-json', nullable: true })
  riskFactors: Array<{
    id: string;
    name: string;
    category: string;
    description: string;
    probability: number;
    impact: number;
    riskScore: number;
    riskLevel: string;
    trend: string;
    indicators: string[];
    dataSources: string[];
    lastUpdated: string;
  }>;

  @Column({ type: 'simple-json', nullable: true })
  supplierRisks: Array<{
    supplierId: string;
    supplierName: string;
    riskFactors: any[];
    overallScore: number;
    riskLevel: string;
    criticality: string;
    spendAtRisk: number;
    mitigationStatus: string;
  }>;

  @Column({ type: 'simple-json', nullable: true })
  supplyChainRisks: {
    singleSourceDependencies?: any[];
    geographicConcentration?: any[];
    tier2Visibility?: any;
    logisticsRisks?: any[];
    inventoryRisks?: any[];
    capacityRisks?: any[];
    qualityRisks?: any[];
  };

  @Column({ type: 'simple-json', nullable: true })
  marketRisks: {
    priceVolatility?: any;
    demandUncertainty?: any;
    substituteThreat?: any;
    newEntrantThreat?: any;
    supplierPower?: any;
    buyerPower?: any;
    regulatoryChanges?: any[];
    technologyDisruption?: any;
  };

  @Column({ type: 'simple-json', nullable: true })
  financialRisks: {
    supplierFinancialHealth?: any[];
    currencyExposure?: any;
    paymentTermsRisk?: any;
    contractFinancialRisk?: any;
    budgetVarianceRisk?: any;
  };

  @Column({ type: 'simple-json', nullable: true })
  complianceRisks: {
    regulatoryCompliance?: any[];
    certificationRisks?: any[];
    auditFindings?: any[];
    legalDisputes?: any[];
    dataPrivacyRisks?: any[];
  };

  @Column({ type: 'simple-json', nullable: true })
  esgRisks: {
    environmental?: any[];
    social?: any[];
    governance?: any[];
    carbonFootprint?: any;
    diversityRisks?: any[];
    humanRightsRisks?: any[];
  };

  @Column({ type: 'simple-json', nullable: true })
  mitigationPlans: Array<{
    riskFactorId: string;
    strategy: string;
    actions: Array<{
      id: string;
      description: string;
      ownerId: string;
      dueDate: string;
      status: string;
      cost: number;
      effectiveness: number;
    }>;
    residualRisk: number;
    targetDate: string;
    status: string;
    budget: number;
    sponsorId: string;
  }>;

  @Column({ type: 'simple-json', nullable: true })
  monitoringPlan: {
    frequency: string;
    keyIndicators: string[];
    thresholds: any;
    escalationMatrix: any[];
    reportingRequirements: any[];
    tools: string[];
  };

  @Column({ type: 'simple-json', nullable: true })
  scenarioAnalysis: Array<{
    name: string;
    description: string;
    probability: number;
    impact: number;
    riskScore: number;
    triggers: string[];
    mitigation: string[];
    contingencyBudget: number;
  }>;

  @Column({ type: 'simple-json', nullable: true })
  insuranceCoverage: {
    policies: any[];
    coverageGaps: any[];
    recommendedCoverage: any[];
  };

  @Column({ type: 'simple-json', nullable: true })
  businessContinuity: {
    planExists: boolean;
    lastTested: string;
    rto: number;
    rpo: number;
    gaps: string[];
    testingSchedule: any[];
  };

  @Column({ type: 'simple-json', nullable: true })
  previousAssessment: {
    id: string;
    date: string;
    overallRiskLevel: string;
    overallRiskScore: number;
    keyChanges: string[];
  };

  @Column({ type: 'simple-json', nullable: true })
  approvalWorkflow: {
    status: string;
    currentStep: number;
    approvers: any[];
    history: any[];
  };

  @Column({ type: 'uuid', nullable: true })
  assessorId: string;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'assessorId' })
  assessor: User;

  @Column({ type: 'uuid', nullable: true })
  reviewerId: string;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'reviewerId' })
  reviewer: User;

  @Column({ type: Date, nullable: true })
  reviewDate: Date;

  @Column({ type: Date, nullable: true })
  nextAssessmentDate: Date;

  @Column({ type: 'simple-json', nullable: true })
  metadata: Record<string, any>;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;

  @Column({ type: 'uuid', nullable: true })
  createdById: string;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'createdById' })
  createdBy: User;
}
