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
import { ComplianceFramework } from './compliance-framework.entity';
import { ComplianceRequirement } from './compliance-requirement.entity';
import { Organization } from '../../iam/entities/organization.entity';
import { User } from '../../iam/entities/user.entity';
import { ComplianceFinding } from './compliance-finding.entity';

export enum AssessmentType {
  SELF_ASSESSMENT = 'self_assessment',
  INTERNAL_AUDIT = 'internal_audit',
  EXTERNAL_AUDIT = 'external_audit',
  REGULATORY_EXAMINATION = 'regulatory_examination',
  CERTIFICATION_AUDIT = 'certification_audit',
  SUPPLIER_ASSESSMENT = 'supplier_assessment',
  CONTINUOUS_MONITORING = 'continuous_monitoring',
  RISK_ASSESSMENT = 'risk_assessment',
}

export enum AssessmentStatus {
  PLANNED = 'planned',
  IN_PROGRESS = 'in_progress',
  UNDER_REVIEW = 'under_review',
  COMPLETED = 'completed',
  CANCELLED = 'cancelled',
  ON_HOLD = 'on_hold',
}

export enum AssessmentScope {
  FULL = 'full',
  TARGETED = 'targeted',
  FOLLOW_UP = 'follow_up',
  SAMPLING = 'sampling',
}

export enum MaturityLevel {
  INITIAL = 'initial',           // Level 1 - Ad hoc
  MANAGED = 'managed',           // Level 2 - Repeatable
  DEFINED = 'defined',           // Level 3 - Defined
  QUANTITATIVELY_MANAGED = 'quantitatively_managed', // Level 4 - Managed
  OPTIMIZING = 'optimizing',     // Level 5 - Optimizing
}

@Entity('compliance_assessments')
@Index(['frameworkId', 'status'])
@Index(['organizationId', 'status'])
@Index(['leadAssessorId', 'status'])
@Index(['startDate', 'endDate'])
@Index(['assessmentNumber'], { unique: true })
export class ComplianceAssessment {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', length: 100, unique: true })
  assessmentNumber: string;

  @Column({ type: 'varchar', length: 255 })
  title: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ type: 'enum', enum: AssessmentType })
  type: AssessmentType;

  @Column({ type: 'enum', enum: AssessmentStatus, default: AssessmentStatus.PLANNED })
  status: AssessmentStatus;

  @Column({ type: 'enum', enum: AssessmentScope, default: AssessmentScope.FULL })
  scope: AssessmentScope;

  @Column({ type: 'date' })
  startDate: Date;

  @Column({ type: 'date' })
  endDate: Date;

  @Column({ type: 'date', nullable: true })
  completedAt: Date;

  @Column({ type: 'jsonb', nullable: true })
  scopeDetails: {
    frameworks?: string[];
    requirements?: string[];
    businessUnits?: string[];
    systems?: string[];
    processes?: string[];
    locations?: string[];
    exclusions?: string[];
  };

  @Column({ type: 'jsonb', nullable: true })
  methodology: {
    standards?: string[];
    approach?: string;
    samplingMethod?: string;
    sampleSize?: number;
    confidenceLevel?: number;
  };

  @Column({ type: 'jsonb', nullable: true })
  results: {
    overallRating?: 'compliant' | 'largely_compliant' | 'partially_compliant' | 'non_compliant' | 'not_assessed';
    maturityLevel?: MaturityLevel;
    complianceScore?: number; // 0-100
    totalRequirements?: number;
    compliantRequirements?: number;
    partiallyCompliantRequirements?: number;
    nonCompliantRequirements?: number;
    notApplicableRequirements?: number;
    notAssessedRequirements?: number;
    criticalFindings?: number;
    highFindings?: number;
    mediumFindings?: number;
    lowFindings?: number;
    observations?: number;
  };

  @Column({ type: 'jsonb', nullable: true })
  summary: {
    executiveSummary?: string;
    keyStrengths?: string[];
    keyWeaknesses?: string[];
    recommendations?: string[];
    managementResponse?: string;
  };

  @Column({ type: 'jsonb', nullable: true })
  metadata: {
    tags?: string[];
    externalAuditor?: string;
    certificationBody?: string;
    reportReference?: string;
    customFields?: Record<string, any>;
  };

  @ManyToOne(() => ComplianceFramework, (framework) => framework.assessments, { onDelete: 'SET NULL' })
  @JoinColumn({ name: 'framework_id' })
  framework: ComplianceFramework;

  @Column({ type: 'uuid', nullable: true })
  frameworkId: string;

  @ManyToOne(() => ComplianceRequirement, { onDelete: 'SET NULL' })
  @JoinColumn({ name: 'requirement_id' })
  requirement: ComplianceRequirement;

  @Column({ type: 'uuid', nullable: true })
  requirementId: string;

  @ManyToOne(() => Organization, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ type: 'uuid' })
  organizationId: string;

  @ManyToOne(() => User, { onDelete: 'SET NULL' })
  @JoinColumn({ name: 'lead_assessor_id' })
  leadAssessor: User;

  @Column({ type: 'uuid', nullable: true })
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

  @OneToMany(() => ComplianceFinding, (finding) => finding.assessment)
  findings: ComplianceFinding[];
}
