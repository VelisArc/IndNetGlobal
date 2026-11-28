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
import { Contract } from './contract.entity';
import { Organization } from '../../iam/entities/organization.entity';
import { User } from '../../iam/entities/user.entity';

export enum DocumentType {
  CONTRACT = 'contract',
  AMENDMENT = 'amendment',
  ANNEX = 'annex',
  EXHIBIT = 'exhibit',
  SCHEDULE = 'schedule',
  APPENDIX = 'appendix',
  RIDER = 'rider',
  ADDENDUM = 'addendum',
  SIDE_LETTER = 'side_letter',
  MEMORANDUM = 'memorandum',
  CERTIFICATE = 'certificate',
  INSURANCE = 'insurance',
  COMPLIANCE = 'compliance',
  CORRESPONDENCE = 'correspondence',
  OTHER = 'other',
}

export enum DocumentStatus {
  DRAFT = 'draft',
  FINAL = 'final',
  SUPERSEDED = 'superseded',
  ARCHIVED = 'archived',
}

@Entity('contract_documents')
@Index(['contractId', 'type'])
@Index(['contractId', 'status'])
@Index(['organizationId', 'type'])
export class ContractDocument {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'enum', enum: DocumentType })
  type: DocumentType;

  @Column({ type: 'varchar', length: 255 })
  title: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ type: 'enum', enum: DocumentStatus, default: DocumentStatus.DRAFT })
  status: DocumentStatus;

  @Column({ type: 'varchar', length: 500 })
  filePath: string;

  @Column({ type: 'varchar', length: 255 })
  fileName: string;

  @Column({ type: 'varchar', length: 100 })
  mimeType: string;

  @Column({ type: 'bigint' })
  fileSize: number;

  @Column({ type: 'varchar', length: 64 })
  checksum: string;

  @Column({ type: 'int', default: 1 })
  version: number;

  @Column({ type: 'jsonb', nullable: true })
  extractedData: {
    clauses?: Array<{
      id: string;
      title: string;
      content: string;
      pageNumber: number;
      coordinates?: { x: number; y: number; width: number; height: number };
    }>;
    parties?: Array<{
      name: string;
      role: string;
      signatory?: string;
    }>;
    dates?: Array<{
      label: string;
      value: Date;
      context: string;
    }>;
    values?: Array<{
      label: string;
      value: string;
      currency?: string;
    }>;
    obligations?: Array<{
      description: string;
      dueDate?: Date;
      party: string;
    }>;
    keyTerms?: Record<string, any>;
  };

  @Column({ type: 'jsonb', nullable: true })
  ocrResult: {
    text: string;
    confidence: number;
    language: string;
    pages: number;
    processedAt: Date;
  };

  @Column({ type: 'jsonb', nullable: true })
  aiAnalysis: {
    summary?: string;
    riskScore?: number;
    keyRisks?: Array<{
      category: string;
      description: string;
      severity: 'low' | 'medium' | 'high' | 'critical';
    }>;
    missingClauses?: string[];
    complianceFlags?: string[];
    comparedToTemplate?: {
      templateId: string;
      similarityScore: number;
      differences: Array<{
        section: string;
        templateContent: string;
        documentContent: string;
        significance: 'minor' | 'moderate' | 'major';
      }>;
    };
    analyzedAt?: Date;
    modelVersion?: string;
  };

  @Column({ type: 'jsonb', nullable: true })
  metadata: {
    tags?: string[];
    category?: string;
    confidentiality?: 'public' | 'internal' | 'confidential' | 'restricted';
    retentionPeriodYears?: number;
    sourceSystem?: string;
    externalReference?: string;
    customFields?: Record<string, any>;
  };

  @ManyToOne(() => Contract, (contract) => contract.documents, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'contract_id' })
  contract: Contract;

  @Column({ type: 'uuid' })
  contractId: string;

  @ManyToOne(() => Organization, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ type: 'uuid' })
  organizationId: string;

  @ManyToOne(() => User, { onDelete: 'SET NULL' })
  @JoinColumn({ name: 'uploaded_by_id' })
  uploadedBy: User;

  @Column({ type: 'uuid' })
  uploadedById: string;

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