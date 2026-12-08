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
import { EinvoiceDocument } from './einvoice-document.entity';
export * from './einvoice-document.entity';
export { EinvoiceDocument } from './einvoice-document.entity';

export enum RuleType {
  GST_VALIDATION = 'gst_validation',
  PEPPOL_VALIDATION = 'peppol_validation',
  UBL_VALIDATION = 'ubl_validation',
  BUSINESS_RULE = 'business_rule',
  TAX_CALCULATION = 'tax_calculation',
  FORMAT_VALIDATION = 'format_validation',
}

export enum RuleStatus {
  ACTIVE = 'active',
  INACTIVE = 'inactive',
  DRAFT = 'draft',
}

@Entity('einvoice_compliance_rules')
@Index(['organizationId', 'ruleType'])
@Index(['organizationId', 'status'])
@Index(['ruleId'])
export class EinvoiceComplianceRule {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  @Index()
  organizationId: string;

  @Column()
  @Index()
  ruleId: string;

  @Column()
  name: string;

  @Column({ type: 'text' })
  description: string;

  @Column({ type: 'enum', enum: RuleType })
  @Index()
  ruleType: RuleType;

  @Column({ type: 'enum', enum: RuleStatus, default: RuleStatus.ACTIVE })
  @Index()
  status: RuleStatus;

  @Column({ type: 'jsonb' })
  ruleDefinition: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  parameters: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  errorMessage: Record<string, any>;

  @Column({ type: 'int', default: 0 })
  priority: number;

  @Column({ type: 'boolean', default: true })
  isMandatory: boolean;

  @Column({ type: 'text', nullable: true })
  applicableFormats: string;

  @Column({ type: 'text', nullable: true })
  applicableInvoiceTypes: string;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;

  @Column({ nullable: true })
  updatedById: string;
}

@Entity('einvoice_validation_results')
@Index(['organizationId', 'isValid'])
@Index(['documentId'])
@Index(['validationId'])
@Index(['createdAt'])
export class EinvoiceValidationResult {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  @Index()
  organizationId: string;

  @Column({ type: 'uuid' })
  @Index()
  documentId: string;

  @ManyToOne(() => EinvoiceDocument)
  @JoinColumn({ name: 'documentId' })
  document: EinvoiceDocument;

  @Column()
  @Index()
  validationId: string;

  @Column()
  ruleId: string;

  @Column()
  ruleName: string;

  @Column({ type: 'boolean' })
  @Index()
  isValid: boolean;

  @Column({ type: 'text', nullable: true })
  errorCode: string;

  @Column({ type: 'text', nullable: true })
  errorMessage: string;

  @Column({ type: 'jsonb', nullable: true })
  errorDetails: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  validationMetadata: Record<string, any>;

  @CreateDateColumn()
  createdAt: Date;
}

@Entity('einvoice_transmissions')
@Index(['organizationId', 'transmissionStatus'])
@Index(['documentId'])
@Index(['transmissionId'])
@Index(['createdAt'])
export class EinvoiceTransmission {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  @Index()
  organizationId: string;

  @Column({ type: 'uuid' })
  @Index()
  documentId: string;

  @ManyToOne(() => EinvoiceDocument)
  @JoinColumn({ name: 'documentId' })
  document: EinvoiceDocument;

  @Column()
  @Index()
  transmissionId: string;

  @Column()
  channel: string;

  @Column({ type: 'text', nullable: true })
  endpoint: string;

  @Column({ type: 'text', nullable: true })
  format: string;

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

  @Column({ type: 'text', nullable: true })
  errorCode: string;

  @Column({ type: 'text', nullable: true })
  errorMessage: string;

  @Column({ type: 'int', default: 0 })
  retryCount: number;

  @Column({ type: 'int', default: 0 })
  maxRetries: number;

  @Column({ nullable: true })
  sentAt: Date;

  @Column({ nullable: true })
  deliveredAt: Date;

  @Column({ nullable: true })
  acknowledgedAt: Date;

  @Column({ nullable: true })
  failedAt: Date;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}
