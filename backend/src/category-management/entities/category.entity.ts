import {
  Entity,
  Column,
  PrimaryGeneratedColumn,
  CreateDateColumn,
  UpdateDateColumn,
  ManyToOne,
  JoinColumn,
  OneToMany,
  Index,
  Tree,
  TreeChildren,
  TreeParent,
} from 'typeorm';
import { Organization } from '../../iam/entities/organization.entity';
import { User } from '../../iam/entities/user.entity';
import { CategoryStrategy } from './category-strategy.entity';
import { CategoryTaxonomy } from './category-taxonomy.entity';
import { CategoryBenchmark } from './category-benchmark.entity';
import { CategoryMarketIntelligence } from './category-market-intelligence.entity';
import { CategoryRiskAssessment } from './category-risk-assessment.entity';
import { CategorySavingsTracker } from './category-savings-tracker.entity';

export enum CategoryStatus {
  ACTIVE = 'active',
  INACTIVE = 'inactive',
  DRAFT = 'draft',
  ARCHIVED = 'archived',
  UNDER_REVIEW = 'under_review',
}

export enum CategoryType {
  DIRECT = 'direct',
  INDIRECT = 'indirect',
  CAPEX = 'capex',
  SERVICES = 'services',
  MRO = 'mro',
  IT = 'it',
  MARKETING = 'marketing',
  HR = 'hr',
  FACILITIES = 'facilities',
  LOGISTICS = 'logistics',
  TRAVEL = 'travel',
  TELECOM = 'telecom',
  UTILITIES = 'utilities',
  PROFESSIONAL_SERVICES = 'professional_services',
  TEMPORARY_LABOR = 'temporary_labor',
  CONTINGENT_WORKFORCE = 'contingent_workforce',
  RAW_MATERIALS = 'raw_materials',
  COMPONENTS = 'components',
  FINISHED_GOODS = 'finished_goods',
  PACKAGING = 'packaging',
  CHEMICALS = 'chemicals',
  METALS = 'metals',
  PLASTICS = 'plastics',
  ELECTRONICS = 'electronics',
  MACHINERY = 'machinery',
  EQUIPMENT = 'equipment',
  TOOLING = 'tooling',
  MAINTENANCE = 'maintenance',
  REPAIR = 'repair',
  OPERATIONS = 'operations',
  CUSTOM = 'custom',
}

export enum CategoryCriticality {
  STRATEGIC = 'strategic',
  LEVERAGE = 'leverage',
  BOTTLENECK = 'bottleneck',
  ROUTINE = 'routine',
  NON_CRITICAL = 'non_critical',
}

export enum SpendVisibility {
  HIGH = 'high',
  MEDIUM = 'medium',
  LOW = 'low',
  UNKNOWN = 'unknown',
}

@Tree('materialized-path')
@Entity('categories')
@Index(['organizationId', 'status'])
@Index(['organizationId', 'type'])
@Index(['organizationId', 'criticality'])
@Index(['organizationId', 'parentId'])
export class Category {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organizationId: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organizationId' })
  organization: Organization;

  @Column({ length: 200 })
  name: string;

