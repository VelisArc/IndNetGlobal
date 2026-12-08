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
import { Organization } from '../../iam/entities/organization.entity';
import { User } from '../../iam/entities/user.entity';
import { EinvoiceValidationResult, EinvoiceTransmission } from './index';

export enum InvoiceType {
  INVOICE = 'invoice',
  CREDIT_NOTE = 'credit_note',
  DEBIT_NOTE = 'debit_note',
  PROFORMA = 'proforma',
  SELF_BILLED = 'self_billed',
}

export enum InvoiceFormat {
  PEPPOL_BIS = 'peppol_bis',
  PEPPOL_BILLING = 'peppol_billing',
  GST_INV_01 = 'gst_inv_01',
  GST_INV_02 = 'gst_inv_02',
  UBL_2_1 = 'ubl_2_1',
  EDIFACT = 'edifact',
  CUSTOM_XML = 'custom_xml',
  JSON = 'json',
}

export enum ComplianceStatus {
  DRAFT = 'draft',
  PENDING_VALIDATION = 'pending_validation',
  VALID = 'valid',
  INVALID = 'invalid',
  WARNING = 'warning',
  TRANSMITTED = 'transmitted',
  ACKNOWLEDGED = 'acknowledged',
  REJECTED = 'rejected',
  ERROR = 'error',
}

export enum TransmissionStatus {
  PENDING = 'pending',
  QUEUED = 'queued',
  SENT = 'sent',
  DELIVERED = 'delivered',
  ACKNOWLEDGED = 'acknowledged',
  FAILED = 'failed',
  REJECTED = 'rejected',
}

export enum ValidationLevel {
  BASIC = 'basic',
  STANDARD = 'standard',
  STRICT = 'strict',
  SCHEMA_ONLY = 'schema_only',
  FULL = 'full',
}

@Entity('einvoice_documents')
@Index(['organizationId', 'complianceStatus'])
@Index(['organizationId', 'invoiceType'])
@Index(['organizationId', 'invoiceNumber'])
@Index(['organizationId', 'createdAt'])
@Index(['invoiceId'])
@Index(['einvoiceId'])
export class EinvoiceDocument {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  @Index()
  organizationId: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organizationId' })
  organization: Organization;

  @Column({ type: 'uuid', nullable: true })
  @Index()
  createdById: string;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'createdById' })
  createdBy: User;

  @Column()
  @Index()
  invoiceId: string;

  @Column()
  @Index()
  einvoiceId: string;

  @Column()
  invoiceNumber: string;

  @Column({ type: 'enum', enum: InvoiceType })
  @Index()
  invoiceType: InvoiceType;

  @Column({ type: 'enum', enum: InvoiceFormat })
  invoiceFormat: InvoiceFormat;

  @Column({ type: 'enum', enum: ComplianceStatus, default: ComplianceStatus.DRAFT })
  @Index()
  complianceStatus: ComplianceStatus;

  @Column()
  invoiceDate: Date;

  @Column({ nullable: true })
  dueDate: Date;

  @Column({ type: 'text', nullable: true })
  purchaseOrderNumber: string;

  @Column({ type: 'text', nullable: true })
  salesOrderNumber: string;

  @Column({ type: 'jsonb' })
  supplier: Record<string, any>;

  @Column({ type: 'jsonb' })
  customer: Record<string, any>;

  @Column({ type: 'jsonb' })
  items: Record<string, any>[];

  @Column({ type: 'decimal', precision: 15, scale: 2 })
  subtotal: number;

  @Column({ type: 'decimal', precision: 15, scale: 2, nullable: true })
  taxAmount: number;

  @Column({ type: 'decimal', precision: 15, scale: 2 })
  totalAmount: number;

  @Column({ type: 'text', default: 'INR' })
  currency: string;

  @Column({ type: 'text', nullable: true })
  gstin: string;

  @Column({ type: 'text', nullable: true })
  pan: string;

  @Column({ type: 'text', nullable: true })
  hsnCode: string;

  @Column({ type: 'text', nullable: true })
  sacCode: string;

  @Column({ type: 'jsonb', nullable: true })
  taxBreakdown: Record<string, any>;

  @Column({ type: 'text', nullable: true })
  placeOfSupply: string;

  @Column({ type: 'jsonb', nullable: true })
  complianceMetadata: Record<string, any>;

  @Column({ type: 'text', nullable: true })
  irn: string;

  @Column({ type: 'text', nullable: true })
  ackNumber: string;

  @Column({ type: 'text', nullable: true })
  qrCode: string;

  @Column({ type: 'text', nullable: true })
  signedXml: string;

  @Column({ type: 'text', nullable: true })
  portalResponse: string;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;

  @Column({ nullable: true })
  updatedById: string;

  @OneToMany(() => EinvoiceValidationResult, (v) => v.document)
  validationResults: EinvoiceValidationResult[];

  @OneToMany(() => EinvoiceTransmission, (t) => t.document)
  transmissions: EinvoiceTransmission[];

  @Column({ name: 'sent_at', type: 'jsonb', nullable: true })
  sentAt: any;
}
