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
import { ComplianceAssessment } from './compliance-assessment.entity';
import { ComplianceRequirement } from './compliance-requirement.entity';
import { ComplianceControl } from './compliance-control.entity';
import { Organization } from '../../iam/entities/organization.entity';
import { User } from '../../iam/entities/user.entity';

export enum FindingType {
  NON_CONFORMITY = 'non_conformity',
  OBSERVATION = 'observation',
  OPPORTUNITY_FOR_IMPROVEMENT = 'opportunity_for_improvement',
  BEST_PRACTICE = 'best_practice',
  POSITIVE_FINDING = 'positive_finding',
}

export enum FindingSeverity {
  CRITICAL = 'critical',
  HIGH = 'high',
  MEDIUM = 'medium',
  LOW = 'low',
  INFORMATIONAL = 'informational',
}

export enum FindingStatus {
  OPEN = 'open',
  IN_PROGRESS = 'in_progress',
  PENDING_VERIFICATION = 'pending_verification',
  RESOLVED = 'resolved',
  ACCEPTED_RISK = 'accepted_risk',
  FALSE_POSITIVE = 'false_positive',
  DUPLICATE = 'duplicate',
  CLOSED = 'closed',
}

@Entity('compliance_findings')
@Index(['assessmentId', 'status'])
@Index(['requirementId', 'status'])
@Index(['organizationId', 'status', 'severity'])
@Index(['assigneeId', 'status'])
@Index(['findingNumber'], { unique: true })
export class ComplianceFinding {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', length: 100, unique: true })
  findingNumber: string;

  @Column({ type: 'enum', enum: FindingType })
  type: FindingType;

  @Column({ type: 'enum', enum: FindingSeverity })
  severity: FindingSeverity;

  @Column({ type: 'enum', enum: FindingStatus, default: FindingStatus.OPEN })
  status: FindingStatus;

  @Column({ type: 'varchar', length: 255 })
  title: string;

  @Column({ type: 'text' })
  description: string;

  @Column({ type: 'text', nullable: true })
  rootCause: string;

  @Column({ type: 'text', nullable: true })
  impact: string;

  @Column({ type: 'jsonb', nullable: true })
  evidence: Array<{
    type: 'document' | 'screenshot' | 'log' | 'interview' | 'observation' | 'data';
    reference: string;
    description: string;
    collectedAt: Date;
    collectedById: string;
  }>;

  @Column({ type: 'jsonb', nullable: true })
  recommendation: {
    description: string;
    priority: 'immediate' | 'high' | 'medium' | 'low';
    estimatedEffortDays?: number;
    responsibleRole?: string;
    dependencies?: string[];
  };

  @Column({ type: 'jsonb', nullable: true })
  remediation: {
    plan?: string;
    actions?: Array<{
      id: string;
      description: string;
      assigneeId: string;
      dueDate: Date;
      status: 'not_started' | 'in_progress' | 'completed' | 'blocked';
      completedAt?: Date;
      evidence?: string;
    }>;
    targetResolutionDate?: Date;
    actualResolutionDate?: Date;
    verifiedById?: string;
    verifiedAt?: Date;
    verificationEvidence?: string;
  };

  @Column({ type: 'jsonb', nullable: true })
  riskAssessment: {
    likelihood: 'rare' | 'unlikely' | 'possible' | 'likely' | 'almost_certain';
    impact: 'insignificant' | 'minor' | 'moderate' | 'major' | 'catastrophic';
    riskScore: number;
    residualRiskScore?: number;
    riskAppetiteAligned?: boolean;
  };

  @Column({ type: 'jsonb', nullable: true })
  metadata: {
    tags?: string[];
    category?: string;
    cweId?: string;
    cveId?: string;
    regulatoryReference?: string;
    customFields?: Record<string, any>;
  };

  @ManyToOne(() => ComplianceAssessment, (assessment) => assessment.findings, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'assessment_id' })
  assessment: ComplianceAssessment;

  @Column({ type: 'uuid' })
  assessmentId: string;

  @ManyToOne(() => ComplianceRequirement, { onDelete: 'SET NULL' })
  @JoinColumn({ name: 'requirement_id' })
  requirement: ComplianceRequirement;

  @Column({ type: 'uuid', nullable: true })
  requirementId: string;

  @ManyToOne(() => ComplianceControl, { onDelete: 'SET NULL' })
  @JoinColumn({ name: 'control_id' })
  control: ComplianceControl;

  @Column({ type: 'uuid', nullable: true })
  controlId: string;

  @ManyToOne(() => Organization, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ type: 'uuid' })
  organizationId: string;

  @ManyToOne(() => User, { onDelete: 'SET NULL' })
  @JoinColumn({ name: 'assignee_id' })
  assignee: User;

  @Column({ type: 'uuid', nullable: true })
  assigneeId: string;

  @ManyToOne(() => User, { onDelete: 'SET NULL' })
  @JoinColumn({ name: 'identified_by_id' })
  identifiedBy: User;

  @Column({ type: 'uuid' })
  identifiedById: string;

  @ManyToOne(() => User, { onDelete: 'SET NULL' })
  @JoinColumn({ name: 'verified_by_id' })
  verifiedBy: User;

  @Column({ type: 'uuid', nullable: true })
  verifiedById: string;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}
