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

export enum ExitReason {
  PERFORMANCE = 'performance',
  COST = 'cost',
  STRATEGIC_CHANGE = 'strategic_change',
  MERGER_ACQUISITION = 'merger_acquisition',
  CONTRACT_EXPIRY = 'contract_expiry',
  COMPLIANCE = 'compliance',
  QUALITY = 'quality',
  DELIVERY = 'delivery',
  INNOVATION = 'innovation',
  FINANCIAL_INSTABILITY = 'financial_instability',
  GEOPOLITICAL = 'geopolitical',
  ESG = 'esg',
  TECHNOLOGY = 'technology',
  RELATIONSHIP = 'relationship',
  MUTUAL_AGREEMENT = 'mutual_agreement',
  OTHER = 'other',
}

export enum ExitType {
  PLANNED = 'planned',
  EMERGENCY = 'emergency',
  MUTUAL = 'mutual',
  FORCE_MAJEURE = 'force_majeure',
  BREACH = 'breach',
  INSOLVENCY = 'insolvency',
}

export enum ExitStatus {
  INITIATED = 'initiated',
  PLANNING = 'planning',
  TRANSITION = 'transition',
  KNOWLEDGE_TRANSFER = 'knowledge_transfer',
  ASSET_RECOVERY = 'asset_recovery',
  FINAL_SETTLEMENT = 'final_settlement',
  COMPLETED = 'completed',
  ON_HOLD = 'on_hold',
  CANCELLED = 'cancelled',
}

export enum ExitPhase {
  NOTIFICATION = 'notification',
  TRANSITION_PLANNING = 'transition_planning',
  ALTERNATE_SOURCING = 'alternate_sourcing',
  KNOWLEDGE_TRANSFER = 'knowledge_transfer',
  ASSET_RECOVERY = 'asset_recovery',
  SYSTEM_DISENGAGEMENT = 'system_disengagement',
  FINAL_AUDIT = 'final_audit',
  SETTLEMENT = 'settlement',
  CLOSURE = 'closure',
}

@Entity('supplier_exits')
@Index(['lifecycleId', 'status'])
@Index(['organizationId', 'status'])
@Index(['organizationId', 'exitType'])
export class SupplierExit {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organizationId: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organizationId' })
  organization: Organization;

  @Column({ type: 'uuid' })
  lifecycleId: string;

  @ManyToOne(() => SupplierLifecycle, (lifecycle) => lifecycle.exits)
  @JoinColumn({ name: 'lifecycleId' })
  lifecycle: SupplierLifecycle;

  @Column({ length: 200 })
  name: string;

  @Column({ type: 'varchar', length: 50 })
  reason: ExitReason;

  @Column({ type: 'varchar', length: 50 })
  exitType: ExitType;

  @Column({ type: 'varchar', length: 50, default: ExitStatus.INITIATED })
  status: ExitStatus;

  @Column({ type: 'varchar', length: 50, default: ExitPhase.NOTIFICATION })
  currentPhase: ExitPhase;

  @Column({ type: Date, nullable: true })
  initiatedDate: Date;

  @Column({ type: Date, nullable: true })
  plannedExitDate: Date;

  @Column({ type: Date, nullable: true })
  actualExitDate: Date;

  @Column({ type: Date, nullable: true })
  noticeDate: Date;

  @Column({ type: 'int', default: 90 })
  noticePeriodDays: number;

  @Column({ type: 'simple-json', nullable: true })
  justification: {
    primaryReason: string;
    supportingReasons: string[];
    evidence: string[];
    financialImpact: any;
    operationalImpact: any;
    riskAssessment: any;
    stakeholderImpact: any;
  };

  @Column({ type: 'simple-json', nullable: true })
  transitionPlan: {
    phases: Array<{
      phase: string;
      name: string;
      description: string;
      startDate: string;
      endDate: string;
      ownerId: string;
      dependencies: string[];
      deliverables: string[];
      gateCriteria: any[];
      status: string;
      progress: number;
    }>;
    alternateSuppliers: Array<{
      supplierId: string;
      supplierName: string;
      readinessLevel: string;
      categoriesCovered: string[];
      transitionDate: string;
      status: string;
    }>;
    knowledgeTransfer: Array<{
      area: string;
      description: string;
      sourceContacts: string[];
      targetContacts: string[];
      method: string;
      status: string;
      completedAt?: string;
      documents: string[];
    }>;
    assetRecovery: Array<{
      assetType: string;
      description: string;
      location: string;
      quantity: number;
      value: number;
      recoveryMethod: string;
      status: string;
      recoveredAt?: string;
    }>;
    systemDisengagement: Array<{
      system: string;
      integrationPoints: string[];
      disengagementMethod: string;
      testPlan: string;
      status: string;
      completedAt?: string;
    }>;
    finalAudit: {
      scope: string[];
      auditor: string;
      scheduledDate: string;
      completedDate?: string;
      findings: any[];
      status: string;
    };
  };

  @Column({ type: 'simple-json', nullable: true })
  financialSettlement: {
    outstandingPayments: number;
    disputedAmounts: number;
    credits: number;
    penalties: number;
    earlyTerminationFees: number;
    transitionCosts: number;
    netSettlement: number;
    paymentSchedule: any[];
    status: string;
    settledAt?: string;
  };

  @Column({ type: 'simple-json', nullable: true })
  legal: {
    contractTerminationClause: string;
    noticeCompliance: boolean;
    disputeResolution: string;
    ipHandling: any;
    dataReturn: any;
    confidentialityObligations: any;
    nonCompete: any;
    legalReviewCompleted: boolean;
    legalReviewerId: string;
    reviewedAt?: string;
  };

  @Column({ type: 'simple-json', nullable: true })
  communication: {
    internalStakeholders: any[];
    supplierCommunication: any[];
    customerCommunication: any[];
    regulatoryNotifications: any[];
    publicAnnouncement: any;
  };

  @Column({ type: 'simple-json', nullable: true })
  lessonsLearned: Array<{
    category: string;
    description: string;
    impact: string;
    recommendation: string;
    applicableTo: string[];
    documentedBy: string;
    documentedAt: string;
  }>;

  @Column({ type: 'simple-json', nullable: true })
  postExitReview: {
    conducted: boolean;
    conductedAt?: string;
    conductedBy?: string;
    objectivesMet: boolean;
    transitionEffectiveness: number;
    costAccuracy: number;
    timelineAdherence: number;
    stakeholderSatisfaction: number;
    keySuccesses: string[];
    keyChallenges: string[];
    recommendations: string[];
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
