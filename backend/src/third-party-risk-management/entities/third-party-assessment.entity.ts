import {
  Entity, PrimaryGeneratedColumn, Column, CreateDateColumn, UpdateDateColumn,
  Index, ManyToOne, JoinColumn,
} from 'typeorm';
import { Organization } from '../../iam/entities/organization.entity';
import { ThirdParty } from './third-party.entity';

export enum AssessmentType {
  ONBOARDING = 'onboarding',
  PERIODIC = 'periodic',
  EVENT_DRIVEN = 'event_driven',
  OFFBOARDING = 'offboarding',
}

export enum AssessmentStatus {
  DRAFT = 'draft',
  IN_PROGRESS = 'in_progress',
  COMPLETED = 'completed',
}

export enum AssessmentRiskLevel {
  CRITICAL = 'critical',
  HIGH = 'high',
  MEDIUM = 'medium',
  LOW = 'low',
}

export const RISK_DIMENSION_WEIGHTS: Record<string, number> = {
  financial: 0.15,
  operational: 0.15,
  compliance: 0.15,
  cybersecurity: 0.2,
  privacy: 0.1,
  esg: 0.05,
  geopolitical: 0.1,
  concentration: 0.1,
};

@Entity('third_party_assessments')
@Index(['organizationId', 'partyId'])
@Index(['organizationId', 'status'])
export class ThirdPartyAssessment {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  @Index()
  organizationId: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organizationId' })
  organization: Organization;

  @Column({ type: 'uuid' })
  @Index()
  partyId: string;

  @ManyToOne(() => ThirdParty, (p) => p.assessments, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'partyId' })
  party: ThirdParty;

  @Column({ type: 'enum', enum: AssessmentType, default: AssessmentType.ONBOARDING })
  assessmentType: AssessmentType;

  @Column({ type: 'enum', enum: AssessmentStatus, default: AssessmentStatus.DRAFT })
  status: AssessmentStatus;

  @Column({ type: 'jsonb', nullable: true })
  dimensionScores: Record<string, number>;

  @Column({ type: 'decimal', precision: 5, scale: 2, default: 0 })
  overallScore: number;

  @Column({ type: 'enum', enum: AssessmentRiskLevel, default: AssessmentRiskLevel.MEDIUM })
  riskLevel: AssessmentRiskLevel;

  @Column({ type: 'jsonb', nullable: true })
  findings: any[];

  @Column({ nullable: true })
  assessor: string;

  @Column({ nullable: true })
  dueDate: Date;

  @Column({ nullable: true })
  completedAt: Date;

  @Column({ nullable: true })
  notes: string;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}
