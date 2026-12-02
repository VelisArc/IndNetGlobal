import {
  Check,
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

export const COMM_CONVERSATION_STATES = [
  'open',
  'pending',
  'escalated',
  'resolved',
  'closed',
] as const;
export type CommConversationState =
  (typeof COMM_CONVERSATION_STATES)[number];

export const COMM_CONVERSATION_TRANSITIONS: Record<
  CommConversationState,
  CommConversationState[]
> = {
  open: ['pending', 'escalated', 'resolved', 'closed'],
  pending: ['open', 'escalated', 'resolved', 'closed'],
  escalated: ['open', 'pending', 'resolved', 'closed'],
  resolved: ['open', 'closed'],
  closed: ['open'],
};

export const COMM_PRIORITIES = ['low', 'normal', 'high', 'urgent'] as const;
export type CommPriority = (typeof COMM_PRIORITIES)[number];

/** A threaded exchange with one contact on one channel. */
@Entity('comm_conversations')
@Check(
  'CHK_comm_conversation_state',
  "state IN ('open','pending','escalated','resolved','closed')",
)
@Check(
  'CHK_comm_conversation_priority',
  "priority IN ('low','normal','high','urgent')",
)
@Check('CHK_comm_conversation_reopened', 'reopened_count >= 0')
@Index('UQ_comm_conversation_number', ['organization_id', 'conversation_number'], {
  unique: true,
})
@Index('IDX_comm_conv_org_state', ['organization_id', 'state', 'created_at'])
@Index('IDX_comm_conv_contact', ['organization_id', 'contact_id'])
@Index('IDX_comm_conv_assignee', ['organization_id', 'assigned_to', 'state'])
export class CommConversation {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @Column({ length: 40 })
  conversation_number: string;

  @Column('uuid')
  channel_id: string;

  @Column({ length: 160, default: '' })
  channel_name: string;

  @Column('uuid')
  contact_id: string;

  @Column({ length: 200, default: '' })
  contact_name: string;

  @Column({ length: 400, default: '' })
  subject: string;

  @Column({ type: 'varchar', length: 20, default: 'open' })
  state: CommConversationState;

  @Column({ type: 'varchar', length: 16, default: 'normal' })
  priority: CommPriority;

  @Column('uuid', { nullable: true })
  assigned_to: string | null;

  @Column({ length: 200, default: '' })
  assigned_to_name: string;

  @Column({ type: 'text', default: '' })
  tags: string;

  @Column({ type: 'integer', default: 0 })
  message_count: number;

  /** First reply timestamp — the fact the SLA is measured against. */
  @Column({ type: Date, nullable: true })
  first_responded_at: Date | null;

  /** Server-computed deadline for the first reply. */
  @Column({ type: Date, nullable: true })
  sla_due_at: Date | null;

  @Column({ type: 'boolean', default: false })
  sla_breached: boolean;

  @Column({ type: Date, nullable: true })
  last_message_at: Date | null;

  @Column({ type: 'integer', default: 0 })
  reopened_count: number;

  @Column({ type: 'text', default: '' })
  resolution_note: string;

  @Column('uuid', { nullable: true })
  created_by: string | null;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}