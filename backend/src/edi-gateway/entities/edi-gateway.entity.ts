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

export enum EdiStandard {
  X12 = 'x12',
  EDIFACT = 'edifact',
  TRADACOMS = 'tradacoms',
  ODETTE = 'odette',
}

export enum EdiTransactionType {
  PURCHASE_ORDER = 'purchase_order',          // X12 850 / EDIFACT ORDERS
  INVOICE = 'invoice',                        // X12 810 / EDIFACT INVOIC
  ADVANCE_SHIPPING_NOTICE = 'asn',            // X12 856 / EDIFACT DESADV
  FUNCTIONAL_ACKNOWLEDGMENT = 'functional_ack', // X12 997 / EDIFACT CONTRL
  PAYMENT_ORDER = 'payment_order',            // X12 820 / EDIFACT PAYORD
  REMITTANCE_ADVICE = 'remittance_advice',    // X12 820 / EDIFACT REMADV
  INVENTORY_QUERY = 'inventory_query',        // X12 846 / EDIFACT INVRPT
  SHIPPING_SCHEDULE = 'shipping_schedule',    // X12 862 / EDIFACT DELINS
  CUSTOM = 'custom',
}

export enum EdiTransactionDirection {
  INBOUND = 'inbound',
  OUTBOUND = 'outbound',
}

export enum EdiTransactionStatus {
  RECEIVED = 'received',
  PARSED = 'parsed',
  VALIDATED = 'validated',
  ACCEPTED = 'accepted',
  REJECTED = 'rejected',
  PENDING_ACK = 'pending_ack',
  ACKED = 'acked',
  ERROR = 'error',
  TRANSMITTED = 'transmitted',
  FAILED = 'failed',
}

export enum EdiMessageStatus {
  PENDING = 'pending',
  SENT = 'sent',
  DELIVERED = 'delivered',
  FAILED = 'failed',
  RETRYING = 'retrying',
}

@Entity('edi_trading_partners')
@Index(['organization_id', 'partner_code'], { unique: true })
@Index(['organization_id', 'is_active'])
@Index(['organization_id', 'standard'])
export class EdiTradingPartner {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organization_id: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ length: 100 })
  partner_code: string;

  @Column({ length: 200 })
  partner_name: string;

  @Column({ type: 'simple-enum', enum: EdiStandard })
  standard: EdiStandard;

  @Column({ length: 50, nullable: true })
  sender_id: string;        // Our ID as seen by partner

  @Column({ length: 50, nullable: true })
  receiver_id: string;      // Partner's ID as seen by us

  @Column({ type: 'simple-json', nullable: true })
  x12: Record<string, any>; // { senderId, receiverId, version, functionalGroup, ... }

  @Column({ type: 'simple-json', nullable: true })
  edifact: Record<string, any>; // { sender, receiver, interchangeRef, version, ... }

  @Column({ type: 'simple-json', nullable: true })
  communication: Record<string, any>; // { transport: 'AS2'|'SFTP'|'FTP'|'VAN', endpoint, credentialsRef }

  @Column({ type: 'simple-json', nullable: true })
  supported_transaction_types: EdiTransactionType[];

  @Column({ type: 'boolean', default: true })
  is_active: boolean;

  @Column({ type: 'boolean', default: false })
  is_primary: boolean;

  @Column({ type: 'simple-json', nullable: true })
  metadata: Record<string, any>;

  @Column({ type: 'uuid', nullable: true })
  created_by: string;

  @ManyToOne(() => User, { nullable: true })
  @JoinColumn({ name: 'created_by' })
  creator: User;

  @CreateDateColumn({ type: Date })
  created_at: Date;

  @UpdateDateColumn({ type: Date })
  updated_at: Date;

  @OneToMany(() => EdiTransaction, (t) => t.partner)
  transactions: EdiTransaction[];

  @OneToMany(() => EdiMessage, (m) => m.partner)
  messages: EdiMessage[];
}

