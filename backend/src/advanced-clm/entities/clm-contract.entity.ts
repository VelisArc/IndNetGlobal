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
  OneToOne,
} from 'typeorm';
import { Organization } from '../../iam/entities/organization.entity';
import { User } from '../../iam/entities/user.entity';
import { ClmContractVersion } from './clm-contract-version.entity';
import { ClmContractParty } from './clm-contract-party.entity';
import { ClmContractClause } from './clm-contract-clause.entity';
import { ClmContractObligation } from './clm-contract-obligation.entity';
import { ClmContractMilestone } from './clm-contract-milestone.entity';
import { ClmContractApproval } from './clm-contract-approval.entity';
import { ClmContractAmendment } from './clm-contract-amendment.entity';
import { ClmContractRenewal } from './clm-contract-renewal.entity';
import { ClmContractEvent } from './clm-contract-event.entity';

export enum ContractType {
  MSA = 'msa',
  SOW = 'sow',
  NDA = 'nda',
  PURCHASE_AGREEMENT = 'purchase_agreement',
  SERVICE_AGREEMENT = 'service_agreement',
  LICENSE_AGREEMENT = 'license_agreement',
  DISTRIBUTION_AGREEMENT = 'distribution_agreement',
  PARTNERSHIP_AGREEMENT = 'partnership_agreement',
  EMPLOYMENT_AGREEMENT = 'employment_agreement',
  CONSULTING_AGREEMENT = 'consulting_agreement',
  LEASE_AGREEMENT = 'lease_agreement',
  LOAN_AGREEMENT = 'loan_agreement',
  INSURANCE_POLICY = 'insurance_policy',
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
  AMENDED = 'amended',
  ARCHIVED = 'archived',
  CANCELLED = 'cancelled',
}

export enum ContractRiskLevel {
  LOW = 'low',
  MEDIUM = 'medium',
  HIGH = 'high',
  CRITICAL = 'critical',
}

@Entity('clm_contracts')
@Index(['organizationId', 'status'])
@Index(['organizationId', 'type'])
@Index(['contractNumber'], { unique: true })
@Index(['effectiveDate', 'expirationDate'])
export class ClmContract {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organizationId: string;

  @ManyToOne(() => Organization, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ type: 'uuid', nullable: true })
  createdById: string;

  @ManyToOne(() => User, { onDelete: 'SET NULL' })
  @JoinColumn({ name: 'created_by_id' })
  createdBy: User;

  @Column({ type: 'uuid', nullable: true })
  ownerId: string;

  @ManyToOne(() => User, { onDelete: 'SET NULL' })
  @JoinColumn({ name: 'owner_id' })
  owner: User;

  @Column({ length: 100, unique: true })
  contractNumber: string;

  @Column({ length: 255 })
  title: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({
    type: 'simple-enum',
    enum: ContractType,
    default: ContractType.CUSTOM,
  })
  type: ContractType;

  @Column({
    type: 'simple-enum',
    enum: ContractStatus,
    default: ContractStatus.DRAFT,
  })
  status: ContractStatus;

  @Column({
    type: 'simple-enum',
    enum: ContractRiskLevel,
    default: ContractRiskLevel.MEDIUM,
  })
  riskLevel: ContractRiskLevel;

  @Column({ type: 'simple-json', default: '{}' })
  classification: {
    category: string;
    subcategory: string;
    tags: string[];
    department: string;
    costCenter: string;
    businessUnit: string;
  };

  @Column({ type: 'simple-json', default: '{}' })
  dates: {
    effectiveDate: string | null;
    expirationDate: string | null;
    signatureDate: string | null;
    terminationDate: string | null;
    autoRenewal: boolean;
    renewalNoticeDays: number;
    termMonths: number | null;
  };

  @Column({ type: 'simple-json', default: '{}' })
  financial: {
    currency: string;
    totalValue: number | null;
    annualValue: number | null;
    paymentTerms: string | null;
    billingFrequency: 'monthly' | 'quarterly' | 'annually' | 'milestone' | 'custom';
    invoiceSchedule: Array<{
      dueDate: string;
      amount: number;
      description: string;
      status: 'pending' | 'paid' | 'overdue';
    }>;
    budgetCode: string | null;
    poRequired: boolean;
    taxTreatment: string | null;
  };

  @Column({ type: 'simple-json', default: '{}' })
  governance: {
    approvers: Array<{
      userId: string;
      role: string;
      order: number;
      status: 'pending' | 'approved' | 'rejected';
      comment: string | null;
      decidedAt: string | null;
    }>;
    requiredApprovals: number;
    approvalWorkflow: string | null;
    complianceRequirements: string[];
    regulatoryJurisdictions: string[];
    dataProcessingAgreement: boolean;
    exportControl: boolean;
  };

  @Column({ type: 'simple-json', default: '{}' })
  performance: {
    kpis: Array<{
      name: string;
      target: number;
      unit: string;
      frequency: string;
      currentValue: number | null;
      lastMeasuredAt: string | null;
    }>;
    slas: Array<{
      name: string;
      metric: string;
      target: number;
      penalty: string | null;
      measurementWindow: string;
    }>;
    scorecards: Array<{
      period: string;
      score: number;
      details: Record<string, unknown>;
    }>;
  };

  @Column({ type: 'simple-json', default: '{}' })
  risk: {
    assessmentDate: string | null;
    assessedBy: string | null;
    factors: Array<{
      category: string;
      factor: string;
      likelihood: 'low' | 'medium' | 'high';
      impact: 'low' | 'medium' | 'high';
      mitigation: string;
      status: 'open' | 'mitigated' | 'accepted';
    }>;
    overallScore: number;
    insuranceRequirements: Array<{
      type: string;
      coverage: number;
      provider: string | null;
      expiryDate: string | null;
    }>;
  };

  @Column({ type: 'simple-json', default: '{}' })
  metadata: {
    source: 'created' | 'imported' | 'migrated' | 'template';
    templateId: string | null;
    parentContractId: string | null;
    relatedContracts: string[];
    externalReferences: Array<{ system: string; reference: string; url: string }>;
    customFields: Record<string, unknown>;
  };

  @Column({ type: 'simple-json', default: '{}' })
  settings: {
    allowAmendments: boolean;
    allowAutoRenewal: boolean;
    requireCounterSignature: boolean;
    signatureOrder: 'sequential' | 'parallel';
    notificationPreferences: {
      expiryWarning: boolean;
      renewalReminder: boolean;
      milestoneAlerts: boolean;
      obligationAlerts: boolean;
      amendmentAlerts: boolean;
    };
  };

  @OneToMany(() => ClmContractVersion, (v) => v.contract)
  versions: ClmContractVersion[];

  @OneToMany(() => ClmContractParty, (p) => p.contract)
  parties: ClmContractParty[];

  @OneToMany(() => ClmContractClause, (c) => c.contract)
  clauses: ClmContractClause[];

  @OneToMany(() => ClmContractObligation, (o) => o.contract)
  obligations: ClmContractObligation[];

  @OneToMany(() => ClmContractMilestone, (m) => m.contract)
  milestones: ClmContractMilestone[];

  @OneToMany(() => ClmContractApproval, (a) => a.contract)
  approvals: ClmContractApproval[];

  @OneToMany(() => ClmContractAmendment, (a) => a.contract)
  amendments: ClmContractAmendment[];

  @OneToMany(() => ClmContractRenewal, (r) => r.contract)
  renewals: ClmContractRenewal[];

  @OneToMany(() => ClmContractEvent, (e) => e.contract)
  events: ClmContractEvent[];

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}