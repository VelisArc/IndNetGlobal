import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  ManyToOne,
  JoinColumn,
  OneToMany,
  Index,
} from 'typeorm';
import { Organization } from '../../iam/entities/organization.entity';
import { Invoice } from '../../financial/entities/invoice.entity';

export enum FactoringStatus {
  DRAFT = 'draft',
  SUBMITTED = 'submitted',
  UNDER_REVIEW = 'under_review',
  APPROVED = 'approved',
  REJECTED = 'rejected',
  FUNDED = 'funded',
  REPAID = 'repaid',
  DEFAULTED = 'defaulted',
  CANCELLED = 'cancelled',
}

export enum FactoringType {
  RECOURSE = 'recourse',
  NON_RECOURSE = 'non_recourse',
  SPOT = 'spot',
  WHOLE_LEDGER = 'whole_ledger',
  SELECTIVE = 'selective',
}

export enum FundingSource {
  BANK = 'bank',
  FINTECH = 'fintech',
  INSTITUTIONAL = 'institutional',
  PLATFORM = 'platform',
  PEER_TO_PEER = 'peer_to_peer',
}

@Entity('scf_invoice_factoring')
@Index(['organizationId', 'status'])
@Index(['invoiceId'], { unique: true })
@Index(['factorId', 'status'])
@Index(['submittedAt'])
export class InvoiceFactoring {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organizationId: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ type: 'uuid' })
  invoiceId: string;

  @ManyToOne(() => Invoice)
  @JoinColumn({ name: 'invoice_id' })
  invoice: Invoice;

  @Column({ type: 'uuid', nullable: true })
  factorId: string;

  @ManyToOne(() => Organization, { nullable: true })
  @JoinColumn({ name: 'factor_id' })
  factor: Organization;

  @Column({
    type: 'enum',
    enum: FactoringType,
    default: FactoringType.NON_RECOURSE,
  })
  factoringType: FactoringType;

  @Column({
    type: 'enum',
    enum: FundingSource,
  })
  fundingSource: FundingSource;

  @Column({ type: 'decimal', precision: 19, scale: 4 })
  invoiceAmount: number;

  @Column({ type: 'decimal', precision: 19, scale: 4 })
  advanceAmount: number;

  @Column({ type: 'decimal', precision: 5, scale: 2 })
  advanceRate: number;

  @Column({ type: 'decimal', precision: 19, scale: 4 })
  factorFee: number;

  @Column({ type: 'decimal', precision: 5, scale: 2 })
  factorFeeRate: number;

  @Column({ type: 'decimal', precision: 19, scale: 4, nullable: true })
  reserveAmount: number;

  @Column({ type: 'decimal', precision: 5, scale: 2, nullable: true })
  reserveRate: number;

  @Column({ type: 'decimal', precision: 19, scale: 4 })
  netAmount: number;

  @Column({ type: 'decimal', precision: 5, scale: 2 })
  annualizedRate: number;

  @Column({ type: 'int' })
  tenureDays: number;

  @Column({ type: 'date' })
  maturityDate: Date;

  @Column({
    type: 'enum',
    enum: FactoringStatus,
    default: FactoringStatus.DRAFT,
  })
  status: FactoringStatus;

  @Column({ type: 'jsonb', nullable: true })
  creditAssessment: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  riskMetrics: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  documents: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  terms: Record<string, any>;

  @Column({ type: 'timestamp with time zone', nullable: true })
  submittedAt: Date;

  @Column({ type: 'timestamp with time zone', nullable: true })
  approvedAt: Date;

  @Column({ type: 'uuid', nullable: true })
  approvedById: string;

  @Column({ type: 'timestamp with time zone', nullable: true })
  fundedAt: Date;

  @Column({ type: 'timestamp with time zone', nullable: true })
  repaidAt: Date;

  @Column({ type: 'text', nullable: true })
  rejectionReason: string;

  @Column({ type: 'text', nullable: true })
  notes: string;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;

  @OneToMany(() => FactoringRepayment, (r) => r.factoring)
  repayments: FactoringRepayment[];

  @OneToMany(() => FactoringDocument, (d) => d.factoring)
  factoringDocuments: FactoringDocument[];
}

