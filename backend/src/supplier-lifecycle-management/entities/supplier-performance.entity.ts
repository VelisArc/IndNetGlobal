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

export enum PerformanceReviewType {
  MONTHLY = 'monthly',
  QUARTERLY = 'quarterly',
  SEMI_ANNUAL = 'semi_annual',
  ANNUAL = 'annual',
  INCIDENT_DRIVEN = 'incident_driven',
  CONTRACT_RENEWAL = 'contract_renewal',
  AD_HOC = 'ad_hoc',
}

export enum PerformanceStatus {
  DRAFT = 'draft',
  IN_REVIEW = 'in_review',
  FINALIZED = 'finalized',
  ACKNOWLEDGED = 'acknowledged',
  DISPUTED = 'disputed',
  ARCHIVED = 'archived',
}

@Entity('supplier_performances')
@Index(['lifecycleId', 'reviewPeriod'])
@Index(['organizationId', 'reviewPeriod'])
@Index(['organizationId', 'status'])
export class SupplierPerformance {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organizationId: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organizationId' })
  organization: Organization;

  @Column({ type: 'uuid' })
  lifecycleId: string;

  @ManyToOne(() => SupplierLifecycle, (lifecycle) => lifecycle.performances)
  @JoinColumn({ name: 'lifecycleId' })
  lifecycle: SupplierLifecycle;

  @Column({ length: 200 })
  name: string;

  @Column({ type: 'varchar', length: 50 })
  reviewType: PerformanceReviewType;

  @Column({ length: 20 })
  reviewPeriod: string;

  @Column({ type: Date })
  reviewDate: Date;

  @Column({ type: Date, nullable: true })
  periodStart: Date;

  @Column({ type: Date, nullable: true })
  periodEnd: Date;

  @Column({ type: 'varchar', length: 50, default: PerformanceStatus.DRAFT })
  status: PerformanceStatus;

  @Column({ type: 'simple-json', nullable: true })
  metrics: {
    delivery: {
      onTimeDeliveryRate?: number;
      earlyDeliveryRate?: number;
      lateDeliveryRate?: number;
      averageDelayDays?: number;
      otifRate?: number;
      perfectOrderRate?: number;
      leadTimeVariability?: number;
      expediteRate?: number;
    };
    quality: {
      defectRate?: number;
      ppm?: number;
      firstPassYield?: number;
      scrapRate?: number;
      reworkRate?: number;
      customerComplaints?: number;
      warrantyClaims?: number;
      auditScore?: number;
      certificationStatus?: string;
    };
    cost: {
      costReductionAchieved?: number;
      costAvoidanceAchieved?: number;
      priceCompetitiveness?: number;
      totalCostOfOwnership?: number;
      paymentTermsCompliance?: number;
      invoiceAccuracy?: number;
    };
    responsiveness: {
      inquiryResponseTime?: number;
      quoteTurnaroundTime?: number;
      changeRequestResponseTime?: number;
      issueResolutionTime?: number;
      communicationRating?: number;
      escalationHandling?: number;
    };
    innovation: {
      ideasSubmitted?: number;
      ideasImplemented?: number;
      newProductsIntroduced?: number;
      processImprovements?: number;
      technologyAdoption?: number;
      collaborationScore?: number;
    };
    sustainability: {
      carbonFootprint?: number;
      wasteReduction?: number;
      energyEfficiency?: number;
      sustainableMaterials?: number;
      diversitySpend?: number;
      esgRating?: number;
    };
    financial: {
      financialHealthScore?: number;
      revenueGrowth?: number;
      profitability?: number;
      creditRating?: string;
      paymentRisk?: number;
    };
    risk: {
      supplyContinuityRisk?: number;
      singleSourceRisk?: number;
      geopoliticalRisk?: number;
      complianceRisk?: number;
      cyberRisk?: number;
    };
  };

  @Column({ type: 'simple-json', nullable: true })
  scores: {
    delivery?: number;
    quality?: number;
    cost?: number;
    responsiveness?: number;
    innovation?: number;
    sustainability?: number;
    financial?: number;
    risk?: number;
    overall?: number;
    grade?: string;
  };

  @Column({ type: 'simple-json', nullable: true })
  benchmarks: {
    internalBenchmark?: Record<string, number>;
    industryBenchmark?: Record<string, number>;
    peerBenchmark?: Record<string, number>;
    bestInClass?: Record<string, number>;
  };

  @Column({ type: 'simple-json', nullable: true })
  trends: {
    deliveryTrend?: string;
    qualityTrend?: string;
    costTrend?: string;
    responsivenessTrend?: string;
    overallTrend?: string;
    periodOverPeriodChange?: Record<string, number>;
  };

  @Column({ type: 'simple-json', nullable: true })
  strengths: Array<{
    area: string;
    description: string;
    evidence: string[];
    impact: string;
  }>;

  @Column({ type: 'simple-json', nullable: true })
  improvementAreas: Array<{
    area: string;
    description: string;
    currentPerformance: number;
    targetPerformance: number;
    priority: string;
    recommendedActions: string[];
    ownerId: string;
    dueDate: string;
  }>;

  @Column({ type: 'simple-json', nullable: true })
  actionPlan: Array<{
    id: string;
    action: string;
    area: string;
    ownerId: string;
    dueDate: string;
    status: string;
    progress: number;
    outcome: string;
  }>;

  @Column({ type: 'simple-json', nullable: true })
  incidents: Array<{
    id: string;
    date: string;
    type: string;
    severity: string;
    description: string;
    rootCause: string;
    correctiveAction: string;
    preventiveAction: string;
    status: string;
    impact: any;
  }>;

  @Column({ type: 'simple-json', nullable: true })
  recognitions: Array<{
    id: string;
    type: string;
    description: string;
    date: string;
    awardedBy: string;
  }>;

  @Column({ type: 'simple-json', nullable: true })
  feedback: {
    internalStakeholders?: Array<{
      userId: string;
      role: string;
      rating: number;
      comments: string;
    }>;
    supplierSelfAssessment?: any;
    supplierFeedback?: any;
    netPromoterScore?: number;
  };

  @Column({ type: 'simple-json', nullable: true })
  supplierResponse: {
    acknowledged: boolean;
    acknowledgedAt?: string;
    acknowledgedBy?: string;
    comments?: string;
    disputes?: Array<{
      metric: string;
      supplierView: string;
      evidence: string[];
      resolution: string;
    }>;
    actionPlanAccepted: boolean;
  };

  @Column({ type: 'uuid', nullable: true })
  reviewerId: string;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'reviewerId' })
  reviewer: User;

  @Column({ type: 'uuid', nullable: true })
  approverId: string;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'approverId' })
  approver: User;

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