  @Column({ length: 100, unique: true })
  code: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ type: 'varchar', length: 50, default: CategoryType.INDIRECT })
  type: CategoryType;

  @Column({ type: 'varchar', length: 50, default: CategoryStatus.ACTIVE })
  status: CategoryStatus;

  @Column({ type: 'varchar', length: 50, nullable: true })
  criticality: CategoryCriticality;

  @Column({ type: 'varchar', length: 50, nullable: true })
  spendVisibility: SpendVisibility;

  // Hierarchy (materialized path)
  @TreeChildren()
  children: Category[];

  @TreeParent()
  parent: Category;

  @Column({ type: 'uuid', nullable: true })
  parentId: string;

  @Column({ type: 'int', default: 0 })
  level: number;

  @Column({ type: 'varchar', length: 500, nullable: true })
  path: string;

  // Spend Analytics
  @Column({ type: 'decimal', precision: 18, scale: 2, default: 0 })
  annualSpend: number;

  @Column({ type: 'decimal', precision: 18, scale: 2, default: 0 })
  ytdSpend: number;

  @Column({ type: 'decimal', precision: 18, scale: 2, default: 0 })
  forecastedSpend: number;

  @Column({ type: 'int', default: 0 })
  supplierCount: number;

  @Column({ type: 'int', default: 0 })
  activeSupplierCount: number;

  @Column({ type: 'int', default: 0 })
  contractCount: number;

  @Column({ type: 'decimal', precision: 5, scale: 2, default: 0 })
  maverickSpendPercentage: number;

  @Column({ type: 'decimal', precision: 5, scale: 2, default: 0 })
  tailSpendPercentage: number;

  @Column({ type: 'decimal', precision: 5, scale: 2, default: 0 })
  contractCoveragePercentage: number;

  @Column({ type: 'decimal', precision: 5, scale: 2, default: 0 })
  savingsTargetPercentage: number;

  @Column({ type: 'decimal', precision: 5, scale: 2, default: 0 })
  savingsAchievedPercentage: number;

  // Strategy & Planning
  @Column({ type: 'simple-json', nullable: true })
  strategy: {
    approach?: string;
    objectives?: string[];
    keyInitiatives?: string[];
    timeline?: { startDate: string; endDate: string; milestones: any[] };
    budget?: number;
    ownerId?: string;
    stakeholders?: string[];
    riskAppetite?: string;
    sourcingStrategy?: string;
    negotiationStrategy?: string;
    supplierStrategy?: string;
    sustainabilityGoals?: string[];
    diversityGoals?: string[];
  };

  @Column({ type: 'simple-json', nullable: true })
  marketAnalysis: {
    marketSize?: number;
    marketGrowthRate?: number;
    keyTrends?: string[];
    competitiveLandscape?: any;
    priceTrends?: any;
    technologyTrends?: string[];
    regulatoryEnvironment?: string[];
    supplyRiskFactors?: string[];
    demandDrivers?: string[];
    lastUpdated?: string;
    dataSources?: string[];
  };

  @Column({ type: 'simple-json', nullable: true })
  supplierLandscape: {
    totalSuppliers?: number;
    tier1Suppliers?: number;
    tier2Suppliers?: number;
    strategicSuppliers?: number;
    preferredSuppliers?: number;
    approvedSuppliers?: number;
    geographicalDistribution?: Record<string, number>;
    concentrationRisk?: number;
    hhiIndex?: number;
    topSupplierShare?: number;
    alternativeSources?: number;
  };

  @Column({ type: 'simple-json', nullable: true })
  categoryTree: {
    unspcsCode?: string;
    unspscVersion?: string;
    gpcCode?: string;
    customCodes?: Record<string, string>;
    attributes?: Record<string, any>;
    specifications?: Record<string, any>;
    complianceRequirements?: string[];
    certificationsRequired?: string[];
  };

  // AI/ML Insights
  @Column({ type: 'simple-json', nullable: true })
  aiInsights: {
    spendForecast?: any;
    savingsOpportunities?: any[];
    riskSignals?: any[];
    marketSignals?: any[];
    supplierRecommendations?: any[];
    priceOptimization?: any;
    demandSensing?: any;
    anomalyDetection?: any;
    lastAnalyzedAt?: string;
    modelVersion?: string;
    confidenceScores?: Record<string, number>;
  };

  // Governance
  @Column({ type: 'uuid', nullable: true })
  categoryManagerId: string;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'categoryManagerId' })
  categoryManager: User;

  @Column({ type: 'uuid', nullable: true })
  categoryLeadId: string;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'categoryLeadId' })
  categoryLead: User;

  @Column({ type: 'simple-json', nullable: true })
  governance: {
    approvalWorkflowId?: string;
    policyIds?: string[];
    complianceFrameworks?: string[];
    auditFrequency?: string;
    lastAuditDate?: string;
    nextAuditDate?: string;
    auditStatus?: string;
    policyExceptions?: any[];
  };

  // Performance Metrics
  @Column({ type: 'simple-json', nullable: true })
  kpis: {
    costReduction?: number;
    costAvoidance?: number;
    supplierPerformance?: number;
    contractCompliance?: number;
    procurementCycleTime?: number;
    purchaseOrderAccuracy?: number;
    invoiceAccuracy?: number;
    disputeRate?: number;
    sustainabilityScore?: number;
    diversitySpendPercentage?: number;
    innovationIndex?: number;
    stakeholderSatisfaction?: number;
  };

  // Budget & Planning
  @Column({ type: 'simple-json', nullable: true })
  budget: {
    fiscalYear?: string;
    allocatedBudget?: number;
    committedSpend?: number;
    actualSpend?: number;
    variance?: number;
    variancePercentage?: number;
    budgetCycles?: any[];
    approvals?: any[];
  };

  // Taxonomy & Classification
  @Column({ type: 'simple-json', nullable: true })
  classification: {
    unspscCode?: string;
    unspscDescription?: string;
    gpcCode?: string;
    gpcDescription?: string;
    customHierarchy?: string[];
    tags?: string[];
    keywords?: string[];
    synonyms?: string[];
    relatedCategories?: string[];
  };

  // Collaboration
  @Column({ type: 'simple-json', nullable: true })
  collaboration: {
    stakeholders?: string[];
    crossFunctionalTeam?: string[];
    executiveSponsor?: string;
    steeringCommittee?: string[];
    meetingCadence?: string;
    communicationChannels?: string[];
    sharedResources?: string[];
  };

  // Metadata
  @Column({ type: 'simple-json', nullable: true })
  metadata: Record<string, any>;

  @Column({ type: 'simple-json', nullable: true })
  customFields: Record<string, any>;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;

  @Column({ type: 'uuid', nullable: true })
  createdById: string;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'createdById' })
  createdBy: User;

  @Column({ type: 'uuid', nullable: true })
  updatedById: string;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'updatedById' })
  updatedBy: User;

  // Relations
  @OneToMany(() => CategoryStrategy, (strategy) => strategy.category)
  strategies: CategoryStrategy[];

  @OneToMany(() => CategoryTaxonomy, (taxonomy) => taxonomy.category)
  taxonomies: CategoryTaxonomy[];

  @OneToMany(() => CategoryBenchmark, (benchmark) => benchmark.category)
  benchmarks: CategoryBenchmark[];

  @OneToMany(() => CategoryMarketIntelligence, (intel) => intel.category)
  marketIntelligence: CategoryMarketIntelligence[];

  @OneToMany(() => CategoryRiskAssessment, (risk) => risk.category)
  riskAssessments: CategoryRiskAssessment[];

  @OneToMany(() => CategorySavingsTracker, (tracker) => tracker.category)
  savingsTrackers: CategorySavingsTracker[];
}