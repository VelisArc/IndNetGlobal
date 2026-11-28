import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  ManyToOne,
  JoinColumn,
  Index,
  OneToMany,
} from 'typeorm';
import { Organization } from '../../iam/entities/organization.entity';
import { User } from '../../iam/entities/user.entity';
import { RiskAssessment } from './risk-assessment.entity';
import { RiskTreatment } from './risk-treatment.entity';
import { RiskIndicator } from './risk-indicator.entity';

export enum RiskCategory {
  STRATEGIC = 'strategic',
  OPERATIONAL = 'operational',
  FINANCIAL = 'financial',
  COMPLIANCE = 'compliance',
  REPUTATIONAL = 'reputational',
  TECHNOLOGY = 'technology',
  CYBERSECURITY = 'cybersecurity',
  ENVIRONMENTAL = 'environmental',
  SOCIAL = 'social',
  GOVERNANCE = 'governance',
  THIRD_PARTY = 'third_party',
  BUSINESS_CONTINUITY = 'business_continuity',
  LEGAL = 'legal',
  PROJECT = 'project',
}

export enum RiskStatus {
  IDENTIFIED = 'identified',
  ASSESSING = 'assessing',
  ASSESSED = 'assessed',
  TREATING = 'treating',
  TREATED = 'treated',
  MONITORING = 'monitoring',
  CLOSED = 'closed',
  ARCHIVED = 'archived',
  ESCALATED = 'escalated',
}

export enum RiskAppetite {
  AVOID = 'avoid',
  REDUCE = 'reduce',
  SHARE = 'share',
  ACCEPT = 'accept',
  EXPLOIT = 'exploit',
}

export enum Likelihood {
  RARE = 'rare',                   // < 10%
  UNLIKELY = 'unlikely',           // 10-30%
  POSSIBLE = 'possible',           // 30-50%
  LIKELY = 'likely',               // 50-70%
  ALMOST_CERTAIN = 'almost_certain', // > 70%
}

export enum Impact {
  INSIGNIFICANT = 'insignificant',
  MINOR = 'minor',
  MODERATE = 'moderate',
  MAJOR = 'major',
  CATASTROPHIC = 'catastrophic',
}

@Entity('risks')
@Index(['organizationId', 'status'])
@Index(['organizationId', 'category'])
@Index(['organizationId', 'riskAppetite'])
@Index(['ownerId', 'status'])
@Index(['riskNumber'], { unique: true })
@Index(['nextReviewDate'])
export class Risk {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', length: 100, unique: true })
  riskNumber: string;

  @Column({ type: 'varchar', length: 255 })
  title: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ type: 'enum', enum: RiskCategory })
  category: RiskCategory;

  @Column({ type: 'enum', enum: RiskStatus, default: RiskStatus.IDENTIFIED })
  status: RiskStatus;

  @Column({ type: 'jsonb', nullable: true })
  riskSource: {
    internal?: string[];
    external?: string[];
    emerging?: string[];
    relatedRisks?: string[];
  };

  @Column({ type: 'jsonb', nullable: true })
  inherentRisk: {
    likelihood: Likelihood;
    impact: Impact;
    riskScore: number; // 1-25
    rationale: string;
  };

  @Column({ type: 'jsonb', nullable: true })
  currentControls: Array<{
    controlId: string;
    controlName: string;
    effectiveness: 'ineffective' | 'partially_effective' | 'effective' | 'highly_effective';
    testingFrequency: string;
    lastTestedAt?: Date;
  }>;

  @Column({ type: 'jsonb', nullable: true })
  residualRisk: {
    likelihood: Likelihood;
    impact: Impact;
    riskScore: number; // 1-25
    rationale: string;
  };

  @Column({ type: 'jsonb', nullable: true })
  targetRisk: {
    likelihood: Likelihood;
    impact: Impact;
    riskScore: number; // 1-25
    targetDate: Date;
  };

  @Column({ type: 'enum', enum: RiskAppetite, nullable: true })
  riskAppetite: RiskAppetite;

  @Column({ type: 'jsonb', nullable: true })
  riskAppetiteJustification: {
    withinAppetite: boolean;
    rationale: string;
    approvedById?: string;
    approvedAt?: Date;
  };

  @Column({ type: 'jsonb', nullable: true })
  financialImpact: {
    estimatedMin?: number;
    estimatedMax?: number;
    currency: string;
    confidenceLevel?: number;
    calculationMethod?: string;
  };

  @Column({ type: 'jsonb', nullable: true })
  keyRiskIndicators: Array<{
    indicatorId: string;
    name: string;
    currentValue: number;
    threshold: number;
    trend: 'improving' | 'stable' | 'deteriorating';
    lastUpdatedAt: Date;
  }>;

  @Column({ type: 'date', nullable: true })
  identifiedAt: Date;

  @Column({ type: 'date', nullable: true })
  assessedAt: Date;

  @Column({ type: 'date', nullable: true })
  treatedAt: Date;

  @Column({ type: 'date', nullable: true })
  nextReviewDate: Date;

  @Column({ type: 'date', nullable: true })
  lastReviewedAt: Date;

  @Column({ type: 'jsonb', nullable: true })
  metadata: {
    tags?: string[];
    subCategory?: string;
    businessUnit?: string;
    process?: string;
    system?: string;
    projectId?: string;
    customFields?: Record<string, any>;
  };

  @ManyToOne(() => Organization, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ type: 'uuid' })
  organizationId: string;

  @ManyToOne(() => User, { onDelete: 'SET NULL' })
  @JoinColumn({ name: 'owner_id' })
  owner: User;

  @Column({ type: 'uuid' })
  ownerId: string;

  @ManyToOne(() => User, { onDelete: 'SET NULL' })
  @JoinColumn({ name: 'identified_by_id' })
  identifiedBy: User;

  @Column({ type: 'uuid' })
  identifiedById: string;

  @ManyToOne(() => User, { onDelete: 'SET NULL' })
  @JoinColumn({ name: 'created_by_id' })
  createdBy: User;

  @Column({ type: 'uuid' })
  createdById: string;

  @ManyToOne(() => User, { onDelete: 'SET NULL' })
  @JoinColumn({ name: 'updated_by_id' })
  updatedBy: User;

  @Column({ type: 'uuid', nullable: true })
  updatedById: string;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;

  @OneToMany(() => RiskAssessment, (assessment) => assessment.risk)
  assessments: RiskAssessment[];

  @OneToMany(() => RiskTreatment, (treatment) => treatment.risk)
  treatments: RiskTreatment[];

  @OneToMany(() => RiskIndicator, (indicator) => indicator.risk)
  indicators: RiskIndicator[];
}
