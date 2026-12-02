import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

export type WithholdingKind = 'tds' | 'tcs';
export type SectionStatus = 'active' | 'inactive';
export type DeducteeStatus = 'active' | 'blocked';
export type TransactionStatus =
  | 'open'
  | 'deducted'
  | 'certificate_issued'
  | 'closed';
export type DeductionStatus = 'accrued' | 'deposited' | 'reconciled';
export type CertificateStatus = 'draft' | 'issued' | 'cancelled';

/**
 * A governed withholding section (e.g. TDS 194C, 194J, TCS 206C). The rate,
 * threshold and higher non-PAN rate are first-class so deductions are always
 * derived server-side from a governed rule, never from the client.
 */
@Entity('withholding_sections')
@Index(['organizationId'])
@Index(['organizationId', 'code'], { unique: true })
@Index(['organizationId', 'kind'])
export class WithholdingSection {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ name: 'organization_id', length: 100 })
  organizationId!: string;

  @Column({ length: 40 })
  code!: string;

  @Column({ length: 200 })
  name!: string;

  @Column({ type: 'varchar', length: 10, default: 'tds' })
  kind!: WithholdingKind;

  @Column({ type: 'varchar', name: 'applies_to', length: 200, nullable: true })
  appliesTo?: string | null;

  @Column({ type: 'decimal', name: 'rate_percent', precision: 6, scale: 2, default: 0 })
  ratePercent!: number;

  @Column({ type: 'decimal', name: 'threshold_amount', precision: 14, scale: 2, default: 0 })
  thresholdAmount!: number;

  @Column({ type: 'decimal', name: 'higher_rate_percent', precision: 6, scale: 2, nullable: true })
  higherRatePercent?: number | null;

  @Column({ type: 'varchar', length: 20, default: 'active' })
  status!: SectionStatus;

  @Column({ type: 'text', nullable: true })
  notes?: string | null;

  @CreateDateColumn({ name: 'created_at' })
  createdAt!: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt!: Date;
}

/** A person or business from whom tax is withheld (the deductee / collectee). */
@Entity('withholding_deductees')
@Index(['organizationId'])
@Index(['organizationId', 'pan'])
@Index(['organizationId', 'status'])
export class WithholdingDeductee {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ name: 'organization_id', length: 100 })
  organizationId!: string;

  @Column({ length: 240 })
  name!: string;

  @Column({ length: 20, nullable: true })
  pan?: string | null;

  @Column({ length: 20, nullable: true })
  tan?: string | null;

  @Column({ type: 'varchar', name: 'deductee_type', length: 30, default: 'company' })
  deducteeType!: string;

  @Column({ type: 'varchar', length: 20, default: 'active' })
  status!: DeducteeStatus;

  @Column({ type: 'text', nullable: true })
  notes?: string | null;

  @CreateDateColumn({ name: 'created_at' })
  createdAt!: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt!: Date;
}

/** A payment made to a deductee that may attract withholding on a section. */
@Entity('withholding_transactions')
@Index(['organizationId'])
@Index(['organizationId', 'deducteeId'])
@Index(['organizationId', 'status'])
@Index(['organizationId', 'deductOnDate'])
export class WithholdingTransaction {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ name: 'organization_id', length: 100 })
  organizationId!: string;

  @Column({ name: 'voucher_no', length: 60 })
  voucherNo!: string;

  @Column({ name: 'deductee_id', type: 'uuid' })
  deducteeId!: string;

  @Column({ name: 'section_id', type: 'uuid' })
  sectionId!: string;

  @Column({ name: 'nature_of_payment', length: 200, nullable: true })
  natureOfPayment?: string | null;

  @Column({ type: 'decimal', name: 'gross_amount', precision: 14, scale: 2, default: 0 })
  grossAmount!: number;

  @Column({ name: 'paid_on', type: Date, nullable: true })
  paidOn?: string | null;

  @Column({ name: 'deduct_on', type: Date, nullable: true })
  deductOn?: string | null;

  @Column({ default: true, name: 'pan_available' })
  panAvailable!: boolean;

  @Column({ type: 'varchar', length: 20, default: 'open' })
  status!: TransactionStatus;

  @Column({ type: 'text', nullable: true })
  notes?: string | null;

  @CreateDateColumn({ name: 'created_at' })
  createdAt!: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt!: Date;
}

