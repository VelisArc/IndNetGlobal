import {
  Check,
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
} from 'typeorm';

export const SUPPORT_MESSAGE_AUTHOR_TYPES = [
  'customer',
  'agent',
  'system',
] as const;
export type SupportMessageAuthorType =
  (typeof SUPPORT_MESSAGE_AUTHOR_TYPES)[number];

/**
 * A single message in a ticket thread;
 *
 * `is_internal_note` records are agent-only collaboration notes. They are
 * returned to platform callers and hidden from organization members;
 * `author_user_id` is NULL for system-generated entries;
 */
@Entity('support_messages')
@Check(
  'CHK_support_message_author_type',
  "author_type IN ('customer','agent','system')",
)
@Index('IDX_support_messages_ticket_thread', ['ticket_id', 'created_at'])
export class SupportMessage {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column('uuid')
  ticket_id: string;

  @Column()
  organization_id: string;

  @Column('uuid', { nullable: true })
  author_user_id: string | null;

  @Column({ type: 'varchar', length: 20, default: 'customer' })
  author_type: SupportMessageAuthorType;

  @Column({ type: 'text' })
  body: string;

  @Column({ default: false })
  is_internal_note: boolean;

  @CreateDateColumn()
  created_at: Date;
}
