import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
  ManyToOne,
  JoinColumn,
} from 'typeorm';
import { ContractEntity } from './contract.entity';
import { ContractTemplateEntity } from './contract-template.entity';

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
  IP_RIGHTS = 'ip_rights',
  DATA_PROTECTION = 'data_protection',
  FORCE_MAJEURE = 'force_majeure',
  DISPUTE_RESOLUTION = 'dispute_resolution',
  GOVERNING_LAW = 'governing_law',
  ASSIGNMENT = 'assignment',
  SUBCONTRACTING = 'subcontracting',
  INSURANCE = 'insurance',
  COMPLIANCE = 'compliance',
  AUDIT = 'audit',
  RECORDS = 'records',
  NOTICES = 'notices',
  ENTIRE_AGREEMENT = 'entire_agreement',
  AMENDMENTS = 'amendments',
  SEVERABILITY = 'severability',
  WAIVER = 'waiver',
  COUNTERPARTS = 'counterparts',
  CUSTOM = 'custom',
}

export enum ClauseStatus {
  STANDARD = 'standard',
  NEGOTIATED = 'negotiated',
  PENDING_APPROVAL = 'pending_approval',
  APPROVED = 'approved',
  REJECTED = 'rejected',
  DEPRECATED = 'deprecated',
}

export interface ClauseContent {
  text: string;
  variables: Array<{
    name: string;
    value: any;
    type: 'text' | 'number' | 'date' | 'boolean' | 'select';
    options?: string[];
  }>;
  alternativeVersions: Array<{
    version: number;
    text: string;
    reason: string;
    author: string;
    date: string;
  }>;
  redlines: Array<{
    originalText: string;
    proposedText: string;
    author: string;
    date: string;
    status: 'pending' | 'accepted' | 'rejected';
  }>;
}

export interface ClauseMetadata {
  riskLevel: 'low' | 'medium' | 'high' | 'critical';
  negotiability: 'non_negotiable' | 'limited' | 'flexible';
  fallbackPositions: Array<{
    condition: string;
    alternativeText: string;
  }>;
  precedents: Array<{
    contractId: string;
    contractName: string;
    similarity: number;
  }>;
  regulatoryReferences: string[];
  approvedByLegal: boolean;
  legalReviewDate?: string;
  legalReviewer?: string;
}

@Entity('contract_clauses')
@Index(['contractId', 'clauseType'])
@Index(['templateId', 'clauseType'])
@Index(['clauseType', 'status'])
export class ContractClauseEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'contract_id', nullable: true })
  contractId: string;

  @Column({ name: 'template_id', nullable: true })
  templateId: string;

  @Column()
  title: string;

  @Column({ name: 'clause_type', type: 'enum', enum: ClauseType })
  clauseType: ClauseType;

  @Column({ name: 'section_number', nullable: true })
  sectionNumber: string;

  @Column({ name: 'display_order', default: 0 })
  displayOrder: number;

  @Column({ type: 'enum', enum: ClauseStatus, default: ClauseStatus.STANDARD })
  status: ClauseStatus;

  @Column({ type: 'jsonb' })
  content: ClauseContent;

  @Column({ type: 'jsonb', nullable: true })
  metadata: ClauseMetadata;

  @Column({ name: 'parent_clause_id', nullable: true })
  parentClauseId: string;

  @Column({ name: 'is_required', default: true })
  isRequired: boolean;

  @Column({ name: 'is_standard', default: true })
  isStandard: boolean;

  @Column({ name: 'version', default: 1 })
  version: number;

  @Column({ name: 'created_by' })
  createdBy: string;

  @Column({ name: 'updated_by', nullable: true })
  updatedBy: string;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;

  @ManyToOne(() => ContractEntity, (contract) => contract.clauses)
  @JoinColumn({ name: 'contract_id' })
  contract: ContractEntity;

  @ManyToOne(() => ContractTemplateEntity, (template) => template.clauses)
  @JoinColumn({ name: 'template_id' })
  template: ContractTemplateEntity;
}
