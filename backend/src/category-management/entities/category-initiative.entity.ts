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
import { CategoryStrategy } from './category-strategy.entity';
import { Organization } from '../../iam/entities/organization.entity';
import { User } from '../../iam/entities/user.entity';
import { CategoryInitiativeMilestone } from './category-initiative-milestone.entity';
import { CategoryInitiativeRisk } from './category-initiative-risk.entity';
import { CategoryInitiativeDependency } from './category-initiative-dependency.entity';

export enum InitiativeStatus {
  NOT_STARTED = 'not_started',
  PLANNING = 'planning',
  IN_PROGRESS = 'in_progress',
  ON_HOLD = 'on_hold',
  AT_RISK = 'at_risk',
  COMPLETED = 'completed',
  CANCELLED = 'cancelled',
  DEFERRED = 'deferred',
}

export enum InitiativeType {
  SOURCING = 'sourcing',
  NEGOTIATION = 'negotiation',
  SUPPLIER_DEVELOPMENT = 'supplier_development',
  SUPPLIER_RATIONALIZATION = 'supplier_rationalization',
  CONTRACT_RENEGOTIATION = 'contract_renegotiation',
  PROCESS_IMPROVEMENT = 'process_improvement',
  TECHNOLOGY_ADOPTION = 'technology_adoption',
  DEMAND_MANAGEMENT = 'demand_management',
  SPECIFICATION_OPTIMIZATION = 'specification_optimization',
  VOLUME_CONSOLIDATION = 'volume_consolidation',
  PAYMENT_TERMS_OPTIMIZATION = 'payment_terms_optimization',
  SUSTAINABILITY = 'sustainability',
  DIVERSITY = 'diversity',
  RISK_MITIGATION = 'risk_mitigation',
  COMPLIANCE = 'compliance',
  INNOVATION = 'innovation',
  DIGITAL_TRANSFORMATION = 'digital_transformation',
  CHANGE_MANAGEMENT = 'change_management',
  TRAINING = 'training',
  OTHER = 'other',
}

export enum InitiativePriority {
  LOW = 'low',
  MEDIUM = 'medium',
  HIGH = 'high',
  CRITICAL = 'critical',
}

@Entity('category_initiatives')
@Index(['organizationId', 'status'])
@Index(['strategyId', 'status'])
@Index(['ownerId', 'status'])
@Index(['organizationId', 'priority'])
export class CategoryInitiative {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organizationId: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organizationId' })
  organization: Organization;

  @Column({ type: 'uuid' })
  strategyId: string;

  @ManyToOne(() => CategoryStrategy, (strategy) => strategy.initiatives)
  @JoinColumn({ name: 'strategyId' })
  strategy: CategoryStrategy;

