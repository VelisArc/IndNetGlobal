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
import { Organization } from '../../iam/entities/organization.entity';

export enum ScorecardPeriod {
  MONTHLY = 'monthly',
  QUARTERLY = 'quarterly',
  SEMI_ANNUAL = 'semi_annual',
  ANNUAL = 'annual',
}

export enum ScorecardStatus {
  DRAFT = 'draft',
  PUBLISHED = 'published',
  ACKNOWLEDGED = 'acknowledged',
  ARCHIVED = 'archived',
}

@Entity('procurement_scorecards')
@Index(['organizationId', 'period'])
@Index(['organizationId', 'status'])
export class ProcurementScorecard {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organizationId: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organizationId' })
  organization: Organization;

  @Column({ length: 200 })
  name: string;

  @Column({ type: 'varchar', length: 20 })
  period: ScorecardPeriod;

  @Column({ length: 20 })
  periodValue: string;

  @Column({ type: Date })
  periodStart: Date;

  @Column({ type: Date })
  periodEnd: Date;

  @Column({ type: 'varchar', length: 50, default: ScorecardStatus.DRAFT })
  status: ScorecardStatus;

  @Column({ type: 'simple-json', nullable: true })
  metrics: {
    // Efficiency
    procurementCycleTime?: number;
    requisitionToPoTime?: number;
    poProcessingCost?: number;
    invoicesPerFte?: number;
    touchlessPoRate?: number;
    automationRate?: number;
    // Effectiveness
    spendUnderManagement?: number;
    contractCoverage?: number;
    maverickSpend?: number;
    savingsRate?: number;
    savingsRealizationRate?: number;
    supplierPerformance?: number;
    onTimeDelivery?: number;
    qualityDefectRate?: number;
    // Financial
    totalSpend?: number;
    costSavings?: number;
    costAvoidance?: number;
    workingCapitalImpact?: number;
    earlyPaymentDiscount?: number;
    // Compliance
    policyCompliance?: number;
    approvalCompliance?: number;
    auditFindings?: number;
    diversitySpend?: number;
    sustainabilityScore?: number;
    // Stakeholder
    stakeholderSatisfaction?: number;
    internalNps?: number;
    serviceLevel?: number;
  };

  @Column({ type: 'simple-json', nullable: true })
  scores: {
    efficiency?: number;
    effectiveness?: number;
    financial?: number;
    compliance?: number;
    stakeholder?: number;
    overall?: number;
    grade?: string;
  };

  @Column({ type: 'simple-json', nullable: true })
  benchmarks: {
    industry?: Record<string, number>;
    peerGroup?: Record<string, number>;
    bestInClass?: Record<string, number>;
    internalTarget?: Record<string, number>;
  };

  @Column({ type: 'simple-json', nullable: true })
  trends: Record<string, string>;

  @Column({ type: 'simple-json', nullable: true })
  highlights: string[];

  @Column({ type: 'simple-json', nullable: true })
  improvementAreas: string[];

  @Column({ type: 'simple-json', nullable: true })
  actions: Array<{
    action: string;
    owner: string;
    targetDate: string;
    status: string;
  }>;

  @Column({ type: 'simple-json', nullable: true })
  metadata: Record<string, any>;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}
