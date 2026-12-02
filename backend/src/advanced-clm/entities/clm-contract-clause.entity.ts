import {
  Entity,
  Column,
  PrimaryGeneratedColumn,
  CreateDateColumn,
  UpdateDateColumn,
  ManyToOne,
  JoinColumn,
  Index,
  OneToMany,
} from 'typeorm';
import { ClmContract } from './clm-contract.entity';
import { Organization } from '../../iam/entities/organization.entity';
import { User } from '../../iam/entities/user.entity';
import { ClmClauseTemplate } from './clm-clause-template.entity';

export enum ClauseType {
  DEFINITIONS = 'definitions',
  SCOPE = 'scope',
  TERM = 'term',
  TERMINATION = 'termination',
  PAYMENT = 'payment',
  PRICING = 'pricing',
  DELIVERY = 'delivery',
  PERFORMANCE = 'performance',
  WARRANTIES = 'warranties',
  INDEMNIFICATION = 'indemnification',
  LIMITATION_OF_LIABILITY = 'limitation_of_liability',
  CONFIDENTIALITY = 'confidentiality',
  INTELLECTUAL_PROPERTY = 'intellectual_property',
  DATA_PROTECTION = 'data_protection',
  FORCE_MAJEURE = 'force_majeure',
  DISPUTE_RESOLUTION = 'dispute_resolution',
  GOVERNING_LAW = 'governing_law',
  ASSIGNMENT = 'assignment',
  SUBCONTRACTING = 'subcontracting',
  INSURANCE = 'insurance',
  COMPLIANCE = 'compliance',
  AUDIT = 'audit',
  REPORTING = 'reporting',
  CHANGE_CONTROL = 'change_control',
  ESCALATION = 'escalation',
  NOTICES = 'notices',
  ENTIRE_AGREEMENT = 'entire_agreement',
  SEVERABILITY = 'severability',
  WAIVER = 'waiver',
  COUNTERPARTS = 'counterparts',
  CUSTOM = 'custom',
}

export enum ClauseStatus {
  DRAFT = 'draft',
  STANDARD = 'standard',
  NEGOTIATED = 'negotiated',
  APPROVED = 'approved',
  REJECTED = 'rejected',
  DEPRECATED = 'deprecated',
}

export enum ClauseRiskLevel {
  LOW = 'low',
  MEDIUM = 'medium',
  HIGH = 'high',
  CRITICAL = 'critical',
}

@Entity('clm_contract_clauses')
@Index(['contractId', 'type'])
@Index(['contractId', 'order'])
@Index(['templateId'])
export class ClmContractClause {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  contractId: string;

  @ManyToOne(() => ClmContract, (c) => c.clauses, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'contract_id' })
  contract: ClmContract;

  @Column({ type: 'uuid', nullable: true })
  templateId: string;

  @ManyToOne(() => ClmClauseTemplate, { onDelete: 'SET NULL' })
  @JoinColumn({ name: 'template_id' })
  template: ClmClauseTemplate;

  @Column({ type: 'uuid' })
  organizationId: string;

  @ManyToOne(() => Organization, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({
    type: 'simple-enum',
    enum: ClauseType,
    default: ClauseType.CUSTOM,
  })
  type: ClauseType;

  @Column({ length: 255 })
  title: string;

  @Column({ type: 'text' })
  content: string;

  @Column({ type: 'int', default: 0 })
  order: number;

  @Column({
    type: 'simple-enum',
    enum: ClauseStatus,
    default: ClauseStatus.DRAFT,
  })
  status: ClauseStatus;

  @Column({
    type: 'simple-enum',
    enum: ClauseRiskLevel,
    default: ClauseRiskLevel.MEDIUM,
  })
  riskLevel: ClauseRiskLevel;

  @Column({ type: 'simple-json', default: '{}' })
  metadata: {
    description: string;
    tags: string[];
    category: string;
    subcategory: string;
    isStandard: boolean;
    isNegotiable: boolean;
    isRequired: boolean;
    fallbackClauseId: string | null;
    relatedClauses: string[];
    regulatoryReferences: Array<{
      regulation: string;
      section: string;
      url: string | null;
    }>;
  };

  @Column({ type: 'simple-json', default: '{}' })
  negotiation: {
    position: 'our_standard' | 'counterparty_standard' | 'mutual' | 'compromise';
    redlineCount: number;
    lastNegotiatedAt: string | null;
    negotiatedBy: string | null;
    concessions: Array<{
      point: string;
      originalText: string;
      agreedText: string;
      rationale: string;
    }>;
    openIssues: Array<{
      point: string;
      ourPosition: string;
      theirPosition: string;
      priority: 'low' | 'medium' | 'high';
    }>;
  };

  @Column({ type: 'simple-json', default: '{}' })
  approval: {
    required: boolean;
    approvers: Array<{
      userId: string;
      role: string;
      status: 'pending' | 'approved' | 'rejected';
      comment: string | null;
      decidedAt: string | null;
    }>;
    status: 'not_required' | 'pending' | 'approved' | 'rejected';
  };

  @Column({ type: 'simple-json', default: '{}' })
  variables: Array<{
    name: string;
    type: 'string' | 'number' | 'date' | 'boolean' | 'select' | 'currency' | 'percentage';
    label: string;
    required: boolean;
    defaultValue: unknown;
    options: Array<{ label: string; value: unknown }>;
    validation: Record<string, unknown>;
    description: string;
    value: unknown;
  }>;

  @Column({ type: 'simple-json', default: '{}' })
  versioning: {
    currentVersion: number;
    versions: Array<{
      version: number;
      content: string;
      variables: Record<string, unknown>;
      changedAt: string;
      changedBy: string;
      changeReason: string;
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