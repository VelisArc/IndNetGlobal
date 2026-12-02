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

export enum SavingsType {
  COST_REDUCTION = 'cost_reduction',
  COST_AVOIDANCE = 'cost_avoidance',
  TOTAL_COST_OF_OWNERSHIP = 'total_cost_of_ownership',
  PROCESS_EFFICIENCY = 'process_efficiency',
  VOLUME_CONSOLIDATION = 'volume_consolidation',
  SPECIFICATION_OPTIMIZATION = 'specification_optimization',
  PAYMENT_TERMS = 'payment_terms',
  DEMAND_MANAGEMENT = 'demand_management',
  SUPPLIER_RATIONALIZATION = 'supplier_rationalization',
  CONTRACT_RENEGOTIATION = 'contract_renegotiation',
  E_AUCTION = 'e_auction',
  STRATEGIC_SOURCING = 'strategic_sourcing',
  INNOVATION = 'innovation',
  SUSTAINABILITY = 'sustainability',
  RISK_MITIGATION = 'risk_mitigation',
  OTHER = 'other',
}

export enum SavingsStatus {
  IDENTIFIED = 'identified',
  VALIDATING = 'validating',
  VALIDATED = 'validated',
  APPROVED = 'approved',
  IN_PROGRESS = 'in_progress',
  IMPLEMENTED = 'implemented',
  REALIZED = 'realized',
  VERIFIED = 'verified',
  REJECTED = 'rejected',
  ON_HOLD = 'on_hold',
  CANCELLED = 'cancelled',
}

export enum SavingsValidationMethod {
  HISTORICAL_COMPARISON = 'historical_comparison',
  MARKET_BENCHMARK = 'market_benchmark',
  SHOULD_COST_MODEL = 'should_cost_model',
  COMPETITIVE_QUOTE = 'competitive_quote',
  SUPPLIER_CONFIRMATION = 'supplier_confirmation',
  FINANCE_VALIDATION = 'finance_validation',
  THIRD_PARTY_AUDIT = 'third_party_audit',
  CONTRACTUAL = 'contractual',
  BASELINE_COMPARISON = 'baseline_comparison',
  ACTIVITY_BASED = 'activity_based',
}

export enum SavingsCategory {
  HARD = 'hard',
  SOFT = 'soft',
  COST_AVOIDANCE = 'cost_avoidance',
  REVENUE_GENERATION = 'revenue_generation',
  WORKING_CAPITAL = 'working_capital',
}

@Entity('category_savings_trackers')
@Index(['organizationId', 'status'])
@Index(['categoryId', 'status'])
@Index(['organizationId', 'fiscalYear'])
@Index(['initiativeId'])
export class CategorySavingsTracker {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organizationId: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organizationId' })
  organization: Organization;

  @Column({ type: 'uuid' })
  categoryId: string;

  @ManyToOne(() => Category, (category) => category.savingsTrackers)
  @JoinColumn({ name: 'categoryId' })
  category: Category;

  @Column({ type: 'uuid', nullable: true })
  initiativeId: string;

