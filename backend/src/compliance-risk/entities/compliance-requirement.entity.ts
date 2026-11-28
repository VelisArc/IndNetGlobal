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
import { Organization } from '../../iam/entities/organization.entity';
import { User } from '../../iam/entities/user.entity';
import { ComplianceControl } from './compliance-control.entity';
import { ComplianceAssessment } from './compliance-assessment.entity';

export enum RequirementType {
  MANDATORY = 'mandatory',
  RECOMMENDED = 'recommended',
  OPTIONAL = 'optional',
  CONDITIONAL = 'conditional',
}

export enum RequirementCategory {
  DATA_PROTECTION = 'data_protection',
  FINANCIAL_REPORTING = 'financial_reporting',
  ENVIRONMENTAL = 'environmental',
  HEALTH_SAFETY = 'health_safety',
  ANTI_CORRUPTION = 'anti_corruption',
  EXPORT_CONTROL = 'export_control',
  LABOR_RIGHTS = 'labor_rights',
  PRODUCT_SAFETY = 'product_safety',
  CYBERSECURITY = 'cybersecurity',
  BUSINESS_CONTINUITY = 'business_continuity',
  ESG = 'esg',
  CUSTOM = 'custom',
}

export enum RequirementPriority {
  LOW = 'low',
  MEDIUM = 'medium',
  HIGH = 'high',
  CRITICAL = 'critical',
}

@Entity('compliance_requirements')
@Index(['frameworkId', 'category'])
@Index(['organizationId', 'category'])
@Index(['requirementId'], { unique: true })
export class ComplianceRequirement {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', length: 100, unique: true })
  requirementId: string;

  @Column({ type: 'varchar', length: 255 })
  title: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ type: 'enum', enum: RequirementType, default: RequirementType.MANDATORY })
  type: RequirementType;

  @Column({ type: 'enum', enum: RequirementCategory })
  category: RequirementCategory;

  @Column({ type: 'enum', enum: RequirementPriority, default: RequirementPriority.MEDIUM })
  priority: RequirementPriority;

  @Column({ type: 'text', nullable: true })
  legalReference: string;

  @Column({ type: 'jsonb', nullable: true })
  applicability: {
    jurisdictions?: string[];
    industries?: string[];
    entitySizes?: string[];
    dataTypes?: string[];
    businessActivities?: string[];
    conditions?: Record<string, any>;
  };

  @Column({ type: 'jsonb', nullable: true })
  evidenceRequirements: Array<{
    name: string;
    description: string;
    type: 'document' | 'certificate' | 'report' | 'log' | 'screenshot' | 'attestation' | 'third_party';
    frequency: 'one_time' | 'annual' | 'semi_annual' | 'quarterly' | 'monthly' | 'continuous';
    retentionPeriodYears?: number;
  }>;

  @Column({ type: 'jsonb', nullable: true })
  implementationGuidance: {
    steps?: Array<{
      order: number;
      description: string;
      responsibleRole?: string;
      estimatedEffortDays?: number;
    }>;
    bestPractices?: string[];
    commonPitfalls?: string[];
    relatedRequirements?: string[];
  };

  @Column({ type: 'jsonb', nullable: true })
  riskImpact: {
    likelihood: 'rare' | 'unlikely' | 'possible' | 'likely' | 'almost_certain';
    impact: 'insignificant' | 'minor' | 'moderate' | 'major' | 'catastrophic';
    riskScore: number;
    consequences?: string[];
  };

  @Column({ type: 'jsonb', nullable: true })
  metadata: {
    tags?: string[];
    version?: string;
    lastReviewedAt?: Date;
    nextReviewDate?: Date;
    customFields?: Record<string, any>;
  };

  @ManyToOne(() => ComplianceFramework, (framework) => framework.requirements, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'framework_id' })
  framework: ComplianceFramework;

  @Column({ type: 'uuid' })
  frameworkId: string;

  @ManyToOne(() => Organization, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ type: 'uuid' })
  organizationId: string;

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

  @OneToMany(() => ComplianceControl, (control) => control.requirement)
  controls: ComplianceControl[];

  @OneToMany(() => ComplianceAssessment, (assessment) => assessment.requirement)
  assessments: ComplianceAssessment[];
}