@Entity('scf_factoring_repayment')
@Index(['factoringId', 'dueDate'])
@Index(['factoringId', 'status'])
export class FactoringRepayment {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  factoringId: string;

  @ManyToOne(() => InvoiceFactoring, (f) => f.repayments)
  @JoinColumn({ name: 'factoring_id' })
  factoring: InvoiceFactoring;

  @Column({ type: 'decimal', precision: 19, scale: 4 })
  amount: number;

  @Column({ type: 'decimal', precision: 19, scale: 4, default: 0 })
  paidAmount: number;

  @Column({ type: 'date' })
  dueDate: Date;

  @Column({ type: 'timestamp with time zone', nullable: true })
  paidAt: Date;

  @Column({
    type: 'enum',
    enum: ['pending', 'partial', 'paid', 'overdue', 'defaulted'],
    default: 'pending',
  })
  status: string;

  @Column({ type: 'jsonb', nullable: true })
  paymentDetails: Record<string, any>;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}

@Entity('scf_factoring_document')
@Index(['factoringId', 'documentType'])
export class FactoringDocument {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  factoringId: string;

  @ManyToOne(() => InvoiceFactoring, (f) => f.factoringDocuments)
  @JoinColumn({ name: 'factoring_id' })
  factoring: InvoiceFactoring;

  @Column({ length: 100 })
  documentType: string;

  @Column({ length: 255 })
  fileName: string;

  @Column({ length: 500 })
  fileUrl: string;

  @Column({ type: 'int' })
  fileSize: number;

  @Column({ length: 100 })
  mimeType: string;

  @Column({ type: 'jsonb', nullable: true })
  metadata: Record<string, any>;

  @Column({ type: 'boolean', default: false })
  isVerified: boolean;

  @Column({ type: 'uuid', nullable: true })
  verifiedById: string;

  @Column({ type: 'timestamp with time zone', nullable: true })
  verifiedAt: Date;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;
}

export enum DynamicDiscountingStatus {
  DRAFT = 'draft',
  OFFERED = 'offered',
  ACCEPTED = 'accepted',
  REJECTED = 'rejected',
  EXPIRED = 'expired',
  SETTLED = 'settled',
  CANCELLED = 'cancelled',
}

export enum DiscountingType {
  BUYER_INITIATED = 'buyer_initiated',
  SUPPLIER_INITIATED = 'supplier_initiated',
  AUTOMATIC = 'automatic',
  SCHEDULED = 'scheduled',
}

@Entity('scf_dynamic_discounting')
@Index(['organizationId', 'status'])
@Index(['invoiceId'], { unique: true })
@Index(['buyerId', 'status'])
@Index(['supplierId', 'status'])
@Index(['offeredAt'])
export class DynamicDiscounting {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organizationId: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ type: 'uuid' })
  invoiceId: string;

  @ManyToOne(() => Invoice)
  @JoinColumn({ name: 'invoice_id' })
  invoice: Invoice;

  @Column({ type: 'uuid' })
  buyerId: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'buyer_id' })
  buyer: Organization;

  @Column({ type: 'uuid' })
  supplierId: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'supplier_id' })
  supplier: Organization;

  @Column({
    type: 'enum',
    enum: DiscountingType,
  })
  discountingType: DiscountingType;

  @Column({ type: 'decimal', precision: 19, scale: 4 })
  invoiceAmount: number;

  @Column({ type: 'decimal', precision: 5, scale: 2 })
  discountRate: number;

  @Column({ type: 'decimal', precision: 19, scale: 4 })
  discountAmount: number;

  @Column({ type: 'decimal', precision: 19, scale: 4 })
  netAmount: number;

  @Column({ type: 'int' })
  daysEarly: number;

  @Column({ type: 'date' })
  originalDueDate: Date;

  @Column({ type: 'date' })
  earlyPaymentDate: Date;

  @Column({
    type: 'enum',
    enum: DynamicDiscountingStatus,
    default: DynamicDiscountingStatus.DRAFT,
  })
  status: DynamicDiscountingStatus;

  @Column({ type: 'jsonb', nullable: true })
  discountSchedule: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  terms: Record<string, any>;

  @Column({ type: 'timestamp with time zone', nullable: true })
  offeredAt: Date;

  @Column({ type: 'timestamp with time zone', nullable: true })
  acceptedAt: Date;

  @Column({ type: 'timestamp with time zone', nullable: true })
  settledAt: Date;

  @Column({ type: 'timestamp with time zone', nullable: true })
  expiredAt: Date;

  @Column({ type: 'text', nullable: true })
  rejectionReason: string;

  @Column({ type: 'text', nullable: true })
  notes: string;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}

