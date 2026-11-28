import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
  ManyToOne,
  JoinColumn,
  OneToMany,
} from 'typeorm';
import { ContractTemplateEntity } from './contract-template.entity';
import { ContractClauseEntity } from './contract-clause.entity';
import { ContractWorkflowEntity } from './contract-workflow.entity';
import { ContractObligationEntity } from './contract-obligation.entity';

export enum ContractType {
  PURCHASE_AGREEMENT = 'purchase_agreement',
  SUPPLY_AGREEMENT = 'supply_agreement',
  SERVICE_AGREEMENT = 'service_agreement',
  NDA = 'nda',
  MSA = 'msa',
  SOW = 'sow',
  LICENSE_AGREEMENT = 'license_agreement',
  DISTRIBUTION_AGREEMENT = 'distribution_agreement',
  JOINT_VENTURE = 'joint_venture',
  PARTNERSHIP = 'partnership',
  LEASE = 'lease',
  LOAN = 'loan',
  INSURANCE = 'insurance',
  EMPLOYMENT = 'employment',
  CONSULTING = 'consulting',
  MAINTENANCE = 'maintenance',
  SUBSCRIPTION = 'subscription',
  CUSTOM = 'custom',
}

export enum ContractStatus {
  DRAFT = 'draft',
  IN_NEGOTIATION = 'in_negotiation',
  PENDING_APPROVAL = 'pending_approval',
  APPROVED = 'approved',
  ACTIVE = 'active',
  EXPIRED = 'expired',
  TERMINATED = 'terminated',
  RENEWED = 'renewed',
  ARCHIVED = 'archived',
  DISPUTED = 'disputed',
}

export enum ContractCategory {
  BUY_SIDE = 'buy_side',
  SELL_SIDE = 'sell_side',
  INTERNAL = 'internal',
  REGULATORY = 'regulatory',
}

export interface ContractParties {
  counterparty: {
    id: string;
    name: string;
    legalName: string;
    registrationNumber: string;
    address: string;
    contactPerson: string;
    contactEmail: string;
    contactPhone: string;
    signatory?: string;
    signatoryTitle?: string;
  };
  ourEntity: {
    id: string;
    name: string;
    legalName: string;
    registrationNumber: string;
    address: string;
    signatory: string;
    signatoryTitle: string;
  };
  witnesses?: Array<{
    name: string;
    title: string;
    organization: string;
  }>;
}

export interface ContractTerms {
  effectiveDate: string;
  expirationDate?: string;
  autoRenewal: boolean;
  renewalNoticeDays: number;
  terminationNoticeDays: number;
  governingLaw: string;
  jurisdiction: string;
  disputeResolution: 'arbitration' | 'mediation' | 'litigation' | 'negotiation';
  currency: string;
  paymentTerms: string;
  invoicingFrequency: 'monthly' | 'quarterly' | 'annually' | 'milestone';
  priceAdjustmentClause?: {
    type: 'fixed' | 'cpi' | 'market_index' | 'negotiated';
    frequency: 'annual' | 'biannual' | 'quarterly';
    cap?: number;
    floor?: number;
  };
  volumeDiscounts?: Array<{
    threshold: number;
    discountPct: number;
  }>;
}

export interface ContractFinancials {
  totalValue: number;
  annualValue: number;
  currency: string;
  billingSchedule: Array<{
    milestone: string;
    amount: number;
    dueDate: string;
    status: 'pending' | 'invoiced' | 'paid' | 'overdue';
  }>;
  actualSpend: number;
  committedSpend: number;
  savingsAchieved: number;
  budgetCode?: string;
  costCenter?: string;
}

export interface ContractPerformance {
  kpis: Array<{
    id: string;
    name: string;
    target: number;
    actual: number;
    unit: string;
    frequency: 'daily' | 'weekly' | 'monthly' | 'quarterly';
    status: 'on_track' | 'at_risk' | 'off_track';
    trend?: 'improving' | 'stable' | 'declining';
  }>;
  slas: Array<{
    id: string;
    metric: string;
    target: number;
    penalty: number;
    measurementFrequency: string;
    status?: 'on_track' | 'at_risk' | 'breached' | 'resolved' | 'met';
  }>;
  milestones: Array<{
    id: string;
    name: string;
    dueDate: string;
    status: 'pending' | 'completed' | 'delayed' | 'cancelled';
    dependencies: string[];
    completionDate?: string;
  }>;
  deliverables: Array<{
    id: string;
    name: string;
    description: string;
    dueDate: string;
    status: 'pending' | 'in_progress' | 'delivered' | 'accepted' | 'rejected';
    qualityScore?: number;
  }>;
}

