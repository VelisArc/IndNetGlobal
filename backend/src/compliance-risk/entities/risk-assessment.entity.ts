import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  ManyToOne,
  JoinColumn,
  Index,
} from 'typeorm';
import { Risk } from './risk.entity';
import { Organization } from '../../iam/entities/organization.entity';
import { User } from '../../iam/entities/user.entity';

export enum AssessmentMethod {
  QUALITATIVE = 'qualitative',
  QUANTITATIVE = 'quantitative',
  SEMI_QUANTITATIVE = 'semi_quantitative',
  SCENARIO_ANALYSIS = 'scenario_analysis',
  MONTE_CARLO = 'monte_carlo',
  BOW_TIE = 'bow_tie',
  FAULT_TREE = 'fault_tree',
  EVENT_TREE = 'event_tree',
  HAZOP = 'hazop',
  FMEA = 'fmea',
}

export enum AssessmentStatus {
  PLANNED = 'planned',
  IN_PROGRESS = 'in_progress',
  UNDER_REVIEW = 'under_review',
  COMPLETED = 'completed',
  APPROVED = 'approved',
  REJECTED = 'rejected',
  ARCHIVED = 'archived',
}

@Entity('risk_assessments')
@Index(['riskId', 'status'])
@Index(['organizationId', 'status'])
@Index(['leadAssessorId', 'status'])
@Index(['assessmentDate'])
@Index(['assessmentNumber'], { unique: true })
export class RiskAssessment {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', length: 100, unique: true })
  assessmentNumber: string;

  @Column({ type: 'enum', enum: AssessmentMethod })
  method: AssessmentMethod;

  @Column({ type: 'enum', enum: AssessmentStatus, default: AssessmentStatus.PLANNED })
  status: AssessmentStatus;

  @Column({ type: 'date' })
  assessmentDate: Date;

  @Column({ type: 'date', nullable: true })
  completedAt: Date;

  @Column({ type: 'jsonb', nullable: true })
  context: {
    scope: string;
    assumptions: string[];
    limitations: string[];
    timeHorizon: string;
    confidenceLevel: number;
  };

  @Column({ type: 'jsonb', nullable: true })
  likelihoodAssessment: {
    value: 'rare' | 'unlikely' | 'possible' | 'likely' | 'almost_certain';
    score: number; // 1-5
    rationale: string;
    evidence: string[];
    dataSources: string[];
    expertJudgments?: Array<{
      expertId: string;
      expertName: string;
      assessment: string;
      confidence: number;
    }>;
  };

  @Column({ type: 'jsonb', nullable: true })
  impactAssessment: {
    value: 'insignificant' | 'minor' | 'moderate' | 'major' | 'catastrophic';
    score: number; // 1-5
    rationale: string;
    financialImpact?: {
      min: number;
      max: number;
      mostLikely: number;
      currency: string;
    };
    nonFinancialImpacts?: Array<{
      type: string;
      description: string;
      severity: number;
    }>;
    evidence: string[];
    dataSources: string[];
  };

  @Column({ type: 'jsonb', nullable: true })
  riskRating: {
    inherentScore: number; // 1-25
    residualScore: number; // 1-25
    targetScore: number; // 1-25
    rating: 'very_low' | 'low' | 'medium' | 'high' | 'very_high' | 'extreme';
    trend: 'improving' | 'stable' | 'deteriorating';
  };

  @Column({ type: 'jsonb', nullable: true })
  controlAssessment: Array<{
    controlId: string;
    controlName: string;
    designEffectiveness: 'ineffective' | 'partially_effective' | 'effective' | 'highly_effective';
    operatingEffectiveness: 'ineffective' | 'partially_effective' | 'effective' | 'highly_effective';
    testingResults?: string;
    gaps?: string[];
  }>;

  @Column({ type: 'jsonb', nullable: true })
  scenarios: Array<{
    id: string;
    name: string;
    description: string;
    likelihood: number;
    impact: number;
    riskScore: number;
    triggers: string[];
    earlyWarnings: string[];
  }>;

  @Column({ type: 'jsonb', nullable: true })
  sensitivityAnalysis: {
    keyVariables: Array<{
      variable: string;
      baseValue: number;
      impactOnRisk: number;
    }>;
    tornadoData?: Array<{
      variable: string;
      lowImpact: number;
      highImpact: number;
    }>;
  };

  @Column({ type: 'jsonb', nullable: true })
  recommendations: Array<{
    id: string;
    description: string;
    priority: 'critical' | 'high' | 'medium' | 'low';
    estimatedCost?: number;
    estimatedBenefit?: number;
    responsibleRole?: string;
    targetDate?: Date;
  }>;

  @Column({ type: 'jsonb', nullable: true })
  metadata: {
    tags?: string[];
    version?: number;
    previousAssessmentId?: string;
    customFields?: Record<string, any>;
  };

  @ManyToOne(() => Risk, (risk) => risk.assessments, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'risk_id' })
  risk: Risk;

  @Column({ type: 'uuid' })
  riskId: string;

  @ManyToOne(() => Organization, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ type: 'uuid' })
  organizationId: string;

  @ManyToOne(() => User, { onDelete: 'SET NULL' })
  @JoinColumn({ name: 'lead_assessor_id' })
  leadAssessor: User;

  @Column({ type: 'uuid' })
  leadAssessorId: string;

  @ManyToOne(() => User, { onDelete: 'SET NULL' })
  @JoinColumn({ name: 'reviewed_by_id' })
  reviewedBy: User;

  @Column({ type: 'uuid', nullable: true })
  reviewedById: string;

  @ManyToOne(() => User, { onDelete: 'SET NULL' })
  @JoinColumn({ name: 'approved_by_id' })
  approvedBy: User;

  @Column({ type: 'uuid', nullable: true })
  approvedById: string;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}