export enum SupplyChainFinanceProgramStatus {
  DRAFT = 'draft',
  ACTIVE = 'active',
  PAUSED = 'paused',
  EXPIRED = 'expired',
  TERMINATED = 'terminated',
}

@Entity('scf_program')
@Index(['organizationId', 'status'])
@Index(['buyerId', 'status'])
export class SupplyChainFinanceProgram {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organizationId: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ length: 255 })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ type: 'uuid' })
  buyerId: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'buyer_id' })
  buyer: Organization;

  @Column({
    type: 'enum',
    enum: SupplyChainFinanceProgramStatus,
    default: SupplyChainFinanceProgramStatus.DRAFT,
  })
  status: SupplyChainFinanceProgramStatus;

  @Column({ type: 'jsonb', nullable: true })
  eligibleSuppliers: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  supplierOnboardingCriteria: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  discountingConfig: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  factoringConfig: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  paymentTerms: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  riskParameters: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  complianceRequirements: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  reportingConfig: Record<string, any>;

  @Column({ type: 'timestamp with time zone', nullable: true })
  startDate: Date;

  @Column({ type: 'timestamp with time zone', nullable: true })
  endDate: Date;

  @Column({ type: 'uuid', nullable: true })
  createdById: string;

  @Column({ type: 'uuid', nullable: true })
  approvedById: string;

  @Column({ type: 'timestamp with time zone', nullable: true })
  approvedAt: Date;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;

  @OneToMany(() => ProgramSupplier, (ps) => ps.program)
  programSuppliers: ProgramSupplier[];

  @OneToMany(() => ProgramFunder, (pf) => pf.program)
  programFunders: ProgramFunder[];
}

@Entity('scf_program_supplier')
@Index(['programId', 'supplierId'], { unique: true })
@Index(['programId', 'status'])
export class ProgramSupplier {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  programId: string;

  @ManyToOne(() => SupplyChainFinanceProgram, (p) => p.programSuppliers)
  @JoinColumn({ name: 'program_id' })
  program: SupplyChainFinanceProgram;

  @Column({ type: 'uuid' })
  supplierId: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'supplier_id' })
  supplier: Organization;

  @Column({ length: 50 })
  status: string;

  @Column({ type: 'jsonb', nullable: true })
  customTerms: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  creditLimit: Record<string, any>;

  @Column({ type: 'timestamp with time zone', nullable: true })
  onboardedAt: Date;

  @Column({ type: 'timestamp with time zone', nullable: true })
  offboardedAt: Date;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}

@Entity('scf_program_funder')
@Index(['programId', 'funderId'], { unique: true })
@Index(['programId', 'isPrimary'])
export class ProgramFunder {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  programId: string;

  @ManyToOne(() => SupplyChainFinanceProgram, (p) => p.programFunders)
  @JoinColumn({ name: 'program_id' })
  program: SupplyChainFinanceProgram;

