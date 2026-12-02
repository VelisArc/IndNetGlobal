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
import { SupplierLifecycle } from './supplier-lifecycle.entity';
import { Organization } from '../../iam/entities/organization.entity';
import { User } from '../../iam/entities/user.entity';

export enum DevelopmentStatus {
  PLANNED = 'planned',
  ACTIVE = 'active',
  ON_HOLD = 'on_hold',
  COMPLETED = 'completed',
  CANCELLED = 'cancelled',
  DEFERRED = 'deferred',
}

export enum DevelopmentType {
  CAPABILITY_BUILDING = 'capability_building',
  QUALITY_IMPROVEMENT = 'quality_improvement',
  PROCESS_OPTIMIZATION = 'process_optimization',
  TECHNOLOGY_UPGRADE = 'technology_upgrade',
  CAPACITY_EXPANSION = 'capacity_expansion',
  SUSTAINABILITY = 'sustainability',
  INNOVATION = 'innovation',
  WORKFORCE_DEVELOPMENT = 'workforce_development',
  CERTIFICATION = 'certification',
  COMPLIANCE = 'compliance',
  FINANCIAL_STRENGTHENING = 'financial_strengthening',
  RISK_REDUCTION = 'risk_reduction',
}

export enum DevelopmentPriority {
  LOW = 'low',
  MEDIUM = 'medium',
  HIGH = 'high',
  CRITICAL = 'critical',
}

@Entity('supplier_developments')
@Index(['lifecycleId', 'status'])
@Index(['organizationId', 'status'])
@Index(['organizationId', 'priority'])
export class SupplierDevelopment {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organizationId: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organizationId' })
  organization: Organization;

  @Column({ type: 'uuid' })
  lifecycleId: string;

  @ManyToOne(() => SupplierLifecycle, (lifecycle) => lifecycle.developments)
  @JoinColumn({ name: 'lifecycleId' })
  lifecycle: SupplierLifecycle;

  @Column({ length: 200 })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ type: 'varchar', length: 50 })
  type: DevelopmentType;

  @Column({ type: 'varchar', length: 50, default: DevelopmentStatus.PLANNED })
  status: DevelopmentStatus;

  @Column({ type: 'varchar', length: 50, default: DevelopmentPriority.MEDIUM })
  priority: DevelopmentPriority;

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
  expectedBenefit: number;

  @Column({ type: 'decimal', precision: 18, scale: 2, default: 0 })
  actualBenefit: number;

  @Column({ type: 'decimal', precision: 5, scale: 2, default: 0 })
  progressPercentage: number;

  @Column({ type: 'simple-json', nullable: true })
  objectives: Array<{
    id: string;
    description: string;
    metric: string;
    baseline: number;
    target: number;
    current: number;
    unit: string;
    status: string;
  }>;

  @Column({ type: 'simple-json', nullable: true })
  milestones: Array<{
    id: string;
    name: string;
    description: string;
    plannedDate: string;
    actualDate?: string;
    status: string;
    deliverables: string[];
    criteria: any[];
  }>;

  @Column({ type: 'simple-json', nullable: true })
  activities: Array<{
    id: string;
    name: string;
    description: string;
    type: string;
    ownerId: string;
    startDate: string;
    endDate: string;
    status: string;
    progress: number;
    resources: any[];
    dependencies: string[];
  }>;

  @Column({ type: 'simple-json', nullable: true })
  resources: {
    internalTeam?: Array<{ userId: string; role: string; allocation: number }>;
    externalConsultants?: any[];
    trainingPrograms?: any[];
    technologyInvestments?: any[];
    budgetAllocation?: Record<string, number>;
  };

  @Column({ type: 'simple-json', nullable: true })
  risks: Array<{
    id: string;
    description: string;
    probability: string;
    impact: string;
    mitigation: string;
    ownerId: string;
    status: string;
  }>;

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
  }>;

  @Column({ type: 'simple-json', nullable: true })
  outcomes: {
    capabilitiesImproved?: string[];
    certificationsAchieved?: string[];
    processesOptimized?: string[];
    technologyUpgraded?: string[];
    capacityIncreased?: number;
    qualityImproved?: number;
    costReduced?: number;
    sustainabilityImproved?: any;
    innovationEnabled?: any;
  };

  @Column({ type: 'simple-json', nullable: true })
  measurements: Array<{
    metric: string;
    baseline: number;
    current: number;
    target: number;
    unit: string;
    measurementDate: string;
    dataSource: string;
  }>;

  @Column({ type: 'simple-json', nullable: true })
  supplierCommitment: {
    committed: boolean;
    commitmentDate?: string;
    committedBy?: string;
    resourcesCommitted?: any;
    milestonesAccepted?: boolean;
  };

  @Column({ type: 'simple-json', nullable: true })
  governance: {
    steeringCommittee?: Array<{ userId: string; role: string }>;
    meetingCadence?: string;
    reportingFormat?: string;
    escalationPath?: any[];
  };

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