@Entity('edi_transactions')
@Index(['organization_id', 'status'])
@Index(['organization_id', 'transaction_type'])
@Index(['organization_id', 'direction'])
@Index(['organization_id', 'partner_id'])
@Index(['control_number'])
@Index(['organization_id', 'created_at'])
export class EdiTransaction {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organization_id: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ type: 'uuid', nullable: true })
  partner_id: string;

  @ManyToOne(() => EdiTradingPartner, { nullable: true })
  @JoinColumn({ name: 'partner_id' })
  partner: EdiTradingPartner;

  @Column({ type: 'simple-enum', enum: EdiStandard })
  standard: EdiStandard;

  @Column({ type: 'simple-enum', enum: EdiTransactionType })
  transaction_type: EdiTransactionType;

  @Column({ type: 'simple-enum', enum: EdiTransactionDirection })
  direction: EdiTransactionDirection;

  @Column({ type: 'simple-enum', enum: EdiTransactionStatus, default: EdiTransactionStatus.RECEIVED })
  status: EdiTransactionStatus;

  @Column({ length: 100, nullable: true })
  control_number: string; // X12 ISA/IEA or EDIFACT UNB/UNZ control number

  @Column({ length: 100, nullable: true })
  functional_group_id: string; // X12 GS/GE or EDIFAct UNG/UNE

  @Column({ length: 100, nullable: true })
  transaction_set_id: string; // X12 ST/SE or EDIFACT UNH/UNT

  @Column({ type: 'text', nullable: true })
  raw_payload: string; // Raw EDI content received/sent

  @Column({ type: 'simple-json', nullable: true })
  parsed_payload: Record<string, any>; // Normalized JSON representation

  @Column({ type: 'simple-json', nullable: true })
  validation_errors: Array<{ field: string; code: string; message: string; segment?: string }>;

  @Column({ type: 'simple-json', nullable: true })
  business_data: Record<string, any>; // Extracted business fields (PO number, amounts, dates)

  @Column({ type: 'uuid', nullable: true })
  related_po_id: string; // Linked purchase order

  @Column({ type: 'uuid', nullable: true })
  related_invoice_id: string; // Linked invoice

  @Column({ type: 'uuid', nullable: true })
  related_asn_id: string; // Linked ASN

  @Column({ type: 'uuid', nullable: true })
  acknowledgment_id: string; // Linked functional acknowledgment

  @Column({ type: 'text', nullable: true })
  error_message: string;

  @Column({ type: 'int', default: 0 })
  retry_count: number;

  @Column({ type: Date, nullable: true })
  processed_at: Date;

  @Column({ type: 'uuid', nullable: true })
  processed_by: string;

  @Column({ type: 'simple-json', nullable: true })
  metadata: Record<string, any>;

  @CreateDateColumn({ type: Date })
  created_at: Date;

  @UpdateDateColumn({ type: Date })
  updated_at: Date;

  @OneToMany(() => EdiAcknowledgment, (a) => a.transaction)
  acknowledgments: EdiAcknowledgment[];
}

@Entity('edi_acknowledgments')
@Index(['organization_id', 'status'])
@Index(['transaction_id'])
@Index(['organization_id', 'created_at'])
export class EdiAcknowledgment {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organization_id: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ type: 'uuid' })
  transaction_id: string;

  @ManyToOne(() => EdiTransaction)
  @JoinColumn({ name: 'transaction_id' })
  transaction: EdiTransaction;

  @Column({ length: 20, nullable: true })
  ack_code: string; // X12 AK901 (A/E/R), EDIFACT UCM

  @Column({ type: 'text', nullable: true })
  ack_description: string;

  @Column({ type: 'simple-enum', enum: ['accepted', 'accepted_with_errors', 'rejected', 'pending'], default: 'pending' })
  status: string;

  @Column({ type: 'simple-json', nullable: true })
  rejected_segments: Array<{ segment: string; position: number; code: string; message: string }>;

  @Column({ type: 'text', nullable: true })
  raw_ack: string; // Generated ACK EDI content

  @Column({ type: 'simple-json', nullable: true })
  metadata: Record<string, any>;

  @CreateDateColumn({ type: Date })
  created_at: Date;

  @UpdateDateColumn({ type: Date })
  updated_at: Date;
}

@Entity('edi_messages')
@Index(['organization_id', 'status'])
@Index(['organization_id', 'partner_id'])
@Index(['organization_id', 'created_at'])
export class EdiMessage {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organization_id: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ type: 'uuid', nullable: true })
  partner_id: string;

  @ManyToOne(() => EdiTradingPartner, { nullable: true })
  @JoinColumn({ name: 'partner_id' })
  partner: EdiTradingPartner;

  @Column({ type: 'simple-enum', enum: EdiStandard })
  standard: EdiStandard;

  @Column({ length: 100, nullable: true })
  message_reference: string;

  @Column({ type: 'text' })
  content: string; // EDI message content

  @Column({ type: 'simple-enum', enum: EdiMessageStatus, default: EdiMessageStatus.PENDING })
  status: EdiMessageStatus;

  @Column({ type: 'text', nullable: true })
  error_message: string;

  @Column({ type: 'int', default: 0 })
  retry_count: number;

  @Column({ type: Date, nullable: true })
  sent_at: Date;

  @Column({ type: Date, nullable: true })
  delivered_at: Date;

  @Column({ type: 'simple-json', nullable: true })
  transport_details: Record<string, any>; // { transport, endpoint, messageId, timestamp }

  @Column({ type: 'simple-json', nullable: true })
  metadata: Record<string, any>;

  @CreateDateColumn({ type: Date })
  created_at: Date;

  @UpdateDateColumn({ type: Date })
  updated_at: Date;
}
