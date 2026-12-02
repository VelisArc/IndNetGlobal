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
import { SupplierLifecycle } from './supplier-lifecycle.entity';
import { Organization } from '../../iam/entities/organization.entity';
import { User } from '../../iam/entities/user.entity';

export enum ContractStatus {
  DRAFT = 'draft',
  NEGOTIATING = 'negotiating',
  PENDING_APPROVAL = 'pending_approval',
  APPROVED = 'approved',
  ACTIVE = 'active',
  EXPIRING = 'expiring',
  RENEWAL_NEGOTIATION = 'renewal_negotiation',
  EXPIRED = 'expired',
  TERMINATED = 'terminated',
  ARCHIVED = 'archived',
}

export enum ContractType {
  MASTER_AGREEMENT = 'master_agreement',
  FRAMEWORK_AGREEMENT = 'framework_agreement',
  PURCHASE_ORDER = 'purchase_order',
  SERVICE_AGREEMENT = 'service_agreement',
  LICENSING = 'licensing',
  NDA = 'nda',
  SLA = 'sla',
  VMI = 'vmi',
  CONSIGNMENT = 'consignment',
  JOINT_DEVELOPMENT = 'joint_development',
  STRATEGIC_PARTNERSHIP = 'strategic_partnership',
  OUTSOURCING = 'outsourcing',
}

@Entity('supplier_contracts')
@Index(['lifecycleId', 'status'])
@Index(['organizationId', 'status'])
@Index(['organizationId', 'type'])
@Index(['endDate'])
export class SupplierContract {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organizationId: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organizationId' })
  organization: Organization;

  @Column({ type: 'uuid' })
  lifecycleId: string;

  @ManyToOne(() => SupplierLifecycle, (lifecycle) => lifecycle.contracts)
  @JoinColumn({ name: 'lifecycleId' })
  lifecycle: SupplierLifecycle;

  @Column({ length: 200 })
  name: string;

  @Column({ type: 'varchar', length: 100, unique: true })
  contractNumber: string;

  @Column({ type: 'varchar', length: 50 })
  type: ContractType;

  @Column({ type: 'varchar', length: 50, default: ContractStatus.DRAFT })
  status: ContractStatus;

  @Column({ type: Date, nullable: true })
  startDate: Date;

  @Column({ type: Date, nullable: true })
  endDate: Date;

  @Column({ type: Date, nullable: true })
  renewalDate: Date;

  @Column({ type: 'simple-json', nullable: true })
  autoRenewal: {
    enabled: boolean;
    noticePeriodDays: number;
    maxRenewals?: number;
    renewalCount: number;
  };

  @Column({ type: 'decimal', precision: 18, scale: 2, default: 0 })
  totalValue: number;

  @Column({ type: 'decimal', precision: 18, scale: 2, default: 0 })
  annualValue: number;

  @Column({ type: 'decimal', precision: 18, scale: 2, default: 0 })
  spentToDate: number;

  @Column({ type: 'decimal', precision: 18, scale: 2, default: 0 })
  committedAmount: number;

  @Column({ length: 10, default: 'INR' })
  currency: string;

  @Column({ type: 'simple-json', nullable: true })
  paymentTerms: {
    terms: string;
    currency: string;
    invoicingFrequency: string;
    paymentMethod: string;
    earlyPaymentDiscount?: any;
    latePaymentPenalty?: any;
    retentionPercentage?: number;
  };

  @Column({ type: 'simple-json', nullable: true })
  scope: {
    categories?: string[];
    products?: string[];
    services?: string[];
    regions?: string[];
    sites?: string[];
    volumes?: Record<string, number>;
    exclusions?: string[];
  };

  @Column({ type: 'simple-json', nullable: true })
  keyTerms: {
    pricingModel?: string;
    priceAdjustmentMechanism?: any;
    volumeDiscounts?: any;
    minimumOrderQuantities?: any;
    leadTimes?: Record<string, number>;
    qualityRequirements?: any;
    deliveryTerms?: any;
    warrantyTerms?: any;
    liabilityCaps?: any;
    intellectualProperty?: any;
    confidentiality?: any;
    dataProtection?: any;
    forceMajeure?: any;
    terminationClauses?: any;
    disputeResolution?: any;
    governingLaw?: string;
  };

  @Column({ type: 'simple-json', nullable: true })
  slas: Array<{
    id: string;
    metric: string;
    target: number;
    measurement: string;
    frequency: string;
    penalty: any;
    reward: any;
  }>;

  @Column({ type: 'simple-json', nullable: true })
  kpis: Array<{
    id: string;
    name: string;
    target: number;
    current: number;
    unit: string;
    frequency: string;
    weight: number;
  }>;

  @Column({ type: 'simple-json', nullable: true })
  amendments: Array<{
    id: string;
    number: string;
    description: string;
    effectiveDate: string;
    valueChange: number;
    status: string;
    approvedBy: string;
    approvedAt: string;
  }>;

  @Column({ type: 'simple-json', nullable: true })
  renewals: Array<{
    renewalNumber: number;
    startDate: string;
    endDate: string;
    valueChange: number;
    termsChanges: any;
    status: string;
    negotiatedBy: string;
    completedAt: string;
  }>;

  @Column({ type: 'simple-json', nullable: true })
  approvalWorkflow: {
    workflowId?: string;
    currentStep: number;
    status: string;
    approvers: any[];
    history: any[];
  };

  @Column({ type: 'simple-json', nullable: true })
  documents: Array<{
    id: string;
    name: string;
    type: string;
    version: string;
    documentId: string;
    signedAt?: string;
    signedBy?: string;
  }>;

  @Column({ type: 'simple-json', nullable: true })
  compliance: {
    regulatoryRequirements?: string[];
    certificationsRequired?: string[];
    auditRights?: any;
    reportingRequirements?: any[];
    lastComplianceCheck?: string;
    complianceStatus?: string;
  };

  @Column({ type: 'simple-json', nullable: true })
  risk: {
    concentrationRisk?: number;
    financialRisk?: number;
    operationalRisk?: number;
    legalRisk?: number;
    mitigationMeasures?: any[];
  };

  @Column({ type: 'uuid', nullable: true })
  ownerId: string;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'ownerId' })
  owner: User;

  @Column({ type: 'uuid', nullable: true })
  legalReviewerId: string;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'legalReviewerId' })
  legalReviewer: User;

  @Column({ type: 'simple-json', nullable: true })
  metadata: Record<string, any>;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;

  @Column({ type: 'uuid', nullable: true })
  createdById: string;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'createdById' })
  createdBy: User;
}
