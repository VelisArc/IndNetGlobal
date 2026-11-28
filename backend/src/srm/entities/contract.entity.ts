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
import { Organization } from '../../iam/entities/organization.entity';
import { User } from '../../iam/entities/user.entity';
import { Supplier } from './supplier.entity';

export enum ContractType {
  MASTER_SERVICE = 'master_service',
  PURCHASE = 'purchase',
  FRAMEWORK = 'framework',
  NDA = 'nda',
  SLA = 'sla',
  LICENSE = 'license',
  PARTNERSHIP = 'partnership',
  CONSIGNMENT = 'consignment',
  VMI = 'vmi', // Vendor Managed Inventory
  CUSTOM = 'custom',
}

export enum ContractStatus {
  DRAFT = 'draft',
  NEGOTIATING = 'negotiating',
  PENDING_APPROVAL = 'pending_approval',
  ACTIVE = 'active',
  EXPIRED = 'expired',
  TERMINATED = 'terminated',
  RENEWED = 'renewed',
  ARCHIVED = 'archived',
}

export enum ContractCurrency {
  USD = 'USD',
  EUR = 'EUR',
  INR = 'INR',
  GBP = 'GBP',
  JPY = 'JPY',
  CNY = 'CNY',
}

@Entity('srm_contracts')
@Index(['organization_id', 'supplier_id'])
@Index(['organization_id', 'status'])
@Index(['contract_number'])
@Index(['effective_date', 'expiration_date'])
export class SupplierContract {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column()
  supplier_id: string;

  @ManyToOne(() => Supplier, s => s.contracts)
  @JoinColumn({ name: 'supplier_id' })
  supplier: Supplier;

  @Column({ length: 100, unique: true })
  contract_number: string;

  @Column({ type: 'int', default: 1 })
  version: number;

  @Column({ length: 300 })
  title: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({
    type: 'enum',
    enum: ContractType,
  })
  type: ContractType;

  @Column({
    type: 'enum',
    enum: ContractStatus,
    default: ContractStatus.DRAFT,
  })
  status: ContractStatus;

  @Column({ type: 'date' })
  effective_date: Date;

  @Column({ type: 'date', nullable: true })
  expiration_date: Date;

  @Column({ nullable: true })
  auto_renewal: boolean;

  @Column({ nullable: true })
  renewal_notice_days: number;

  @Column({ type: 'date', nullable: true })
  last_renewal_date: Date;

  @Column({ type: 'int', default: 0 })
  renewal_count: number;

  // Financial
  @Column({
    type: 'enum',
    enum: ContractCurrency,
    default: ContractCurrency.USD,
  })
  currency: ContractCurrency;

  @Column({ type: 'decimal', precision: 18, scale: 2, nullable: true })
  contract_value: number;

  @Column({ type: 'decimal', precision: 18, scale: 2, default: 0 })
  committed_spend: number;

  @Column({ type: 'decimal', precision: 18, scale: 2, default: 0 })
  actual_spend: number;

  @Column({ length: 50, nullable: true })
  payment_terms: string;

  @Column({ type: 'decimal', precision: 5, scale: 2, nullable: true })
  discount_pct: number;

  @Column({ type: 'decimal', precision: 5, scale: 2, nullable: true })
  rebate_pct: number;

  // SLA
  @Column('simple-json', { nullable: true })
  sla: {
    metrics: Array<{
      name: string;
      target: number;
      unit: string;
      measurement_frequency: string;
      penalty?: number;
      bonus?: number;
    }>;
    reporting_frequency: string;
    escalation_matrix: Array<{
      level: number;
      contact: string;
      response_time: string;
      resolution_time: string;
    }>;
  };

  // Terms
  @Column('simple-json', { nullable: true })
  terms: {
    delivery_terms: string; // Incoterms
    warranty_period: string;
    liability_cap: number;
    intellectual_property: string;
    confidentiality: string;
    force_majeure: boolean;
    termination_clause: string;
    dispute_resolution: string;
    governing_law: string;
  };

  // Approval
  @Column({ nullable: true })
  created_by: string;

  @ManyToOne(() => User, { nullable: true })
  @JoinColumn({ name: 'created_by' })
  creator: User;

  @Column({ nullable: true })
  legal_reviewer_id: string;

  @ManyToOne(() => User, { nullable: true })
  @JoinColumn({ name: 'legal_reviewer_id' })
  legalReviewer: User;

  @Column({ nullable: true })
  legal_reviewed_at: Date;

  @Column({ type: 'text', nullable: true })
  legal_comments: string;

  @Column({ nullable: true })
  approved_by: string;

  @ManyToOne(() => User, { nullable: true })
  @JoinColumn({ name: 'approved_by' })
  approver: User;

  @Column({ nullable: true })
  approved_at: Date;

  @Column({ nullable: true })
  signed_by_buyer: string;

  @Column({ nullable: true })
  signed_by_supplier: string;

  @Column({ nullable: true })
  signed_at: Date;

  // Document
  @Column({ nullable: true })
  document_id: string; // Link to document vault

  @Column('simple-json', { nullable: true })
  attachments: Array<{
    name: string;
    document_id: string;
    type: string;
    uploaded_at: Date;
  }>;

  @Column({ type: 'text', nullable: true })
  notes: string;

  @Column('simple-json', { nullable: true })
  tags: string[];

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}

export interface ContractCreateRequest {
  organization_id: string;
  supplier_id: string;
  contract_number: string;
  title: string;
  description?: string;
  type: ContractType;
  effective_date: Date;
  expiration_date?: Date;
  auto_renewal?: boolean;
  renewal_notice_days?: number;
  currency?: ContractCurrency;
  contract_value?: number;
  payment_terms?: string;
  discount_pct?: number;
  rebate_pct?: number;
  sla?: SupplierContract['sla'];
  terms?: SupplierContract['terms'];
  created_by?: string;
  legal_reviewer_id?: string;
  notes?: string;
  tags?: string[];
}

export interface ContractRenewalRequest {
  contract_id: string;
  new_expiration_date: Date;
  new_contract_value?: number;
  updated_terms?: SupplierContract['terms'];
  updated_sla?: SupplierContract['sla'];
}

export interface ContractResult {
  contract: SupplierContract;
  insights: string[];
  alerts: Array<{
    type: 'expiration' | 'spend_limit' | 'sla_breach' | 'renewal_due';
    message: string;
    severity: 'info' | 'warning' | 'critical';
    due_date?: Date;
  }>;
}