  @Column({ length: 200 })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ type: 'varchar', length: 50, default: InitiativeType.SOURCING })
  type: InitiativeType;

  @Column({ type: 'varchar', length: 50, default: InitiativeStatus.NOT_STARTED })
  status: InitiativeStatus;

  @Column({ type: 'varchar', length: 50, default: InitiativePriority.MEDIUM })
  priority: InitiativePriority;

  @Column({ type: Date, nullable: true })
  plannedStartDate: Date;

  @Column({ type: Date, nullable: true })
  plannedEndDate: Date;

  @Column({ type: Date, nullable: true })
  actualStartDate: Date;

  @Column({ type: Date, nullable: true })
  actualEndDate: Date;

  @Column({ type: 'decimal', precision: 18, scale: 2, default: 0 })
  budget: number;

  @Column({ type: 'decimal', precision: 18, scale: 2, default: 0 })
  actualCost: number;

  @Column({ type: 'decimal', precision: 18, scale: 2, default: 0 })
  expectedSavings: number;

  @Column({ type: 'decimal', precision: 18, scale: 2, default: 0 })
  actualSavings: number;

  @Column({ type: 'decimal', precision: 18, scale: 2, default: 0 })
  costAvoidance: number;

  @Column({ type: 'decimal', precision: 5, scale: 2, default: 0 })
  progressPercentage: number;

  @Column({ type: 'decimal', precision: 5, scale: 2, default: 0 })
  healthScore: number;

  // Scope & Impact
  @Column({ type: 'simple-json', nullable: true })
  scope: {
    categories?: string[];
    suppliers?: string[];
    regions?: string[];
    businessUnits?: string[];
    spendImpact?: number;
    supplierImpact?: number;
    contractImpact?: number;
  };

  @Column({ type: 'simple-json', nullable: true })
  deliverables: Array<{
    id: string;
    name: string;
    description: string;
    type: string;
    status: string;
    dueDate: string;
    ownerId: string;
    dependencies: string[];
    acceptanceCriteria: string[];
  }>;

  @Column({ type: 'simple-json', nullable: true })
  kpis: Array<{
    id: string;
    name: string;
    description: string;
    target: number;
    current: number;
    unit: string;
    frequency: string;
    dataSource: string;
    formula: string;
    baseline: number;
  }>;

  @Column({ type: 'simple-json', nullable: true })
  resources: {
    team?: Array<{ userId: string; role: string; allocation: number; startDate: string; endDate: string }>;
    budget?: number;
    tools?: string[];
    externalSupport?: any[];
    training?: any[];
  };

  @Column({ type: 'simple-json', nullable: true })
  dependencies: {
    internal?: string[];
    external?: string[];
    precedents?: string[];
    successors?: string[];
  };

  @Column({ type: 'simple-json', nullable: true })
  assumptions: Array<{
    id: string;
    description: string;
    impact: string;
    likelihood: string;
    validationStatus: string;
    validatedAt: string;
    validatedBy: string;
  }>;

  @Column({ type: 'simple-json', nullable: true })
  constraints: Array<{
    id: string;
    type: string;
    description: string;
    severity: string;
    mitigation: string;
  }>;

  // Execution Tracking
  @Column({ type: 'simple-json', nullable: true })
  executionPlan: {
    phases?: Array<{
      id: string;
      name: string;
      description: string;
      startDate: string;
      endDate: string;
      status: string;
      deliverables: string[];
      gateCriteria: any[];
    }>;
    methodology?: string;
    governance?: any;
    communicationPlan?: any;
  };

  @Column({ type: 'simple-json', nullable: true })
  currentPhase: {
    id: string;
    name: string;
    startDate: string;
    endDate: string;
    progress: number;
    status: string;
    blockers: string[];
  };

  @Column({ type: 'simple-json', nullable: true })
  issues: Array<{
    id: string;
    title: string;
    description: string;
    severity: string;
    status: string;
    reportedBy: string;
    reportedAt: string;
    assignedTo: string;
    resolution: string;
    resolvedAt: string;
    impact: string;
  }>;

  @Column({ type: 'simple-json', nullable: true })
  decisions: Array<{
    id: string;
    title: string;
    description: string;
    decidedBy: string;
    decidedAt: string;
    rationale: string;
    alternatives: any[];
    impact: string;
  }>;

  @Column({ type: 'simple-json', nullable: true })
  changeRequests: Array<{
    id: string;
    title: string;
    description: string;
    reason: string;
    impact: any;
    status: string;
    requestedBy: string;
    requestedAt: string;
    approvedBy: string;
    approvedAt: string;
  }>;

  // Governance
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

  @Column({ type: 'simple-json', nullable: true })
  steeringCommittee: Array<{
    userId: string;
    role: string;
    meetingFrequency: string;
  }>;

  @Column({ type: 'simple-json', nullable: true })
  approvals: Array<{
    step: number;
    name: string;
    approverId: string;
    status: string;
    approvedAt: string;
    comments: string;
  }>;

  // Reporting
  @Column({ type: 'simple-json', nullable: true })
  reporting: {
    frequency?: string;
    recipients?: string[];
    format?: string;
    lastReportDate?: string;
    nextReportDate?: string;
    templates?: string[];
  };

  @Column({ type: 'simple-json', nullable: true })
  lessonsLearned: Array<{
    id: string;
    category: string;
    description: string;
    impact: string;
    applicability: string;
    documentedBy: string;
    documentedAt: string;
  }>;

  @Column({ type: 'simple-json', nullable: true })
  benefitsRealization: {
    plannedBenefits?: any[];
    realizedBenefits?: any[];
    measurementPlan?: any;
    trackingFrequency?: string;
    responsibleParty?: string;
  };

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
  @OneToMany(() => CategoryInitiativeMilestone, (milestone) => milestone.initiative)
  milestones: CategoryInitiativeMilestone[];

  @OneToMany(() => CategoryInitiativeRisk, (risk) => risk.initiative)
  risks: CategoryInitiativeRisk[];

  @OneToMany(() => CategoryInitiativeDependency, (dep) => dep.initiative)
  initiativeDependencies: CategoryInitiativeDependency[];
}
