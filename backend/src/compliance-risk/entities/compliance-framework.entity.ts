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
import { ComplianceRequirement } from './compliance-requirement.entity';
import { ComplianceAssessment } from './compliance-assessment.entity';

export enum FrameworkType {
  REGULATORY = 'regulatory',
  INDUSTRY_STANDARD = 'industry_standard',
  INTERNAL_POLICY = 'internal_policy',
  CONTRACTUAL = 'contractual',
  CERTIFICATION = 'certification',
}

export enum FrameworkStatus {
  DRAFT = 'draft',
  ACTIVE = 'active',
  DEPRECATED = 'deprecated',
  ARCHIVED = 'archived',
}

@Entity('compliance_frameworks')
@Index(['organizationId', 'status'])
@Index(['organizationId', 'type'])
@Index(['code'], { unique: true })
export class ComplianceFramework {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', length: 50, unique: true })
  code: string;

  @Column({ type: 'varchar', length: 255 })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ type: 'enum', enum: FrameworkType })
  type: FrameworkType;

  @Column({ type: 'enum', enum: FrameworkStatus, default: FrameworkStatus.DRAFT })
  status: FrameworkStatus;

  @Column({ type: 'varchar', length: 100, nullable: true })
  version: string;

  @Column({ type: 'date', nullable: true })
  effectiveDate: Date;

  @Column({ type: 'date', nullable: true })
  expirationDate: Date;

  @Column({ type: 'jsonb', nullable: true })
  scope: {
    jurisdictions?: string[];
    industries?: string[];
    entityTypes?: string[];
    dataTypes?: string[];
    businessUnits?: string[];
  };

  @Column({ type: 'jsonb', nullable: true })
  metadata: {
    tags?: string[];
    category?: string;
    issuingBody?: string;
    referenceUrl?: string;
    relatedFrameworks?: string[];
    customFields?: Record<string, any>;
  };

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

  @OneToMany(() => ComplianceRequirement, (requirement) => requirement.framework)
  requirements: ComplianceRequirement[];

  @OneToMany(() => ComplianceAssessment, (assessment) => assessment.framework)
  assessments: ComplianceAssessment[];
}