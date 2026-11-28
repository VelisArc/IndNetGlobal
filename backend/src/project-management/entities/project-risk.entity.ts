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
import { Organization } from '../../iam/entities/organization.entity';
import { User } from '../../iam/entities/user.entity';
import { Project } from './project.entity';

export enum RiskCategory {
  TECHNICAL = 'technical',
  SCHEDULE = 'schedule',
  BUDGET = 'budget',
  SCOPE = 'scope',
  RESOURCE = 'resource',
  QUALITY = 'quality',
  STAKEHOLDER = 'stakeholder',
  EXTERNAL = 'external',
  LEGAL = 'legal',
  COMPLIANCE = 'compliance',
  SECURITY = 'security',
  OPERATIONAL = 'operational',
  STRATEGIC = 'strategic',
  REPUTATIONAL = 'reputational',
}

export enum RiskStatus {
  IDENTIFIED = 'identified',
  ASSESSED = 'assessed',
  MITIGATING = 'mitigating',
  MONITORING = 'monitoring',
  CLOSED = 'closed',
  ESCALATED = 'escalated',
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
  CRITICAL = 'critical',
}

export enum RiskResponseStrategy {
  AVOID = 'avoid',
  MITIGATE = 'mitigate',
  TRANSFER = 'transfer',
  ACCEPT = 'accept',
  ESCALATE = 'escalate',
  EXPLOIT = 'exploit',
  SHARE = 'share',
  ENHANCE = 'enhance',
}

@Entity('project_risks')
@Index(['organizationId', 'status'])
@Index(['projectId', 'status'])
@Index(['category', 'status'])
@Index(['ownerId', 'status'])
@Index(['probability', 'impact'])
export class ProjectRisk {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', length: 50 })
  riskNumber: string;

  @Column({ type: 'enum', enum: RiskCategory })
  category: RiskCategory;

  @Column({ type: 'enum', enum: RiskStatus, default: RiskStatus.IDENTIFIED })
  status: RiskStatus;

  @Column({ type: 'enum', enum: RiskProbability })
  probability: RiskProbability;

  @Column({ type: 'enum', enum: RiskImpact })
  impact: RiskImpact;

  @Column({ type: 'int', default: 0 })
  riskScore: number;

  @Column({ type: 'enum', enum: RiskResponseStrategy, nullable: true })
  responseStrategy: RiskResponseStrategy;

  @Column({ type: 'varchar', length: 255 })
  title: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ type: 'text', nullable: true })
  cause: string;

  @Column({ type: 'text', nullable: true })
  consequence: string;

  @Column({ type: 'jsonb', nullable: true })
  triggers: string[];

  @Column({ type: 'jsonb', nullable: true })
  mitigationPlan: {
    actions: Array<{
      id: string;
      description: string;
      ownerId: string;
      dueDate: Date;
      status: 'pending' | 'in_progress' | 'completed' | 'cancelled';
      cost?: number;
      effectiveness?: 'low' | 'medium' | 'high';
    }>;
    contingencyPlan?: string;
    fallbackPlan?: string;
    residualProbability?: RiskProbability;
    residualImpact?: RiskImpact;
    residualScore?: number;
  };

  @Column({ type: 'jsonb', nullable: true })
  monitoring: {
    frequency: 'daily' | 'weekly' | 'biweekly' | 'monthly' | 'quarterly';
    indicators: Array<{
      name: string;
      threshold: string;
      currentValue?: string;
      status: 'green' | 'yellow' | 'red';
      lastCheckedAt?: Date;
    }>;
    lastReviewedAt?: Date;
    nextReviewAt?: Date;
    reviewedById?: string;
  };

  @Column({ type: 'jsonb', nullable: true })
  quantitativeAnalysis: {
    expectedMonetaryValue?: number;
    probabilityDistribution?: 'uniform' | 'normal' | 'triangular' | 'pert' | 'beta';
    minImpact?: number;
    mostLikelyImpact?: number;
    maxImpact?: number;
    confidenceLevel?: number;
  };

  @Column({ type: 'jsonb', nullable: true })
  metadata: {
    tags?: string[];
    source?: string;
    identifiedById?: string;
    identifiedAt?: Date;
    escalationLevel?: number;
    escalatedToId?: string;
    escalatedAt?: Date;
    relatedRisks?: string[];
    customFields?: Record<string, any>;
    assessmentNotes?: string;
    statusChangeReason?: string;
  };

  @ManyToOne(() => Project, (project) => project.risks, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'project_id' })
  project: Project;

  @Column({ type: 'uuid' })
  projectId: string;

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
}