  @Column({ length: 200 })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ type: 'varchar', length: 50 })
  type: SavingsType;

  @Column({ type: 'varchar', length: 50, default: SavingsCategory.HARD })
  savingsCategory: SavingsCategory;

  @Column({ type: 'varchar', length: 50, default: SavingsStatus.IDENTIFIED })
  status: SavingsStatus;

  @Column({ type: 'varchar', length: 20, nullable: true })
  fiscalYear: string;

  @Column({ type: Date, nullable: true })
  identifiedDate: Date;

  @Column({ type: Date, nullable: true })
  validatedDate: Date;

  @Column({ type: Date, nullable: true })
  approvedDate: Date;

  @Column({ type: Date, nullable: true })
  implementationStartDate: Date;

  @Column({ type: Date, nullable: true })
  implementationEndDate: Date;

  @Column({ type: Date, nullable: true })
  realizedDate: Date;

  @Column({ type: Date, nullable: true })
  verifiedDate: Date;

  // Financials
  @Column({ type: 'decimal', precision: 18, scale: 2, default: 0 })
  identifiedAmount: number;

  @Column({ type: 'decimal', precision: 18, scale: 2, default: 0 })
  validatedAmount: number;

  @Column({ type: 'decimal', precision: 18, scale: 2, default: 0 })
  approvedAmount: number;

  @Column({ type: 'decimal', precision: 18, scale: 2, default: 0 })
  implementedAmount: number;

  @Column({ type: 'decimal', precision: 18, scale: 2, default: 0 })
  realizedAmount: number;

  @Column({ type: 'decimal', precision: 18, scale: 2, default: 0 })
  verifiedAmount: number;

  @Column({ type: 'decimal', precision: 18, scale: 2, default: 0 })
  ytdRealized: number;

  @Column({ type: 'decimal', precision: 18, scale: 2, default: 0 })
  forecastedAnnualized: number;

  @Column({ type: 'decimal', precision: 5, scale: 2, default: 0 })
  confidenceLevel: number;

  @Column({ type: 'varchar', length: 50, nullable: true })
  validationMethod: SavingsValidationMethod;

  @Column({ type: 'simple-json', nullable: true })
  baseline: {
    description: string;
    period: string;
    spendAmount: number;
    volume: number;
    unitPrice: number;
    specifications: any;
    supplier: string;
    contractTerms: any;
    assumptions: string[];
  };

  @Column({ type: 'simple-json', nullable: true })
  newState: {
    description: string;
    period: string;
    spendAmount: number;
    volume: number;
    unitPrice: number;
    specifications: any;
    supplier: string;
    contractTerms: any;
    assumptions: string[];
  };

  @Column({ type: 'simple-json', nullable: true })
  calculation: {
    methodology: string;
    formula: string;
    parameters: Record<string, any>;
    assumptions: string[];
    exclusions: string[];
    sensitivityAnalysis: any;
  };

  @Column({ type: 'simple-json', nullable: true })
  validation: {
    method: string;
    validatorId: string;
    validatedAt: string;
    evidence: string[];
    adjustments: any[];
    notes: string;
    financeApproval: boolean;
    financeApproverId: string;
    financeApprovedAt: string;
  };

  @Column({ type: 'simple-json', nullable: true })
  implementation: {
    plan: string;
    milestones: any[];
    resources: any[];
    budget: number;
    actualCost: number;
    risks: any[];
    dependencies: string[];
    ownerId: string;
    sponsorId: string;
    status: string;
    progressPercentage: number;
    blockers: string[];
  };

  @Column({ type: 'simple-json', nullable: true })
  realization: {
    trackingMethod: string;
    dataSources: string[];
    frequency: string;
    lastMeasuredAt: string;
    nextMeasurementAt: string;
    variance: number;
    varianceReason: string;
    correctiveActions: any[];
    sustainabilityPlan: string;
  };

  @Column({ type: 'simple-json', nullable: true })
  verification: {
    method: string;
    verifierId: string;
    verifiedAt: string;
    evidence: string[];
    adjustments: any[];
    notes: string;
    auditTrail: any[];
  };

  @Column({ type: 'simple-json', nullable: true })
  supplierImpact: Array<{
    supplierId: string;
    supplierName: string;
    currentSpend: number;
    projectedSpend: number;
    savingsAmount: number;
    contractImpact: string;
    relationshipImpact: string;
  }>;

  @Column({ type: 'simple-json', nullable: true })
  stakeholderImpact: Array<{
    stakeholderId: string;
    stakeholderName: string;
    impactType: string;
    impactDescription: string;
    sentiment: string;
    engagementLevel: string;
  }>;

  @Column({ type: 'simple-json', nullable: true })
  riskFactors: Array<{
    id: string;
    description: string;
    probability: string;
    impact: string;
    mitigation: string;
    status: string;
  }>;

  @Column({ type: 'simple-json', nullable: true })
  approvals: Array<{
    step: number;
    name: string;
    approverId: string;
    role: string;
    status: string;
    approvedAt: string;
    comments: string;
    amount: number;
  }>;

  @Column({ type: 'simple-json', nullable: true })
  tags: string[];

  @Column({ type: 'simple-json', nullable: true })
  linkedInitiatives: string[];

  @Column({ type: 'simple-json', nullable: true })
  linkedContracts: string[];

  @Column({ type: 'simple-json', nullable: true })
  linkedSuppliers: string[];

  @Column({ type: 'uuid', nullable: true })
  ownerId: string;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'ownerId' })
  owner: User;

  @Column({ type: 'uuid', nullable: true })
  sponsorId: string;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'sponsorId' })
  sponsor: User;
  @Column({ type: 'uuid', nullable: true })
  financeValidatorId: string;
  @ManyToOne(() => User)
  @JoinColumn({ name: 'financeValidatorId' })
  financeValidator: User;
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
