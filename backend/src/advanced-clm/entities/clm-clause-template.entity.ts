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
import { Organization } from '../../iam/entities/organization.entity';
import { User } from '../../iam/entities/user.entity';

export enum ClauseTemplateCategory {
  GENERAL = 'general',
  COMMERCIAL = 'commercial',
  LEGAL = 'legal',
  FINANCIAL = 'financial',
  OPERATIONAL = 'operational',
  TECHNICAL = 'technical',
  COMPLIANCE = 'compliance',
  RISK = 'risk',
  IP = 'intellectual_property',
  DATA = 'data_protection',
  EMPLOYMENT = 'employment',
  PROCUREMENT = 'procurement',
  SALES = 'sales',
  PARTNERSHIP = 'partnership',
  CUSTOM = 'custom',
}

@Entity('clm_clause_templates')
@Index(['organizationId', 'category'])
@Index(['organizationId', 'type'])
@Index(['key'], { unique: true })
export class ClmClauseTemplate {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organizationId: string;

  @ManyToOne(() => Organization, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ length: 100, unique: true })
  key: string;

  @Column({ length: 255 })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({
    type: 'simple-enum',
    enum: ClauseTemplateCategory,
    default: ClauseTemplateCategory.GENERAL,
  })
  category: ClauseTemplateCategory;

  @Column({ length: 100 })
  type: string;

  @Column({ type: 'text' })
  content: string;

  @Column({ type: 'simple-json', default: '[]' })
  variables: Array<{
    name: string;
    type: 'string' | 'number' | 'date' | 'boolean' | 'select' | 'currency' | 'percentage';
    label: string;
    required: boolean;
    defaultValue: unknown;
    options: Array<{ label: string; value: unknown }>;
    validation: Record<string, unknown>;
    description: string;
  }>;

  @Column({ type: 'simple-json', default: '{}' })
  metadata: {
    tags: string[];
    jurisdiction: string[];
    contractTypes: string[];
    riskLevel: 'low' | 'medium' | 'high' | 'critical';
    isStandard: boolean;
    isPreferred: boolean;
    deprecationNotice: string | null;
    replacementTemplateId: string | null;
    legalReviewDate: string | null;
    legalReviewedBy: string | null;
    approvalRequired: boolean;
    approvers: string[];
  };

  @Column({ type: 'simple-json', default: '{}' })
  usage: {
    timesUsed: number;
    lastUsedAt: string | null;
    contractsUsedIn: number;
    averageNegotiationRounds: number;
    acceptanceRate: number;
  };

  @Column({ type: 'simple-json', default: '{}' })
  versioning: {
    currentVersion: string;
    versions: Array<{
      version: string;
      content: string;
      variables: Array<unknown>;
      changelog: string;
      createdAt: string;
      createdBy: string;
      isActive: boolean;
    }>;
  };

  @Column({ type: 'uuid', nullable: true })
  createdById: string;

  @ManyToOne(() => User, { onDelete: 'SET NULL' })
  @JoinColumn({ name: 'created_by_id' })
  createdBy: User;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}