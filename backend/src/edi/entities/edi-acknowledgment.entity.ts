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

export const EdiAckStatus = {
  ACCEPTED: 'accepted',
  REJECTED: 'rejected',
  PARTIAL: 'partial',
  PENDING: 'pending',
} as const;
export type EdiAckStatus = (typeof EdiAckStatus)[keyof typeof EdiAckStatus];

@Entity('edi_acknowledgments')
@Index(['organizationId', 'interchangeId', 'status'])
@Index(['organizationId', 'ackType'])
export class EdiAcknowledgment {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ name: 'organization_id' })
  organizationId!: string;

  @ManyToOne(() => EdiInterchange)
  @JoinColumn({ name: 'interchange_id' })
  interchange!: EdiInterchange;

  @Column({ name: 'interchange_id' })
  interchangeId!: string;

  @Column({ name: 'ack_type', length: 10 })
  ackType!: '997' | '999' | 'functional';

  @Column({ name: 'ack_control_number', length: 40 })
  ackControlNumber!: string;

  @Column('simple-enum', {
    enum: ['accepted', 'rejected', 'partial', 'pending'],
    default: 'pending',
  })
  status!: EdiAckStatus;

  @Column({ name: 'transaction_accepted_count', default: 0 })
  transactionAcceptedCount!: number;

  @Column({ name: 'transaction_rejected_count', default: 0 })
  transactionRejectedCount!: number;

  @Column('simple-json', { nullable: true })
  errorNotes?: Array<{
    segment: string;
    element: string;
    code: string;
    description: string;
  }> | null;

  @Column('text', { nullable: true })
  rawAckPayload?: string | null;

  @Column({ name: 'sent_at', type: Date, nullable: true })
  sentAt?: Date | null;

  @CreateDateColumn({ name: 'created_at' })
  createdAt!: Date;
}
