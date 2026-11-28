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
import { User } from '../../iam/entities/user.entity';
import { Organization } from '../../iam/entities/organization.entity';
import { Supplier } from '../../srm/entities/supplier.entity';

export enum PortalDocumentType {
  COMPANY_PROFILE = 'company_profile',
  CERTIFICATION = 'certification',
  INSURANCE = 'insurance',
  TAX_DOCUMENT = 'tax_document',
  BANK_DETAILS = 'bank_details',
  COMPLIANCE = 'compliance',
  FINANCIAL_STATEMENT = 'financial_statement',
  REFERENCE = 'reference',
  CAPABILITY_STATEMENT = 'capability_statement',
  PRODUCT_CATALOG = 'product_catalog',
  PRICE_LIST = 'price_list',
  SAMPLE = 'sample',
  CONTRACT = 'contract',
  NDA = 'nda',
  OTHER = 'other',
}

export enum PortalDocumentStatus {
  DRAFT = 'draft',
  SUBMITTED = 'submitted',
  UNDER_REVIEW = 'under_review',
  APPROVED = 'approved',
  REJECTED = 'rejected',
  EXPIRED = 'expired',
  ARCHIVED = 'archived',
}

@Entity('supplier_portal_documents')
@Index(['organizationId', 'status'])
@Index(['supplierId', 'status'])
@Index(['type', 'status'])
@Index(['uploadedById', 'status'])
export class SupplierPortalDocument {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'enum', enum: PortalDocumentType })
  type: PortalDocumentType;

  @Column({ type: 'varchar', length: 255 })
  title: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ type: 'enum', enum: PortalDocumentStatus, default: PortalDocumentStatus.DRAFT })
  status: PortalDocumentStatus;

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
  extractedData: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  validationResults: {
    valid: boolean;
    checks: Array<{
      name: string;
      passed: boolean;
      message?: string;
    }>;
    validatedAt: Date;
  };

  @Column({ type: 'jsonb', nullable: true })
  review: {
    reviewedById?: string;
    reviewedAt?: Date;
    comments?: string;
    approvalExpiryDate?: Date;
  };

  @Column({ type: 'jsonb', nullable: true })
  metadata: {
    tags?: string[];
    category?: string;
    confidentiality?: 'public' | 'internal' | 'confidential' | 'restricted';
    retentionPeriodYears?: number;
    expiryDate?: Date;
    renewalRequired?: boolean;
    customFields?: Record<string, any>;
  };

  @ManyToOne(() => User, { onDelete: 'SET NULL', nullable: true })
  @JoinColumn({ name: 'uploaded_by_id' })
  uploadedBy: User;

  @Column({ type: 'uuid', nullable: true })
  uploadedById: string;

  @ManyToOne(() => Organization, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ type: 'uuid' })
  organizationId: string;

  @ManyToOne(() => Supplier, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'supplier_id' })
  supplier: Supplier;

  @Column({ type: 'uuid' })
  supplierId: string;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}
