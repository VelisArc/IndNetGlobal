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

export enum RiskCategory {
  FINANCIAL = 'financial',
  OPERATIONAL = 'operational',
  QUALITY = 'quality',
  DELIVERY = 'delivery',
  COMPLIANCE = 'compliance',
  REPUTATIONAL = 'reputational',
  CYBER = 'cyber',
  GEOPOLITICAL = 'geopolitical',
  ESG = 'esg',
  CONCENTRATION = 'concentration',
  STRATEGIC = 'strategic',
  INNOVATION = 'innovation',
  LEGAL = 'legal',
  SUPPLY_CHAIN = 'supply_chain',
}

export enum RiskStatus {
  IDENTIFIED = 'identified',
  ASSESSED = 'assessed',
  MITIGATING = 'mitigating',
  MONITORING = 'monitoring',
  ESCALATED = 'escalated',
  ACCEPTED = 'accepted',
  CLOSED = 'closed',
}

export enum RiskProbability {
  RARE = 'rare',
  UNLIKELY = 'unlikely',
  POSSIBLE = 'possible',
  LIKELY = 'likely',
  ALMOST_CERTAIN = 'almost_certain',
}

export enum RiskImpact {
  INSIGNIFICANT = 'insignificant',
  MINOR = 'minor',
  MODERATE = 'moderate',
  MAJOR = 'major',
  CATASTROPHIC = 'catastrophic',
}

@Entity('supplier_risks')
@Index(['lifecycleId', 'status'])
@Index(['organizationId', 'category'])
@Index(['organizationId', 'probability', 'impact'])
export class SupplierRisk {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organizationId: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organizationId' })
  organization: Organization;

  @Column({ type: 'uuid' })
  lifecycleId: string;

  @ManyToOne(() => SupplierLifecycle, (lifecycle) => lifecycle.risks)
  @JoinColumn({ name: 'lifecycleId' })
  lifecycle: SupplierLifecycle;

  @Column({ length: 200 })
  title: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ type: 'varchar', length: 50 })
  category: RiskCategory;

  @Column({ type: 'varchar', length: 50, default: RiskProbability.POSSIBLE })
  probability: RiskProbability;

  @Column({ type: 'varchar', length: 50, default: RiskImpact.MODERATE })
  impact: RiskImpact;

  @Column({ type: 'int', default: 0 })
  riskScore: number;

  @Column({ type: 'varchar', length: 50, default: RiskStatus.IDENTIFIED })
  status: RiskStatus;

  @Column({ type: 'simple-json', nullable: true })
  assessment: {
    inherentRisk?: number;
    residualRisk?: number;
    targetRisk?: number;
    riskVelocity?: string;
    riskTrend?: string;
    keyDrivers?: string[];
    assumptions?: string[];
    dataSources?: string[];
    assessedAt?: string;
    assessedBy?: string;
  };

  @Column({ type: 'simple-json', nullable: true })
  indicators: Array<{
    id: string;
    name: string;
    type: string;
    currentValue: number;
    threshold: number;
    trend: string;
    dataSource: string;
    frequency: string;
    lastUpdated: string;
  }>;

  @Column({ type: 'simple-json', nullable: true })
  mitigation: {
    strategy?: string;
    actions?: Array<{
      id: string;
      description: string;
      ownerId: string;
      dueDate: string;
      status: string;
      effectiveness: number;
      cost: number;
      progress: number;
    }>;
    contingencyPlan?: string;
    fallbackPlan?: string;
    residualRiskAfterMitigation?: number;
    targetDate?: string;
    budget?: number;
  };

  @Column({ type: 'simple-json', nullable: true })
  monitoring: {
    frequency?: string;
    responsibleParty?: string;
    keyIndicators?: string[];
    thresholds?: any;
    escalationTriggers?: any[];
    reportingRequirements?: any[];
    tools?: string[];
    lastReviewDate?: string;
    nextReviewDate?: string;
  };

  @Column({ type: 'simple-json', nullable: true })
  scenarios: Array<{
    name: string;
    description: string;
    probability: number;
    impact: number;
    triggers: string[];
    consequences: string[];
    responsePlan: string[];
  }>;

  @Column({ type: 'simple-json', nullable: true })
  insurance: {
    coverage?: any[];
    gaps?: any[];
    recommendedCoverage?: any[];
  };

  @Column({ type: 'simple-json', nullable: true })
  businessContinuity: {
    planExists: boolean;
    lastTested?: string;
    rto?: number;
    rpo?: number;
    gaps?: string[];
    testingSchedule?: any[];
  };

  @Column({ type: 'uuid', nullable: true })
  ownerId: string;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'ownerId' })
  owner: User;

  @Column({ type: 'uuid', nullable: true })
  identifiedById: string;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'identifiedById' })
  identifiedBy: User;

  @Column({ type: Date, nullable: true })
  identifiedDate: Date;

  @Column({ type: Date, nullable: true })
  targetClosureDate: Date;

  @Column({ type: Date, nullable: true })
  actualClosureDate: Date;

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