  @Column({ type: 'uuid' })
  funderId: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'funder_id' })
  funder: Organization;

  @Column({ type: 'boolean', default: false })
  isPrimary: boolean;

  @Column({ type: 'jsonb', nullable: true })
  allocationRules: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  pricingModel: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  riskAppetite: Record<string, any>;

  @Column({ type: 'timestamp with time zone', nullable: true })
  joinedAt: Date;

  @Column({ type: 'timestamp with time zone', nullable: true })
  leftAt: Date;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}

export enum CreditInsuranceStatus {
  PENDING = 'pending',
  ACTIVE = 'active',
  EXPIRED = 'expired',
  CLAIMED = 'claimed',
  CANCELLED = 'cancelled',
}

@Entity('scf_credit_insurance')
@Index(['organizationId', 'status'])
@Index(['supplierId', 'status'])
@Index(['buyerId', 'status'])
export class CreditInsurance {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organizationId: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ type: 'uuid' })
  supplierId: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'supplier_id' })
  supplier: Organization;

  @Column({ type: 'uuid' })
  buyerId: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'buyer_id' })
  buyer: Organization;

  @Column({ type: 'uuid', nullable: true })
  insurerId: string;

  @ManyToOne(() => Organization, { nullable: true })
  @JoinColumn({ name: 'insurer_id' })
  insurer: Organization;

  @Column({ type: 'decimal', precision: 19, scale: 4 })
  coverageLimit: number;

  @Column({ type: 'decimal', precision: 19, scale: 4 })
  premium: number;

  @Column({ type: 'decimal', precision: 5, scale: 2 })
  premiumRate: number;

  @Column({ type: 'date' })
  startDate: Date;

  @Column({ type: 'date' })
  endDate: Date;

  @Column({
    type: 'enum',
    enum: CreditInsuranceStatus,
    default: CreditInsuranceStatus.PENDING,
  })
  status: CreditInsuranceStatus;

  @Column({ type: 'jsonb', nullable: true })
  coveredRisks: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  exclusions: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  claimsHistory: Record<string, any>;

  @Column({ type: 'text', nullable: true })
  policyNumber: string;

  @Column({ type: 'text', nullable: true })
  notes: string;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}

export enum PayablesFinanceStatus {
  DRAFT = 'draft',
  SUBMITTED = 'submitted',
  APPROVED = 'approved',
  FUNDED = 'funded',
  REPAID = 'repaid',
  DEFAULTED = 'defaulted',
}

@Entity('scf_payables_finance')
@Index(['organizationId', 'status'])
@Index(['buyerId', 'status'])
@Index(['supplierId', 'status'])
export class PayablesFinance {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organizationId: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ type: 'uuid' })
  buyerId: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'buyer_id' })
  buyer: Organization;

  @Column({ type: 'uuid' })
  supplierId: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'supplier_id' })
  supplier: Organization;

  @Column({ type: 'uuid' })
  invoiceId: string;

  @ManyToOne(() => Invoice)
  @JoinColumn({ name: 'invoice_id' })
  invoice: Invoice;

  @Column({ type: 'decimal', precision: 19, scale: 4 })
  invoiceAmount: number;

  @Column({ type: 'decimal', precision: 19, scale: 4 })
  financedAmount: number;

  @Column({ type: 'decimal', precision: 5, scale: 2 })
  financeRate: number;

  @Column({ type: 'int' })
  extendedDays: number;

  @Column({ type: 'date' })
  originalDueDate: Date;

  @Column({ type: 'date' })
  newDueDate: Date;

  @Column({
    type: 'enum',
    enum: PayablesFinanceStatus,
    default: PayablesFinanceStatus.DRAFT,
  })
  status: PayablesFinanceStatus;

  @Column({ type: 'jsonb', nullable: true })
  terms: Record<string, any>;

  @Column({ type: 'timestamp with time zone', nullable: true })
  approvedAt: Date;

  @Column({ type: 'timestamp with time zone', nullable: true })
  fundedAt: Date;

  @Column({ type: 'timestamp with time zone', nullable: true })
  repaidAt: Date;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}