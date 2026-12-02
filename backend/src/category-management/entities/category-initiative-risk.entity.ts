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
import { CategoryInitiative } from './category-initiative.entity';
import { Organization } from '../../iam/entities/organization.entity';
import { User } from '../../iam/entities/user.entity';

export enum RiskStatus {
  IDENTIFIED = 'identified',
  ASSESSED = 'assessed',
  MITIGATING = 'mitigating',
  MONITORING = 'monitoring',
  CLOSED = 'closed',
  ESCALATED = 'escalated',
}

export enum RiskCategory {
  STRATEGIC = 'strategic',
  FINANCIAL = 'financial',
  OPERATIONAL = 'operational',
  COMPLIANCE = 'compliance',
  REPUTATIONAL = 'reputational',
  TECHNOLOGICAL = 'technological',
  SUPPLIER = 'supplier',
  MARKET = 'market',
  REGULATORY = 'regulatory',
  ENVIRONMENTAL = 'environmental',
  RESOURCE = 'resource',
  SCHEDULE = 'schedule',
  SCOPE = 'scope',
  QUALITY = 'quality',
  STAKEHOLDER = 'stakeholder',
}

export enum RiskProbability {
  VERY_LOW = 'very_low',
  LOW = 'low',
  MEDIUM = 'medium',
  HIGH = 'high',
  VERY_HIGH = 'very_high',
}

export enum RiskImpact {
  NEGLIGIBLE = 'negligible',
  MINOR = 'minor',
  MODERATE = 'moderate',
  MAJOR = 'major',
  CATASTROPHIC = 'catastrophic',
}

@Entity('category_initiative_risks')
@Index(['initiativeId', 'status'])
@Index(['organizationId', 'probability', 'impact'])
export class CategoryInitiativeRisk {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organizationId: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organizationId' })
  organization: Organization;

  @Column({ type: 'uuid' })
  initiativeId: string;

  @ManyToOne(() => CategoryInitiative, (initiative) => initiative.risks)
  @JoinColumn({ name: 'initiativeId' })
  initiative: CategoryInitiative;

  @Column({ length: 200 })
  title: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ type: 'varchar', length: 50, default: RiskCategory.OPERATIONAL })
  category: RiskCategory;

  @Column({ type: 'varchar', length: 50, default: RiskProbability.MEDIUM })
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
  };

  @Column({ type: 'simple-json', nullable: true })
  mitigation: {
    strategy?: string;
    actions?: Array<{
      id: string;
      description: string;
      ownerId: string;
      dueDate: string;
      status: string;
      effectiveness: string;
      cost: number;
    }>;
    contingencyPlan?: string;
    fallbackPlan?: string;
    residualRiskAfterMitigation?: number;
  };

  @Column({ type: 'simple-json', nullable: true })
  monitoring: {
    frequency?: string;
    indicators?: string[];
    thresholds?: any;
    lastReviewDate?: string;
    nextReviewDate?: string;
    reviewerId?: string;
    escalationPath?: string[];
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
