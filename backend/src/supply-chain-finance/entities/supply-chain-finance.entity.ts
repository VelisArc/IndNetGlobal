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
import { Organization } from '../../iam/entities/organization.entity';
import { User } from '../../iam/entities/user.entity';
import { DiscountOffer } from './discount-offer.entity';
import { EarlyPayment } from './early-payment.entity';
import { FactoringArrangement } from './factoring-arrangement.entity';
import { WorkingCapitalInsight } from './working-capital-insight.entity';

export enum ProgramStatus {
  DRAFT = 'draft',
  PENDING_APPROVAL = 'pending_approval',
  ACTIVE = 'active',
  PAUSED = 'paused',
  EXPIRED = 'expired',
  CANCELLED = 'cancelled',
}

export enum ProgramType {
  DYNAMIC_DISCOUNTING = 'dynamic_discounting',
  EARLY_PAYMENT = 'early_payment',
  SUPPLY_CHAIN_FINANCE = 'supply_chain_finance',
  REVERSE_FACTORING = 'reverse_factoring',
  INVOICE_FINANCING = 'invoice_financing',
  PURCHASE_ORDER_FINANCING = 'purchase_order_financing',
  INVENTORY_FINANCING = 'inventory_financing',
  VENDOR_FINANCING = 'vendor_financing',
}

export enum FundingModel {
  BUYER_FUNDED = 'buyer_funded',
  SUPPLIER_FUNDED = 'supplier_funded',
  BANK_FUNDED = 'bank_funded',
  FINTECH_FUNDED = 'fintech_funded',
  HYBRID = 'hybrid',
}

@Entity('supply_chain_finance_programs')
@Index(['organizationId', 'status'])
@Index(['organizationId', 'type'])
export class SupplyChainFinanceProgram {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organizationId: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organizationId' })
  organization: Organization;

  @Column({ length: 200 })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ type: 'varchar', length: 50 })
  type: ProgramType;

  @Column({ type: 'varchar', length: 50, default: ProgramStatus.DRAFT })
  status: ProgramStatus;

  @Column({ type: 'varchar', length: 50, default: FundingModel.BUYER_FUNDED })
  fundingModel: FundingModel;

  @Column({ type: Date, nullable: true })
  startDate: Date;

  @Column({ type: Date, nullable: true })
  endDate: Date;

  @Column({ length: 10, default: 'INR' })
  currency: string;

  // Discount Configuration
  @Column({ type: 'simple-json', nullable: true })
  discountConfig: {
    baseDiscountRate?: number;
    maxDiscountRate?: number;
    minDiscountRate?: number;
    earlyPaymentDays?: number;
    standardPaymentTerms?: number;
    discountStep?: number;
    rateCalculationMethod?: string;
    tieredRates?: Array<{ day: number; rate: number }>;
    volumeDiscounts?: Array<{ minAmount: number; rate: number }>;
    seasonalAdjustments?: any[];
  };

  @Column({ type: 'simple-json', nullable: true })
  eligibility: {
    supplierTiers?: string[];
    minInvoiceAmount?: number;
    maxInvoiceAmount?: number;
    categories?: string[];
    countries?: string[];
    excludeSuppliers?: string[];
    creditRatingThreshold?: number;
    minRelationshipDays?: number;
    performanceScoreThreshold?: number;
    complianceRequirements?: string[];
  };

  @Column({ type: 'simple-json', nullable: true })
  funding: {
    fundingSource?: string;
    funderName?: string;
    creditLine?: number;
    utilizedAmount?: number;
    availableAmount?: number;
    interestRate?: number;
    feeStructure?: any;
    repaymentTerms?: any;
  };

  @Column({ type: 'simple-json', nullable: true })
  rules: {
    autoApprove?: boolean;
    approvalThreshold?: number;
    approvalWorkflowId?: string;
    maxOffersPerSupplier?: number;
    offerExpiryHours?: number;
    minDaysToOffer?: number;
    allowPartialPayment?: boolean;
    allowMultipleOffers?: boolean;
    cancellationRules?: any;
  };

  @Column({ type: 'simple-json', nullable: true })
  performance: {
    totalOffers?: number;
    acceptedOffers?: number;
    acceptanceRate?: number;
    totalEarlyPayments?: number;
    totalDiscountEarned?: number;
    avgDiscountRate?: number;
    avgDaysEarly?: number;
    avgProcessingTimeHours?: number;
    supplierSatisfaction?: number;
  };

  @Column({ type: 'simple-json', nullable: true })
  compliance: {
    regulatoryFrameworks?: string[];
    kycRequired?: boolean;
    amlRequired?: boolean;
    sanctionsScreening?: boolean;
    documentationRequirements?: string[];
    auditTrail?: any[];
    lastComplianceCheck?: string;
  };

  @Column({ type: 'simple-json', nullable: true })
  integrations: {
    erpSystem?: string;
    bankingPartner?: string;
    paymentGateway?: string;
    apiCredentials?: any;
    syncFrequency?: string;
    lastSyncAt?: string;
  };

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

  @OneToMany(() => DiscountOffer, (offer) => offer.program)
  discountOffers: DiscountOffer[];

  @OneToMany(() => EarlyPayment, (payment) => payment.program)
  earlyPayments: EarlyPayment[];
}