export interface ContractRisk {
  riskScore: number;
  riskLevel: 'low' | 'medium' | 'high' | 'critical';
  riskFactors: Array<{
    factor: string;
    category: 'financial' | 'legal' | 'operational' | 'reputational' | 'compliance' | 'strategic';
    likelihood: number;
    impact: number;
    mitigation: string;
    owner: string;
  }>;
  insuranceRequirements: Array<{
    type: string;
    coverage: number;
    provider?: string;
    expiryDate?: string;
  }>;
  businessContinuityPlan: boolean;
  forceMajeureClause: boolean;
}

export interface ContractCompliance {
  regulatoryRequirements: string[];
  certificationsRequired: string[];
  auditRights: boolean;
  auditFrequency: 'none' | 'annual' | 'biannual' | 'quarterly';
  lastAuditDate?: string;
  auditScore?: number;
  complianceStatus: 'compliant' | 'non_compliant' | 'partial' | 'under_review';
  violations: Array<{
    date: string;
    description: string;
    severity: 'minor' | 'major' | 'critical';
    status: 'open' | 'resolved' | 'waived';
    remediation: string;
  }>;
}

@Entity('contract_lifecycle_contracts')
@Index(['organizationId', 'status'])
@Index(['organizationId', 'type'])
@Index(['organizationId', 'counterpartyId'])
@Index(['contractNumber'], { unique: true })
export class ContractEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'organization_id' })
  organizationId: string;

  @Column({ name: 'contract_number', unique: true })
  contractNumber: string;

  @Column({ name: 'template_id', nullable: true })
  templateId: string;

  @Column()
  title: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ type: 'enum', enum: ContractType })
  type: ContractType;

  @Column({ type: 'enum', enum: ContractCategory, default: ContractCategory.BUY_SIDE })
  category: ContractCategory;

  @Column({ type: 'enum', enum: ContractStatus, default: ContractStatus.DRAFT })
  status: ContractStatus;

  @Column({ name: 'counterparty_id' })
  counterpartyId: string;

  @Column({ type: 'jsonb' })
  parties: ContractParties;

  @Column({ type: 'jsonb' })
  terms: ContractTerms;

  @Column({ type: 'jsonb' })
  financials: ContractFinancials;

  @Column({ type: 'jsonb', nullable: true })
  performance: ContractPerformance;

  @Column({ type: 'jsonb', nullable: true })
  risk: ContractRisk;

  @Column({ type: 'jsonb', nullable: true })
  compliance: ContractCompliance;

  @Column({ name: 'current_version', default: 1 })
  currentVersion: number;

  @Column({ name: 'parent_contract_id', nullable: true })
  parentContractId: string;

  @Column({ name: 'amendment_number', default: 0 })
  amendmentNumber: number;

  @Column({ name: 'tags', type: 'jsonb', default: [] })
  tags: string[];

  @Column({ name: 'metadata', type: 'jsonb', nullable: true })
  metadata: Record<string, any>;

  @Column({ name: 'created_by' })
  createdBy: string;

  @Column({ name: 'updated_by', nullable: true })
  updatedBy: string;

  @Column({ name: 'approved_by', nullable: true })
  approvedBy: string;

  @Column({ name: 'approved_at', type: 'timestamptz', nullable: true })
  approvedAt: Date;

  @Column({ name: 'activated_at', type: 'timestamptz', nullable: true })
  activatedAt: Date;

  @Column({ name: 'terminated_at', type: 'timestamptz', nullable: true })
  terminatedAt: Date;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;

  @ManyToOne(() => ContractTemplateEntity, (template) => template.contracts)
  @JoinColumn({ name: 'template_id' })
  template: ContractTemplateEntity;

  @OneToMany(() => ContractClauseEntity, (clause) => clause.contract)
  clauses: ContractClauseEntity[];

  @OneToMany(() => ContractWorkflowEntity, (workflow) => workflow.contract)
  workflows: ContractWorkflowEntity[];

  @OneToMany(() => ContractObligationEntity, (obligation) => obligation.contract)
  obligations: ContractObligationEntity[];
}
