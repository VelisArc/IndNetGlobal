import {
  Entity,
  Column,
  PrimaryGeneratedColumn,
  CreateDateColumn,
  UpdateDateColumn,
  ManyToOne,
  JoinColumn,
  Index,
  OneToMany,
} from 'typeorm';
import { Category } from './category.entity';
import { Organization } from '../../iam/entities/organization.entity';
import { User } from '../../iam/entities/user.entity';
import { CategoryInitiative } from './category-initiative.entity';

export enum StrategyStatus {
  DRAFT = 'draft',
  IN_REVIEW = 'in_review',
  APPROVED = 'approved',
  ACTIVE = 'active',
  ON_HOLD = 'on_hold',
  COMPLETED = 'completed',
  CANCELLED = 'cancelled',
  SUPERSEDED = 'superseded',
}

export enum StrategyApproach {
  LEVERAGE = 'leverage',
  STRATEGIC = 'strategic',
  BOTTLENECK = 'bottleneck',
  ROUTINE = 'routine',
  CONSOLIDATE = 'consolidate',
  DIVERSIFY = 'diversify',
  INSOURCE = 'insource',
  OUTSOURCE = 'outsource',
  PARTNER = 'partner',
  INNOVATE = 'innovate',
  TRANSFORM = 'transform',
  DIVEST = 'divest',
}

export enum SourcingStrategy {
  SINGLE_SOURCE = 'single_source',
  SOLE_SOURCE = 'sole_source',
  DUAL_SOURCE = 'dual_source',
  MULTI_SOURCE = 'multi_source',
  COMPETITIVE_BID = 'competitive_bid',
  STRATEGIC_PARTNERSHIP = 'strategic_partnership',
  JOINT_VENTURE = 'joint_venture',
  VMI = 'vmi',
  CONSIGNMENT = 'consignment',
  FRAMEWORK_AGREEMENT = 'framework_agreement',
  SPOT_BUY = 'spot_buy',
  E_AUCTION = 'e_auction',
  CATALOG = 'catalog',
  MARKETPLACE = 'marketplace',
}

@Entity('category_strategies')
@Index(['organizationId', 'status'])
@Index(['categoryId', 'status'])
@Index(['organizationId', 'fiscalYear'])
export class CategoryStrategy {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organizationId: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organizationId' })
  organization: Organization;

  @Column({ type: 'uuid' })
  categoryId: string;

  @ManyToOne(() => Category, (category) => category.strategies)
  @JoinColumn({ name: 'categoryId' })
  category: Category;

