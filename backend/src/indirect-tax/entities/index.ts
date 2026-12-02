import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

export type TaxSystem = 'vat' | 'gst' | 'sales_tax' | 'hst' | 'consumption_tax';
export type RateCategory =
  | 'standard'
  | 'reduced'
  | 'super_reduced'
  | 'zero'
  | 'exempt';
export type SupplyType = 'goods' | 'services';
export type FilingFrequency = 'monthly' | 'quarterly' | 'annual';
export type ExemptionKind =
  | 'resale'
  | 'manufacturing'
  | 'government'
  | 'diplomatic'
  | 'charitable'
  | 'agricultural'
  | 'export'
  | 'other';
export type CertificateStatus = 'active' | 'expired' | 'revoked';
export type DeterminationDirection = 'sale' | 'purchase';
export type RoundingMethod = 'line' | 'invoice' | 'bankers';
export type FilingStatus = 'open' | 'prepared' | 'filed' | 'paid';

/**
 * A tax authority / jurisdiction the group operates in. Each jurisdiction
 * declares its own indirect-tax system and default rate so determinations can
 * resolve the correct treatment without hard-coded country logic.
 */
@Entity('tax_jurisdictions')
@Index(['organizationId'])
@Index(['organizationId', 'code'], { unique: true })
export class TaxJurisdiction {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ name: 'organization_id', length: 100 })
  organizationId!: string;

  @Column({ length: 40 })
  code!: string;

  @Column({ length: 160 })
  name!: string;

  @Column({ length: 2 })
  country!: string;

  @Column({ type: 'varchar', name: 'tax_system', length: 20, default: 'vat' })
  taxSystem!: TaxSystem;

  @Column({ name: 'base_rate_pct', type: 'decimal', precision: 7, scale: 4, default: 0 })
  baseRatePct!: number;

  @Column({ length: 10, default: 'USD' })
  currency!: string;

  @Column({ type: 'varchar', name: 'filing_frequency', length: 12, default: 'monthly' })
  filingFrequency!: FilingFrequency;

  @Column({ default: true })
  reverseCharge!: boolean;

  @Column({ type: 'text', nullable: true })
  notes?: string | null;

  @CreateDateColumn({ name: 'created_at' })
  createdAt!: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt!: Date;
}

/** A versioned, effective-dated rate for a jurisdiction/category/region. */
@Entity('tax_rates')
@Index(['organizationId'])
@Index(['organizationId', 'jurisdictionId'])
@Index(['organizationId', 'jurisdictionId', 'category'])
export class TaxRate {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ name: 'organization_id', length: 100 })
  organizationId!: string;

  @Column({ name: 'jurisdiction_id', type: 'uuid' })
  jurisdictionId!: string;

  @Column({ type: 'varchar', length: 20, default: 'standard' })
  category!: RateCategory;

  @Column({ type: 'varchar', length: 12, default: 'goods' })
  supplyType!: SupplyType;

  @Column({ length: 40, nullable: true })
  region?: string | null;

  @Column({ name: 'rate_pct', type: 'decimal', precision: 7, scale: 4 })
  ratePct!: number;

  @Column({ name: 'effective_from', type: Date })
  effectiveFrom!: string;

  @Column({ name: 'effective_to', type: Date, nullable: true })
  effectiveTo?: string | null;

  @Column({ type: 'text', nullable: true })
  notes?: string | null;

  @CreateDateColumn({ name: 'created_at' })
  createdAt!: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt!: Date;
}

/** A customer/supplier exemption certificate used to zero-rate a supply. */
@Entity('tax_exemption_certificates')
@Index(['organizationId'])
@Index(['organizationId', 'jurisdictionId'])
@Index(['organizationId', 'status'])
export class TaxExemptionCertificate {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ name: 'organization_id', length: 100 })
  organizationId!: string;

  @Column({ length: 60 })
  code!: string;

  @Column({ name: 'jurisdiction_id', type: 'uuid' })
  jurisdictionId!: string;

  @Column({ name: 'party_name', length: 200 })
  partyName!: string;

  @Column({ type: 'varchar', name: 'exemption_kind', length: 20, default: 'resale' })
  exemptionKind!: ExemptionKind;

  @Column({ name: 'issued_on', type: Date })
  issuedOn!: string;

  @Column({ name: 'expires_on', type: Date, nullable: true })
  expiresOn?: string | null;

  @Column({ type: 'varchar', length: 20, default: 'active' })
  status!: CertificateStatus;

  @Column({ type: 'text', nullable: true })
  notes?: string | null;

  @CreateDateColumn({ name: 'created_at' })
  createdAt!: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt!: Date;
}

