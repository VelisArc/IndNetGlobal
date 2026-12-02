import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  ManyToOne,
  JoinColumn,
  Index,
  CreateDateColumn,
} from 'typeorm';
import { EdiInterchange } from './edi-interchange.entity';

export const EdiTransactionStatus = {
  PENDING: 'pending',
  MAPPED: 'mapped',
  INTERNAL_CREATED: 'internal_created',
  FAILED: 'failed',
} as const;
export type EdiTransactionStatus = (typeof EdiTransactionStatus)[keyof typeof EdiTransactionStatus];

export const EdiTransactionType = {
  PO: '850',
  INVOICE: '810',
  ASN: '856',
  ACK: '997',
  INVOICE_ACK: '997',
  ORDER_ACK: '855',
  INVENTORY: '846',
  PAYMENT: '820',
} as const;
export type EdiTransactionType = (typeof EdiTransactionType)[keyof typeof EdiTransactionType];

@Entity('edi_transactions')
@Index(['organizationId', 'interchangeId', 'status'])
@Index(['organizationId', 'transactionType'])
@Index(['organizationId', 'createdAt'])
export class EdiTransaction {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ name: 'organization_id' })
  organizationId!: string;

  @ManyToOne(() => EdiInterchange)
  @JoinColumn({ name: 'interchange_id' })
  interchange!: EdiInterchange;

  @Column({ name: 'interchange_id' })
  interchangeId!: string;

  @Column({ name: 'transaction_type', length: 10 })
  transactionType!: EdiTransactionType;

  @Column({ name: 'transaction_control_number', length: 40 })
  transactionControlNumber!: string;

  @Column('text', { nullable: true })
  rawSegmentData?: string | null;

  @Column('simple-json', { nullable: true })
  parsedData?: Record<string, any> | null;

  @Column('simple-enum', {
    enum: ['pending', 'mapped', 'internal_created', 'failed'],
    default: 'pending',
  })
  status!: EdiTransactionStatus;

  @Column({ name: 'internal_document_id', nullable: true })
  internalDocumentId?: string | null;

  @Column({ name: 'internal_document_type', length: 40, nullable: true })
  internalDocumentType?: string | null;

  @Column({ name: 'error_message', type: 'text', nullable: true })
  errorMessage?: string | null;

  @Column({ name: 'mapped_at', type: Date, nullable: true })
  mappedAt?: Date | null;

  @CreateDateColumn({ name: 'created_at' })
  createdAt!: Date;
}