  @Column({ length: 200 })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ type: 'varchar', length: 50, default: StrategyStatus.DRAFT })
  status: StrategyStatus;

  @Column({ type: 'varchar', length: 50, nullable: true })
  approach: StrategyApproach;

  @Column({ type: 'varchar', length: 50, nullable: true })
  sourcingStrategy: SourcingStrategy;

  @Column({ type: 'varchar', length: 20, nullable: true })
  fiscalYear: string;

  @Column({ type: Date, nullable: true })
  effectiveDate: Date;

  @Column({ type: Date, nullable: true })
  expiryDate: Date;

  // Financial Targets
  @Column({ type: 'decimal', precision: 18, scale: 2, default: 0 })
  annualSpend: number;

  @Column({ type: 'decimal', precision: 18, scale: 2, default: 0 })
  savingsTarget: number;

  @Column({ type: 'decimal', precision: 18, scale: 2, default: 0 })
  savingsAchieved: number;

  @Column({ type: 'decimal', precision: 5, scale: 2, default: 0 })
  progressPercentage: number;

  @Column({ type: 'decimal', precision: 18, scale: 2, default: 0 })
  costAvoidanceTarget: number;

  @Column({ type: 'decimal', precision: 18, scale: 2, default: 0 })
  costAvoidanceAchieved: number;

  @Column({ type: 'decimal', precision: 18, scale: 2, default: 0 })
  budgetAllocated: number;

  @Column({ type: 'decimal', precision: 18, scale: 2, default: 0 })
  budgetConsumed: number;

  // Strategy Details
  @Column({ type: 'simple-json', nullable: true })
  objectives: {
    primary?: string[];
    secondary?: string[];
    kpis?: Array<{ name: string; target: number; current: number; unit: string }>;
    successCriteria?: string[];
  };

  @Column({ type: 'simple-json', nullable: true })
  keyInitiatives: Array<{
    id: string;
    name: string;
    description: string;
    type: string;
    priority: string;
    status: string;
    startDate: string;
    endDate: string;
    ownerId: string;
    budget: number;
    expectedSavings: number;
    actualSavings: number;
    kpis: any[];
    dependencies: string[];
    risks: any[];
    milestones: any[];
  }>;

  @Column({ type: 'simple-json', nullable: true })
  supplierStrategy: {
    segmentation?: Record<string, any>;
    rationalizationTargets?: any;
    developmentPlan?: any;
    diversificationTargets?: any;
    preferredSupplierCriteria?: any;
    performanceTargets?: any;
    relationshipModel?: string;
    contractStrategy?: any;
  };

  @Column({ type: 'simple-json', nullable: true })
  marketStrategy: {
    marketApproach?: string;
    timingStrategy?: string;
    geographicStrategy?: string;
    technologyStrategy?: string;
    sustainabilityStrategy?: string;
    innovationStrategy?: string;
    riskStrategy?: string;
  };

  @Column({ type: 'simple-json', nullable: true })
  negotiationStrategy: {
    approach?: string;
    leveragePoints?: string[];
    concessionStrategy?: any;
    walkAwayPoints?: any;
    creativeOptions?: any[];
    teamComposition?: any[];
    preparationPlan?: any;
  };

  @Column({ type: 'simple-json', nullable: true })
  riskManagement: {
    identifiedRisks?: any[];
    mitigationPlans?: any[];
    contingencyPlans?: any[];
    riskAppetite?: string;
    monitoringPlan?: any;
  };

  @Column({ type: 'simple-json', nullable: true })
  changeManagement: {
    stakeholders?: any[];
    communicationPlan?: any;
    trainingPlan?: any;
    adoptionMetrics?: any;
    resistanceMitigation?: any;
  };

  @Column({ type: 'simple-json', nullable: true })
  sustainability: {
    goals?: any[];
    targets?: any;
    reportingFramework?: string;
    certifications?: string[];
    carbonReductionTarget?: number;
    circularEconomyInitiatives?: any[];
    diversityInclusionTargets?: any;
  };

  @Column({ type: 'simple-json', nullable: true })
  digitalTransformation: {
    automationOpportunities?: any[];
    aiMlUseCases?: any[];
    digitalTools?: any[];
    dataStrategy?: any;
    technologyRoadmap?: any;
  };

  // Governance
  @Column({ type: 'uuid', nullable: true })
  ownerId: string;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'ownerId' })
  owner: User;

  @Column({ type: 'simple-json', nullable: true })
  approvalWorkflow: {
    workflowId?: string;
    currentStep?: number;
    status?: string;
    approvers?: any[];
    history?: any[];
  };

  @Column({ type: 'simple-json', nullable: true })
  stakeholders: Array<{
    userId: string;
    role: string;
    influence: string;
    interest: string;
    engagementLevel: string;
  }>;

  @Column({ type: 'simple-json', nullable: true })
  executiveSponsor: {
    userId: string;
    name: string;
    title: string;
    commitmentLevel: string;
  };

  // Performance Tracking
  @Column({ type: 'simple-json', nullable: true })
  performance: {
    monthlyTracking?: any[];
    quarterlyReviews?: any[];
    annualReview?: any;
    varianceAnalysis?: any;
    correctiveActions?: any[];
    lessonsLearned?: any[];
  };

  @Column({ type: 'simple-json', nullable: true })
  benchmarks: {
    internalBenchmarks?: any[];
    externalBenchmarks?: any[];
    industryBenchmarks?: any[];
    bestPracticeComparisons?: any[];
  };

  // Version Control
  @Column({ type: 'simple-json', nullable: true })
  versioning: {
    currentVersion: string;
    versions: Array<{
      version: string;
      changelog: string;
      createdAt: string;
      createdBy: string;
      isActive: boolean;
    }>;
    rollbackVersion: string | null;
  };

  @Column({ type: 'int', default: 1 })
  version: number;

  @Column({ type: 'uuid', nullable: true })
  previousVersionId: string;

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
  @OneToMany(() => CategoryInitiative, (initiative) => initiative.strategy)
  initiatives: CategoryInitiative[];
}
