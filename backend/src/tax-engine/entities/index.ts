import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

export type SupplyType = 'intrastate' | 'interstate' | 'export' | 'import';
export type ChargeBasis = 'forward' | 'reverse';
export type DocumentStatus = 'draft' | 'finalized' | 'voided';

/** A configured tax rate effective over a date window within a jurisdiction. */
@Entity('tax_rates')
@Index(['organizationId'])
@Index(['organizationId', 'code'])
@Index(['organizationId', 'jurisdiction'])
export class TaxRate {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ name: 'organization_id', length: 100 })
  organizationId!: string;

  @Column({ length: 40 })
  code!: string;

  @Column({ length: 200 })
  name!: string;

  @Column({ length: 40 })
  jurisdiction!: string;

  @Column({ type: 'varchar', length: 20, default: 'gst' })
  category!: string;

  @Column({ name: 'rate_pct', type: 'decimal', precision: 7, scale: 4 })
  ratePct!: number;

  @Column({ name: 'effective_from', type: Date })
  effectiveFrom!: string;

  @Column({ name: 'effective_to', type: Date, nullable: true })
  effectiveTo?: string | null;

  @Column({ default: true })
  active!: boolean;

  @Column({ type: 'text', nullable: true })
  notes?: string | null;

  @CreateDateColumn({ name: 'created_at' })
  createdAt!: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt!: Date;
}

/** A saved tax determination for a document, with reconcilable totals. */
@Entity('tax_documents')
@Index(['organizationId'])
@Index(['organizationId', 'reference'], { unique: true })
@Index(['organizationId', 'status'])
export class TaxDocument {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ name: 'organization_id', length: 100 })
  organizationId!: string;

  @Column({ length: 60 })
  reference!: string;

  @Column({ type: 'varchar', length: 20, default: 'gst' })
  category!: string;

  @Column({ name: 'supplier_region', length: 40 })
  supplierRegion!: string;

  @Column({ name: 'recipient_region', length: 40 })
  recipientRegion!: string;

  @Column({ type: 'varchar', length: 20 })
  supplyType!: SupplyType;

  @Column({ type: 'varchar', length: 20, default: 'forward' })
  chargeBasis!: ChargeBasis;

  @Column({ name: 'document_date', type: Date })
  documentDate!: string;

  @Column({ name: 'currency', length: 10, default: 'INR' })
  currency!: string;

  @Column({ name: 'taxable_amount', type: 'decimal', precision: 18, scale: 2, default: 0 })
  taxableAmount!: number;

  @Column({ name: 'exempt_amount', type: 'decimal', precision: 18, scale: 2, default: 0 })
  exemptAmount!: number;

  @Column({ name: 'central_tax', type: 'decimal', precision: 18, scale: 2, default: 0 })
  centralTax!: number;

  @Column({ name: 'state_tax', type: 'decimal', precision: 18, scale: 2, default: 0 })
  stateTax!: number;

  @Column({ name: 'integrated_tax', type: 'decimal', precision: 18, scale: 2, default: 0 })
  integratedTax!: number;

  @Column({ name: 'total_tax', type: 'decimal', precision: 18, scale: 2, default: 0 })
  totalTax!: number;

  @Column({ name: 'grand_total', type: 'decimal', precision: 18, scale: 2, default: 0 })
  grandTotal!: number;

  @Column({ type: 'varchar', length: 20, default: 'draft' })
  status!: DocumentStatus;

  @Column({ name: 'finalized_at', type: Date, nullable: true })
  finalizedAt?: Date | null;

  @Column({ type: 'text', nullable: true })
  notes?: string | null;

  @CreateDateColumn({ name: 'created_at' })
  createdAt!: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt!: Date;
}

/** One taxed line within a document. */
@Entity('tax_document_lines')
@Index(['organizationId'])
@Index(['organizationId', 'documentId'])
export class TaxDocumentLine {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ name: 'organization_id', length: 100 })
  organizationId!: string;

  @Column({ name: 'document_id', type: 'uuid' })
  documentId!: string;

  @Column({ name: 'line_no' })
  lineNo!: number;

  @Column({ length: 200 })
  description!: string;

  @Column({ name: 'taxable_amount', type: 'decimal', precision: 18, scale: 2 })
  taxableAmount!: number;

  @Column({ name: 'rate_pct', type: 'decimal', precision: 7, scale: 4 })
  ratePct!: number;

  @Column({ name: 'exempt_amount', type: 'decimal', precision: 18, scale: 2, default: 0 })
  exemptAmount!: number;

  @Column({ name: 'effective_taxable', type: 'decimal', precision: 18, scale: 2, default: 0 })
  effectiveTaxable!: number;

  @Column({ name: 'tax_amount', type: 'decimal', precision: 18, scale: 2, default: 0 })
  taxAmount!: number;

  @Column({ name: 'central_tax', type: 'decimal', precision: 18, scale: 2, default: 0 })
  centralTax!: number;

  @Column({ name: 'state_tax', type: 'decimal', precision: 18, scale: 2, default: 0 })
  stateTax!: number;

  @Column({ name: 'integrated_tax', type: 'decimal', precision: 18, scale: 2, default: 0 })
  integratedTax!: number;

  @Column({ type: 'varchar', length: 20, default: 'forward' })
  chargeBasis!: ChargeBasis;

  @CreateDateColumn({ name: 'created_at' })
  createdAt!: Date;
}

/** A reusable exemption profile for a customer or product category. */
@Entity('tax_exemptions')
@Index(['organizationId'])
@Index(['organizationId', 'customerRef'])
export class TaxExemption {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ name: 'organization_id', length: 100 })
  organizationId!: string;

  @Column({ length: 60 })
  code!: string;

  @Column({ name: 'customer_ref', length: 120 })
  customerRef!: string;

  @Column({ length: 40, default: 'all' })
  jurisdiction!: string;

  @Column({ name: 'exemption_pct', type: 'decimal', precision: 7, scale: 4, default: 100 })
  exemptionPct!: number;

  @Column({ length: 200 })
  reason!: string;

  @Column({ name: 'valid_from', type: Date })
  validFrom!: string;

  @Column({ name: 'valid_to', type: Date, nullable: true })
  validTo?: string | null;

  @Column({ default: true })
  active!: boolean;

  @CreateDateColumn({ name: 'created_at' })
  createdAt!: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt!: Date;
}

/** Append-only determination timeline. */
@Entity('tax_events')
@Index(['organizationId'])
@Index(['organizationId', 'documentId'])
export class TaxEvent {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ name: 'organization_id', length: 100 })
  organizationId!: string;

  @Column({ name: 'document_id', type: 'uuid' })
  documentId!: string;

  @Column({ length: 80 })
  action!: string;

  @Column({ type: 'text', nullable: true })
  detail?: string | null;

  @Column({ name: 'actor_id', length: 100, nullable: true })
  actorId?: string | null;

  @CreateDateColumn({ name: 'created_at' })
  createdAt!: Date;
}
