import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  ManyToOne,
  JoinColumn,
  Index,
  CreateDateColumn,
  UpdateDateColumn,
} from 'typeorm';
import { EdiPartner } from './edi-partner.entity';

export const EdiDirection = {
  INBOUND: 'inbound',
  OUTBOUND: 'outbound',
} as const;
export type EdiDirection = (typeof EdiDirection)[keyof typeof EdiDirection];

export const EdiInterchangeStatus = {
  RECEIVED: 'received',
  PROCESSING: 'processing',
  PROCESSED: 'processed',
  FAILED: 'failed',
  ACKNOWLEDGED: 'acknowledged',
} as const;
export type EdiInterchangeStatus = (typeof EdiInterchangeStatus)[keyof typeof EdiInterchangeStatus];

@Entity('edi_interchanges')
@Index(['organizationId', 'direction', 'status'])
@Index(['organizationId', 'controlNumber'])
@Index(['organizationId', 'createdAt'])
export class EdiInterchange {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ name: 'organization_id' })
  organizationId!: string;

  @ManyToOne(() => EdiPartner)
  @JoinColumn({ name: 'partner_id' })
  partner!: EdiPartner;

  @Column({ name: 'partner_id' })
  partnerId!: string;

  @Column({ name: 'direction', length: 10 })
  direction!: EdiDirection;

  @Column({ name: 'protocol', length: 16 })
  protocol!: string;

  @Column({ name: 'control_number', length: 40 })
  controlNumber!: string;

  @Column({ name: 'sender_id', length: 60 })
  senderId!: string;

  @Column({ name: 'receiver_id', length: 60 })
  receiverId!: string;

  @Column({ name: 'sender_qualifier', length: 10 })
  senderQualifier!: string;

  @Column({ name: 'receiver_qualifier', length: 10 })
  receiverQualifier!: string;

  @Column('text', { nullable: true })
  rawPayload?: string | null;

  @Column('simple-json', { nullable: true })
  functionalGroups?: Array<{
    id: string;
    controlNumber: string;
    transactionCount: number;
    status: string;
  }> | null;

  @Column('simple-enum', {
    enum: ['received', 'processing', 'processed', 'failed', 'acknowledged'],
    default: 'received',
  })
  status!: EdiInterchangeStatus;

  @Column({ name: 'received_at', type: Date, nullable: true })
  receivedAt?: Date | null;

  @Column({ name: 'processed_at', type: Date, nullable: true })
  processedAt?: Date | null;

  @Column({ name: 'error_message', type: 'text', nullable: true })
  errorMessage?: string | null;

  @Column({ name: 'ack_sent', default: false })
  ackSent!: boolean;

  @Column({ name: 'created_by' })
  createdBy!: string;

  @CreateDateColumn({ name: 'created_at' })
  createdAt!: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt!: Date;
}