/** The computed withholding on a transaction, linked to its government challan. */
@Entity('withholding_deductions')
@Index(['organizationId'])
@Index(['organizationId', 'transactionId'])
@Index(['organizationId', 'status'])
export class WithholdingDeduction {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ name: 'organization_id', length: 100 })
  organizationId!: string;

  @Column({ name: 'transaction_id', type: 'uuid' })
  transactionId!: string;

  @Column({ name: 'section_id', type: 'uuid' })
  sectionId!: string;

  @Column({ type: 'decimal', name: 'rate_percent', precision: 6, scale: 2, default: 0 })
  ratePercent!: number;

  @Column({ type: 'decimal', name: 'threshold_applied', precision: 14, scale: 2, default: 0 })
  thresholdApplied!: number;

  @Column({ type: 'decimal', name: 'taxable_amount', precision: 14, scale: 2, default: 0 })
  taxableAmount!: number;

  @Column({ type: 'decimal', name: 'tds_amount', precision: 14, scale: 2, default: 0 })
  tdsAmount!: number;

  @Column({ type: 'decimal', name: 'tcs_amount', precision: 14, scale: 2, default: 0 })
  tcsAmount!: number;

  @Column({ type: 'varchar', length: 20, default: 'accrued' })
  status!: DeductionStatus;

  @Column({ name: 'challan_no', length: 60, nullable: true })
  challanNo?: string | null;

  @Column({ name: 'deposited_on', type: Date, nullable: true })
  depositedOn?: string | null;

  @CreateDateColumn({ name: 'created_at' })
  createdAt!: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt!: Date;
}

/** A quarterly Form 16A / 16B style certificate aggregating deductions. */
@Entity('withholding_certificates')
@Index(['organizationId'])
@Index(['organizationId', 'deducteeId'])
@Index(['organizationId', 'status'])
export class WithholdingCertificate {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ name: 'organization_id', length: 100 })
  organizationId!: string;

  @Column({ name: 'deductee_id', type: 'uuid' })
  deducteeId!: string;

  @Column({ name: 'section_id', type: 'uuid' })
  sectionId!: string;

  @Column({ name: 'certificate_number', length: 60 })
  certificateNumber!: string;

  @Column({ name: 'form_type', length: 10, default: '16A' })
  formType!: string;

  @Column({ name: 'financial_year', length: 10 })
  financialYear!: string;

  @Column({ length: 4 })
  quarter!: string;

  @Column({ type: 'decimal', name: 'gross_amount', precision: 14, scale: 2, default: 0 })
  grossAmount!: number;

  @Column({ type: 'decimal', name: 'total_deducted', precision: 14, scale: 2, default: 0 })
  totalDeducted!: number;

  @Column({ type: 'varchar', length: 20, default: 'draft' })
  status!: CertificateStatus;

  @Column({ name: 'issued_on', type: Date, nullable: true })
  issuedOn?: string | null;

  @CreateDateColumn({ name: 'created_at' })
  createdAt!: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt!: Date;
}

/** Append-only timeline shared by sections, transactions and certificates. */
@Entity('withholding_events')
@Index(['organizationId'])
@Index(['organizationId', 'entityType', 'entityId'])
export class WithholdingEvent {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ name: 'organization_id', length: 100 })
  organizationId!: string;

  @Column({ name: 'entity_type', length: 60 })
  entityType!: string;

  @Column({ name: 'entity_id', type: 'uuid' })
  entityId!: string;

  @Column({ length: 80 })
  action!: string;

  @Column({ type: 'text', nullable: true })
  detail?: string | null;

  @Column({ name: 'actor_id', length: 100, nullable: true })
  actorId?: string | null;

  @CreateDateColumn({ name: 'created_at' })
  createdAt!: Date;
}
