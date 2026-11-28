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
  OneToOne,
} from 'typeorm';
import { Organization } from '../../iam/entities/organization.entity';
import { User } from '../../iam/entities/user.entity';
import { Supplier } from '../../srm/entities/supplier.entity';
import { ContractVersion } from './contract-version.entity';
import { ContractApproval } from './contract-approval.entity';
import { ContractObligation } from './contract-obligation.entity';
import { ContractDocument } from './contract-document.entity';
import { ContractSignature } from './contract-signature.entity';
import { ContractLine } from './contract-line.entity';
import { ContractAmendment } from './contract-amendment.entity';

export enum ContractType {
  PURCHASE_AGREEMENT = 'purchase_agreement',
  SUPPLY_AGREEMENT = 'supply_agreement',
  SERVICE_AGREEMENT = 'service_agreement',
  MASTER_SERVICES_AGREEMENT = 'master_services_agreement',
  STATEMENT_OF_WORK = 'statement_of_work',
  NON_DISCLOSURE_AGREEMENT = 'non_disclosure_agreement',
  PARTNERSHIP_AGREEMENT = 'partnership_agreement',
  LICENSING_AGREEMENT = 'licensing_agreement',
  MAINTENANCE_AGREEMENT = 'maintenance_agreement',
  CONSULTING_AGREEMENT = 'consulting_agreement',
  DISTRIBUTION_AGREEMENT = 'distribution_agreement',
  FRANCHISE_AGREEMENT = 'franchise_agreement',
  JOINT_VENTURE_AGREEMENT = 'joint_venture_agreement',
  CUSTOM = 'custom',
}

export enum ContractStatus {
  DRAFT = 'draft',
  UNDER_REVIEW = 'under_review',
  PENDING_APPROVAL = 'pending_approval',
  APPROVED = 'approved',
  PENDING_SIGNATURE = 'pending_signature',
  PARTIALLY_SIGNED = 'partially_signed',
  EXECUTED = 'executed',
  ACTIVE = 'active',
  EXPIRED = 'expired',
  TERMINATED = 'terminated',
  RENEWED = 'renewed',
  ARCHIVED = 'archived',
  CANCELLED = 'cancelled',
}

export enum ContractRiskLevel {
  LOW = 'low',
  MEDIUM = 'medium',
  HIGH = 'high',
  CRITICAL = 'critical',
}

export enum RenewalType {
  AUTO_RENEW = 'auto_renew',
  MANUAL_RENEW = 'manual_renew',
  NO_RENEWAL = 'no_renewal',
  EVERGREEN = 'evergreen',
}

@Entity('contracts')
@Index(['organizationId', 'status'])
@Index(['organizationId', 'type'])
@Index(['organizationId', 'supplierId'])
@Index(['organizationId', 'effectiveDate', 'expirationDate'])
@Index(['contractNumber'], { unique: true })
@Index(['organizationId', 'riskLevel'])
@Index(['expirationDate'], { where: 'status IN (\'active\', \'executed\')' })
export class Contract {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', length: 100, unique: true })
  contractNumber: string;

