import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

export type MandateStatus = 'active' | 'suspended' | 'revoked';
export type MandateFrequency = 'monthly' | 'quarterly' | 'annual' | 'on_demand';
export type PaymentPurpose = 'invoice' | 'salary' | 'vendor' | 'utility' | 'tax' | 'loan' | 'dividend' | 'other';

export type RunStatus =
  | 'draft'
  | 'submitted_for_approval'
  | 'approved'
  | 'released'
  | 'executing'
  | 'executed'
  | 'completed'
  | 'rejected'
  | 'failed'
  | 'cancelled';

export type PaymentStatus =
  | 'scheduled'
  | 'submitted_for_approval'
  | 'approved'
  | 'released'
  | 'executing'
  | 'executed'
  | 'confirmed'
  | 'rejected'
  | 'failed';

export type FileStatus = 'generated' | 'transmitted' | 'acknowledged' | 'rejected' | 'failed';

export type BankProtocol = 'EBICS' | 'SWIFT' | 'H2H' | 'API' | 'MANUAL';

/** Reusable payment template to a beneficiary. */
@Entity('payment_mandates')
@Index(['organizationId'])
@Index(['organizationId', 'mandateCode'], { unique: true })
@Index(['organizationId', 'isActive'])
export class PaymentMandate {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ name: 'organization_id', length: 100 })
  organizationId!: string;

  @Column({ name: 'mandate_code', length: 40 })
  mandateCode!: string;

  @Column({ name: 'beneficiary_name', length: 200 })
  beneficiaryName!: string;

  @Column({ name: 'beneficiary_account', length: 60, nullable: true })
  beneficiaryAccount?: string | null;

  @Column({ name: 'beneficiary_bank', length: 200, nullable: true })
  beneficiaryBank?: string | null;

  @Column({ name: 'beneficiary_bic_swift', length: 20, nullable: true })
  beneficiaryBicSwift?: string | null;

  @Column({ name: 'beneficiary_iban', length: 34, nullable: true })
  beneficiaryIban?: string | null;

  @Column({ length: 10, default: 'INR' })
  currency!: string;

  @Column({ type: 'decimal', precision: 16, scale: 2, nullable: true })
  amount?: number | null;

  @Column({
    type: 'varchar',
    name: 'payment_frequency',
    length: 20,
    default: 'on_demand',
  })
  paymentFrequency!: MandateFrequency;

  @Column({ length: 80, nullable: true })
  purpose?: string | null;

  @Column({ name: 'reference_template', length: 120, nullable: true })
  referenceTemplate?: string | null;

  @Column({ name: 'is_active', default: true })
  isActive!: boolean;

  @Column({ type: 'text', nullable: true })
  notes?: string | null;

  @CreateDateColumn({ name: 'created_at' })
  createdAt!: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt!: Date;
}

/** Bank connectivity profile for host-to-host / file transmission. */
@Entity('bank_profiles')
@Index(['organizationId'])
@Index(['organizationId', 'bankCode'], { unique: true })
@Index(['organizationId', 'isActive'])
export class BankProfile {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ name: 'organization_id', length: 100 })
  organizationId!: string;

  @Column({ name: 'bank_code', length: 40 })
  bankCode!: string;

  @Column({ name: 'bank_name', length: 200 })
  bankName!: string;

  @Column({ name: 'bic_swift', length: 20, nullable: true })
  bicSwift?: string | null;

  @Column({ name: 'our_iban', length: 34, nullable: true })
  ourIban?: string | null;

  @Column({ type: 'varchar', name: 'protocol', length: 20, default: 'MANUAL' })
  protocol!: BankProtocol;

  @Column({ name: 'endpoint_url', length: 500, nullable: true })
  endpointUrl?: string | null;

  @Column({ name: 'credentials_ref', length: 200, nullable: true })
  credentialsRef?: string | null;

  @Column({ name: 'is_active', default: true })
  isActive!: boolean;

  @Column({ type: 'text', nullable: true })
  notes?: string | null;

  @CreateDateColumn({ name: 'created_at' })
  createdAt!: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt!: Date;
}

/** A batch of payment instructions submitted as one unit. */
@Entity('payment_runs')
@Index(['organizationId'])
@Index(['organizationId', 'runNumber'], { unique: true })
@Index(['organizationId', 'status'])
@Index(['organizationId', 'createdAt'])
export class PaymentRun {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ name: 'organization_id', length: 100 })
  organizationId!: string;

  @Column({ name: 'run_number', length: 60 })
  runNumber!: string;

  @Column({ type: 'varchar', name: 'run_status', length: 40, default: 'draft' })
  status!: RunStatus;

  @Column({ type: 'decimal', precision: 18, scale: 2, default: 0 })
  totalAmount!: number;

  @Column({ name: 'total_count', default: 0 })
  totalCount!: number;

  @Column({ length: 10, default: 'INR' })
  currency!: string;

  @Column({ name: 'bank_profile_id', type: 'uuid', nullable: true })
  bankProfileId?: string | null;

  @Column({ name: 'approved_by', length: 100, nullable: true })
  approvedBy?: string | null;

  @Column({ name: 'approved_at', type: Date, nullable: true })
  approvedAt?: Date | null;

  @Column({ name: 'released_by', length: 100, nullable: true })
  releasedBy?: string | null;

  @Column({ name: 'released_at', type: Date, nullable: true })
  releasedAt?: Date | null;

  @Column({ name: 'executed_by', length: 100, nullable: true })
  executedBy?: string | null;

  @Column({ name: 'executed_at', type: Date, nullable: true })
  executedAt?: Date | null;

  @Column({ name: 'file_id', type: 'uuid', nullable: true })
  fileId?: string | null;

  @Column({ type: 'text', nullable: true })
  notes?: string | null;

  @CreateDateColumn({ name: 'created_at' })
  createdAt!: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt!: Date;
}

