import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

export type FreightMode = 'ftl' | 'ltl' | 'parcel' | 'ocean' | 'air' | 'rail';
export type RateCardStatus = 'active' | 'inactive';
export type InvoiceStatus =
  | 'pending'
  | 'audited'
  | 'approved'
  | 'disputed'
  | 'paid'
  | 'rejected';
export type FindingType =
  | 'rate_mismatch'
  | 'duplicate'
  | 'accessorial'
  | 'weight'
  | 'fuel'
  | 'tolerance';
export type FindingSeverity = 'info' | 'low' | 'medium' | 'high';
export type FindingStatus = 'open' | 'accepted' | 'waived' | 'resolved';
export type PaymentRunStatus = 'draft' | 'posted' | 'paid';

/**
 * A contracted carrier rate for a lane/mode. Expected freight cost is always
 * derived from a governed rate card, never from the carrier's billed figure.
 */
@Entity('freight_rate_cards')
@Index(['organizationId'])
@Index(['organizationId', 'carrier'])
@Index(['organizationId', 'status'])
export class FreightRateCard {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ name: 'organization_id', length: 100 })
  organizationId!: string;

  @Column({ length: 200 })
  carrier!: string;

  @Column({ length: 120, nullable: true })
  origin?: string | null;

  @Column({ length: 120, nullable: true })
  destination?: string | null;

  @Column({ type: 'varchar', length: 10, default: 'ltl' })
  mode!: FreightMode;

  @Column({ type: 'decimal', name: 'base_rate', precision: 14, scale: 2, default: 0 })
  baseRate!: number;

  @Column({ type: 'decimal', name: 'per_kg_rate', precision: 10, scale: 4, default: 0 })
  perKgRate!: number;

  @Column({ type: 'decimal', name: 'min_charge', precision: 14, scale: 2, default: 0 })
  minCharge!: number;

  @Column({ type: 'decimal', name: 'fuel_surcharge_pct', precision: 6, scale: 2, default: 0 })
  fuelSurchargePct!: number;

  @Column({ length: 10, default: 'USD' })
  currency!: string;

  @Column({ name: 'effective_from', type: Date, nullable: true })
  effectiveFrom?: string | null;

  @Column({ name: 'effective_to', type: Date, nullable: true })
  effectiveTo?: string | null;

  @Column({ type: 'varchar', length: 20, default: 'active' })
  status!: RateCardStatus;

  @CreateDateColumn({ name: 'created_at' })
  createdAt!: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt!: Date;
}

/** A carrier freight invoice awaiting audit, approval and payment. */
@Entity('freight_audit_invoices')
@Index(['organizationId'])
@Index(['organizationId', 'carrier'])
@Index(['organizationId', 'status'])
@Index(['organizationId', 'invoiceNumber'], { unique: true })
export class FreightAuditInvoice {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ name: 'organization_id', length: 100 })
  organizationId!: string;

  @Column({ length: 200 })
  carrier!: string;

  @Column({ name: 'invoice_number', length: 60 })
  invoiceNumber!: string;

  @Column({ name: 'shipment_ref', length: 80, nullable: true })
  shipmentRef?: string | null;

  @Column({ length: 120, nullable: true })
  origin?: string | null;

  @Column({ length: 120, nullable: true })
  destination?: string | null;

  @Column({ type: 'varchar', length: 10, default: 'ltl' })
  mode!: FreightMode;

  @Column({ type: 'decimal', name: 'weight_kg', precision: 12, scale: 2, default: 0 })
  weightKg!: number;

  @Column({ type: 'decimal', name: 'billed_amount', precision: 14, scale: 2, default: 0 })
  billedAmount!: number;

  @Column({ type: 'decimal', name: 'fuel_surcharge', precision: 14, scale: 2, default: 0 })
  fuelSurcharge!: number;

  @Column({ type: 'decimal', name: 'accessorials_total', precision: 14, scale: 2, default: 0 })
  accessorialsTotal!: number;

  @Column({ type: 'decimal', name: 'expected_amount', precision: 14, scale: 2, nullable: true })
  expectedAmount?: number | null;

  @Column({ type: 'decimal', name: 'variance_amount', precision: 14, scale: 2, nullable: true })
  varianceAmount?: number | null;

  @Column({ name: 'invoice_date', type: Date, nullable: true })
  invoiceDate?: string | null;

  @Column({ type: 'varchar', length: 20, default: 'pending' })
  status!: InvoiceStatus;

  @Column({ name: 'payment_run_id', type: 'uuid', nullable: true })
  paymentRunId?: string | null;

  @Column({ type: 'text', nullable: true })
  notes?: string | null;

  @CreateDateColumn({ name: 'created_at' })
  createdAt!: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt!: Date;
}

/** A single audit exception raised against an invoice. */
@Entity('freight_audit_findings')
@Index(['organizationId'])
@Index(['organizationId', 'invoiceId'])
@Index(['organizationId', 'status'])
export class FreightAuditFinding {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ name: 'organization_id', length: 100 })
  organizationId!: string;

  @Column({ name: 'invoice_id', type: 'uuid' })
  invoiceId!: string;

  @Column({ type: 'varchar', length: 20 })
  type!: FindingType;

  @Column({ type: 'varchar', length: 10, default: 'medium' })
  severity!: FindingSeverity;

  @Column({ type: 'decimal', name: 'expected_amount', precision: 14, scale: 2, default: 0 })
  expectedAmount!: number;

  @Column({ type: 'decimal', name: 'billed_amount', precision: 14, scale: 2, default: 0 })
  billedAmount!: number;

  @Column({ type: 'decimal', name: 'variance_amount', precision: 14, scale: 2, default: 0 })
  varianceAmount!: number;

  @Column({ type: 'varchar', length: 20, default: 'open' })
  status!: FindingStatus;

  @Column({ type: 'text', nullable: true })
  detail?: string | null;

  @CreateDateColumn({ name: 'created_at' })
  createdAt!: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt!: Date;
}

/** A consolidated payment run over approved invoices. */
@Entity('freight_payment_runs')
@Index(['organizationId'])
@Index(['organizationId', 'status'])
export class FreightPaymentRun {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ name: 'organization_id', length: 100 })
  organizationId!: string;

  @Column({ name: 'run_number', length: 60 })
  runNumber!: string;

  @Column({ type: 'int', name: 'invoice_count', default: 0 })
  invoiceCount!: number;

  @Column({ type: 'decimal', name: 'total_amount', precision: 16, scale: 2, default: 0 })
  totalAmount!: number;

  @Column({ type: 'varchar', length: 20, default: 'draft' })
  status!: PaymentRunStatus;

  @Column({ name: 'posted_on', type: Date, nullable: true })
  postedOn?: string | null;

  @Column({ name: 'actor_id', length: 100, nullable: true })
  actorId?: string | null;

  @CreateDateColumn({ name: 'created_at' })
  createdAt!: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt!: Date;
}

/** Append-only timeline shared by invoices, findings and payment runs. */
@Entity('freight_events')
@Index(['organizationId'])
@Index(['organizationId', 'entityType', 'entityId'])
export class FreightEvent {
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