  @Column({ type: 'varchar', length: 255 })
  title: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ type: 'enum', enum: ContractType })
  type: ContractType;

  @Column({ type: 'enum', enum: ContractStatus, default: ContractStatus.DRAFT })
  status: ContractStatus;

  @Column({ type: 'enum', enum: ContractRiskLevel, default: ContractRiskLevel.MEDIUM })
  riskLevel: ContractRiskLevel;

  @Column({ type: 'decimal', precision: 15, scale: 2, nullable: true })
  value: number;

  @Column({ type: 'varchar', length: 3, default: 'USD' })
  currency: string;

  @Column({ type: 'date', nullable: true })
  effectiveDate: Date;

  @Column({ type: 'date', nullable: true })
  expirationDate: Date;

  @Column({ type: 'enum', enum: RenewalType, default: RenewalType.NO_RENEWAL })
  renewalType: RenewalType;

  @Column({ type: 'int', nullable: true })
  renewalNoticeDays: number;

  @Column({ type: 'int', nullable: true })
  autoRenewalPeriodMonths: number;

  @Column({ type: 'jsonb', nullable: true })
  renewalTerms: {
    maxRenewals?: number;
    renewalCount?: number;
    priceAdjustment?: {
      type: 'fixed' | 'percentage' | 'cpi' | 'negotiated';
      value?: number;
      cap?: number;
    };
    termsChanges?: string;
  };

  @Column({ type: 'jsonb', nullable: true })
  paymentTerms: {
    schedule?: 'monthly' | 'quarterly' | 'semi_annual' | 'annual' | 'milestone' | 'custom';
    netDays?: number;
    depositPercentage?: number;
    retentionPercentage?: number;
    lateFeePercentage?: number;
    currency?: string;
    invoiceRequirements?: string[];
  };

  @Column({ type: 'jsonb', nullable: true })
  deliverables: Array<{
    id: string;
    name: string;
    description: string;
    dueDate: Date;
    acceptanceCriteria: string;
    status: 'pending' | 'in_progress' | 'delivered' | 'accepted' | 'rejected';
    milestoneValue?: number;
  }>;

  @Column({ type: 'jsonb', nullable: true })
  milestones: Array<{
    id: string;
    name: string;
    description: string;
    dueDate: Date;
    value?: number;
    status: 'pending' | 'completed' | 'delayed' | 'cancelled';
    dependencies?: string[];
  }>;

  @Column({ type: 'jsonb', nullable: true })
  sla: {
    metrics: Array<{
      name: string;
      target: number;
      unit: string;
      measurementFrequency: 'daily' | 'weekly' | 'monthly' | 'quarterly';
      penalty?: number;
      reward?: number;
    }>;
    reportingFrequency: 'weekly' | 'monthly' | 'quarterly';
    escalationContacts: Array<{
      level: number;
      name: string;
      email: string;
      phone?: string;
      responseTimeHours: number;
    }>;
  };

  @Column({ type: 'jsonb', nullable: true })
  terms: {
    governingLaw?: string;
    jurisdiction?: string;
    disputeResolution?: 'negotiation' | 'mediation' | 'arbitration' | 'litigation';
    arbitrationRules?: string;
    forceMajeure?: boolean;
    forceMajeureClause?: string;
    limitationOfLiability?: {
      type: 'cap' | 'multiple' | 'uncapped';
      value?: number;
      description?: string;
    };
    indemnification?: string;
    confidentiality?: string;
    ipOwnership?: string;
    termination?: {
      noticePeriodDays: number;
      terminationForCause?: boolean;
      terminationForConvenience?: boolean;
      curePeriodDays?: number;
    };
    insuranceRequirements?: string[];
    complianceRequirements?: string[];
    dataProtection?: string;
    exportControl?: boolean;
    antiCorruption?: boolean;
  };

  @Column({ type: 'jsonb', nullable: true })
  parties: Array<{
    role: 'buyer' | 'seller' | 'partner' | 'counterparty';
    organizationId?: string;
    organizationName: string;
    legalEntityName: string;
    address: {
      line1: string;
      line2?: string;
      city: string;
      state: string;
      postalCode: string;
      country: string;
    };
    contactPerson: {
      name: string;
      title: string;
      email: string;
      phone?: string;
    };
    signatory?: {
      name: string;
      title: string;
      email: string;
    };
    taxId?: string;
    registrationNumber?: string;
  }>;

  @Column({ type: 'jsonb', nullable: true })
  metadata: {
    tags?: string[];
    category?: string;
    department?: string;
    costCenter?: string;
    projectId?: string;
    parentContractId?: string;
    relatedContracts?: string[];
    externalReference?: string;
    sourceSystem?: string;
    customFields?: Record<string, any>;
  };

  @Column({ type: 'jsonb', nullable: true })
  aiAnalysis: {
    riskScore?: number;
    keyRisks?: Array<{
      category: string;
      description: string;
      severity: 'low' | 'medium' | 'high' | 'critical';
      clause?: string;
    }>;
    missingClauses?: string[];
    complianceGaps?: string[];
    summary?: string;
    analyzedAt?: Date;
    modelVersion?: string;
  };

  @Column({ type: 'int', default: 1 })
  currentVersion: number;

  @Column({ type: 'timestamp', nullable: true })
  lastReviewedAt: Date;

  @Column({ type: 'uuid', nullable: true })
  reviewedById: string;

  @Column({ type: 'timestamp', nullable: true })
  executedAt: Date;

  @Column({ type: 'timestamp', nullable: true })
  terminatedAt: Date;

  @Column({ type: 'text', nullable: true })
  terminationReason: string;

  @ManyToOne(() => Organization, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ type: 'uuid' })
  organizationId: string;

  @ManyToOne(() => Supplier, { onDelete: 'SET NULL' })
  @JoinColumn({ name: 'supplier_id' })
  supplier: Supplier;

  @Column({ type: 'uuid', nullable: true })
  supplierId: string;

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

  @OneToMany(() => ContractVersion, (version) => version.contract)
  versions: ContractVersion[];

  @OneToMany(() => ContractApproval, (approval) => approval.contract)
  approvals: ContractApproval[];

  @OneToMany(() => ContractObligation, (obligation) => obligation.contract)
  obligations: ContractObligation[];

  @OneToMany(() => ContractDocument, (document) => document.contract)
  documents: ContractDocument[];

  @OneToMany(() => ContractSignature, (signature) => signature.contract)
  signatures: ContractSignature[];

  @OneToMany(() => ContractLine, (line) => line.contract)
  lines: ContractLine[];

  @OneToMany(() => ContractAmendment, (amendment) => amendment.contract)
  amendments: ContractAmendment[];

  @OneToOne(() => ContractVersion, (version) => version.currentContract)
  @JoinColumn({ name: 'current_version_id' })
  currentVersionEntity: ContractVersion;
}