/** Individual payment instruction within a run (or standalone). */
@Entity('payments')
@Index(['organizationId'])
@Index(['organizationId', 'paymentNumber'], { unique: true })
@Index(['organizationId', 'runId'])
@Index(['organizationId', 'mandateId'])
@Index(['organizationId', 'status'])
@Index(['organizationId', 'mandatedExecutionDate'])
export class Payment {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ name: 'organization_id', length: 100 })
  organizationId!: string;

  @Column({ name: 'payment_number', length: 60 })
  paymentNumber!: string;

  @Column({ name: 'run_id', type: 'uuid', nullable: true })
  runId?: string | null;

  @Column({ name: 'mandate_id', type: 'uuid', nullable: true })
  mandateId?: string | null;

  @Column({ type: 'varchar', name: 'payment_status', length: 40, default: 'scheduled' })
  status!: PaymentStatus;

  @Column({ name: 'beneficiary_name', length: 200 })
  beneficiaryName!: string;

  @Column({ name: 'beneficiary_account', length: 60, nullable: true })
  beneficiaryAccount?: string | null;

  @Column({ name: 'beneficiary_bank', length: 200, nullable: true })
  beneficiaryBank?: string | null;

  @Column({ name: 'beneficiary_bic_swift', length: 20, nullable: true })
  beneficiaryBicSwift?: string | null;

  @Column({ name: 'beneficiary_iban', length: 34, nullable: true })
  beneficiaryIban?: string | null;

  @Column({ type: 'decimal', precision: 16, scale: 2 })
  amount!: number;

  @Column({ length: 10, default: 'INR' })
  currency!: string;

  @Column({ length: 80, nullable: true })
  purpose?: string | null;

  @Column({ name: 'payment_reference', length: 120, nullable: true })
  paymentReference?: string | null;

  @Column({ name: 'end_to_end_id', length: 120, nullable: true })
  endToEndId?: string | null;

  @Column({ name: 'mandated_execution_date', type: Date, nullable: true })
  mandatedExecutionDate?: string | null;

  @Column({ name: 'executed_at', type: Date, nullable: true })
  executedAt?: Date | null;

  @Column({ name: 'confirmation_reference', length: 120, nullable: true })
  confirmationReference?: string | null;

  @Column({ name: 'confirmation_at', type: Date, nullable: true })
  confirmationAt?: Date | null;

  @Column({ name: 'rejection_reason', type: 'text', nullable: true })
  rejectionReason?: string | null;

  @Column({ name: 'bank_profile_id', type: 'uuid', nullable: true })
  bankProfileId?: string | null;

  @Column({ type: 'text', nullable: true })
  notes?: string | null;

  @CreateDateColumn({ name: 'created_at' })
  createdAt!: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt!: Date;
}

/** ISO 20022 pain.001 payment file generated for a run. */
@Entity('payment_files')
@Index(['organizationId'])
@Index(['organizationId', 'fileName'], { unique: true })
@Index(['organizationId', 'runId'])
@Index(['organizationId', 'status'])
export class PaymentFile {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ name: 'organization_id', length: 100 })
  organizationId!: string;

  @Column({ name: 'file_name', length: 120 })
  fileName!: string;

  @Column({ name: 'run_id', type: 'uuid' })
  runId!: string;

  @Column({ name: 'record_count', default: 0 })
  recordCount!: number;

  @Column({ type: 'decimal', precision: 18, scale: 2, default: 0 })
  totalAmount!: number;

  @Column({ type: 'varchar', name: 'file_status', length: 30, default: 'generated' })
  status!: FileStatus;

  @Column({ name: 'file_content', type: 'text' })
  fileContent!: string;

  @Column({ name: 'transmitted_at', type: Date, nullable: true })
  transmittedAt?: Date | null;

  @Column({ name: 'acknowledged_at', type: Date, nullable: true })
  acknowledgedAt?: Date | null;

  @Column({ name: 'rejection_reason', type: 'text', nullable: true })
  rejectionReason?: string | null;

  @CreateDateColumn({ name: 'created_at' })
  createdAt!: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt!: Date;
}

/** Append-only lifecycle events for mandates, runs, payments and files. */
@Entity('payment_events')
@Index(['organizationId'])
@Index(['organizationId', 'paymentId'])
@Index(['organizationId', 'runId'])
export class PaymentEvent {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ name: 'organization_id', length: 100 })
  organizationId!: string;

  @Column({ name: 'payment_id', type: 'uuid', nullable: true })
  paymentId?: string | null;

  @Column({ name: 'run_id', type: 'uuid', nullable: true })
  runId?: string | null;

  @Column({ length: 80 })
  action!: string;

  @Column({ type: 'text', nullable: true })
  detail?: string | null;

  @Column({ name: 'actor_id', length: 100, nullable: true })
  actorId?: string | null;

  @CreateDateColumn({ name: 'created_at' })
  createdAt!: Date;
}