/** An immutable record of a single tax determination (quote or posting). */
@Entity('tax_determinations')
@Index(['organizationId'])
@Index(['organizationId', 'jurisdictionId'])
@Index(['organizationId', 'direction'])
@Index(['organizationId', 'createdAt'])
export class TaxDetermination {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ name: 'organization_id', length: 100 })
  organizationId!: string;

  @Column({ length: 40 })
  reference!: string;

  @Column({ name: 'jurisdiction_id', type: 'uuid' })
  jurisdictionId!: string;

  @Column({ type: 'varchar', length: 12, default: 'sale' })
  direction!: DeterminationDirection;

  @Column({ name: 'supply_type', type: 'varchar', length: 12, default: 'goods' })
  supplyType!: SupplyType;

  @Column({ type: 'varchar', length: 20, default: 'standard' })
  category!: RateCategory;

  @Column({ name: 'region', length: 40, nullable: true })
  region?: string | null;

  @Column({ name: 'taxable_base', type: 'decimal', precision: 18, scale: 2 })
  taxableBase!: number;

  @Column({ name: 'rate_pct', type: 'decimal', precision: 7, scale: 4, default: 0 })
  ratePct!: number;

  @Column({ name: 'tax_amount', type: 'decimal', precision: 18, scale: 2, default: 0 })
  taxAmount!: number;

  @Column({ name: 'reverse_charge', default: false })
  reverseCharge!: boolean;

  @Column({ name: 'exempt', default: false })
  exempt!: boolean;

  @Column({ name: 'certificate_id', type: 'uuid', nullable: true })
  certificateId?: string | null;

  @Column({ type: 'varchar', name: 'rounding_method', length: 12, default: 'line' })
  roundingMethod!: RoundingMethod;

  @Column({ length: 10, default: 'USD' })
  currency!: string;

  @Column({ name: 'determined_at', type: Date })
  determinedAt!: string;

  @Column({ type: 'text', nullable: true })
  notes?: string | null;

  @CreateDateColumn({ name: 'created_at' })
  createdAt!: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt!: Date;
}

/** A filing period that aggregates determinations for a jurisdiction. */
@Entity('tax_filing_periods')
@Index(['organizationId'])
@Index(['organizationId', 'jurisdictionId', 'period'], { unique: true })
@Index(['organizationId', 'status'])
export class TaxFilingPeriod {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ name: 'organization_id', length: 100 })
  organizationId!: string;

  @Column({ name: 'jurisdiction_id', type: 'uuid' })
  jurisdictionId!: string;

  @Column({ length: 7 })
  period!: string;

  @Column({ name: 'due_date', type: Date })
  dueDate!: string;

  @Column({ type: 'varchar', length: 12, default: 'open' })
  status!: FilingStatus;

  @Column({ name: 'taxable_sales', type: 'decimal', precision: 18, scale: 2, default: 0 })
  taxableSales!: number;

  @Column({ name: 'output_tax', type: 'decimal', precision: 18, scale: 2, default: 0 })
  outputTax!: number;

  @Column({ name: 'taxable_purchases', type: 'decimal', precision: 18, scale: 2, default: 0 })
  taxablePurchases!: number;

  @Column({ name: 'input_tax', type: 'decimal', precision: 18, scale: 2, default: 0 })
  inputTax!: number;

  @Column({ name: 'net_payable', type: 'decimal', precision: 18, scale: 2, default: 0 })
  netPayable!: number;

  @Column({ name: 'prepared_at', type: Date, nullable: true })
  preparedAt?: Date | null;

  @Column({ name: 'filed_at', type: Date, nullable: true })
  filedAt?: Date | null;

  @Column({ name: 'paid_at', type: Date, nullable: true })
  paidAt?: Date | null;

  @Column({ type: 'text', nullable: true })
  notes?: string | null;

  @CreateDateColumn({ name: 'created_at' })
  createdAt!: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt!: Date;
}
