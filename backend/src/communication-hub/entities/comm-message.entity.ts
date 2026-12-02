import {
  Check,
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
} from 'typeorm';

export const COMM_MESSAGE_DIRECTIONS = ['inbound', 'outbound'] as const;
export type CommMessageDirection = (typeof COMM_MESSAGE_DIRECTIONS)[number];

export const COMM_MESSAGE_STATUSES = [
  'queued',
  'sent',
  'delivered',
  'read',
  'failed',
] as const;
export type CommMessageStatus = (typeof COMM_MESSAGE_STATUSES)[number];

export const COMM_MESSAGE_TRANSITIONS: Record<
  CommMessageStatus,
  CommMessageStatus[]
> = {
  queued: ['sent', 'failed'],
  sent: ['delivered', 'read', 'failed'],
  delivered: ['read', 'failed'],
  read: [],
  failed: ['queued'],
};

/** Append-only message log. Nothing is edited or deleted once written. */
@Entity('comm_messages')
@Check(
  'CHK_comm_message_direction',
  "direction IN ('inbound','outbound')",
)
@Check(
  'CHK_comm_message_status',
  "status IN ('queued','sent','delivered','read','failed')",
)
@Check('CHK_comm_message_body', "length(body) > 0")
@Index('IDX_comm_message_conversation', ['organization_id', 'conversation_id', 'created_at'])
export class CommMessage {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @Column('uuid')
  conversation_id: string;

  @Column({ length: 40, default: '' })
  conversation_number: string;

  @Column({ type: 'varchar', length: 16 })
  direction: CommMessageDirection;

  @Column({ type: 'varchar', length: 16, default: 'queued' })
  status: CommMessageStatus;

  /** Outbound: the member who replied. Inbound: the contact's handle. */
  @Column({ length: 200, default: '' })
  author: string;

  @Column('uuid', { nullable: true })
  author_user_id: string | null;

  @Column({ type: 'text' })
  body: string;

  /** Reference to a stored attachment (uploaded file path). */
  @Column({ length: 500, default: '' })
  attachment_path: string;

  @Column({ type: 'integer', default: 0 })
  attachment_count: number;

  @Column({ length: 40, default: '' })
  provider_message_id: string;

  @Column({ type: 'text', default: '' })
  failure_reason: string;

  @Column({ type: 'boolean', default: false })
  is_internal_note: boolean;

  @CreateDateColumn()
  created_at: Date;
}