import {
  Check,
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
} from 'typeorm';

export const SUPPORT_MESSAGE_AUDIENCE = ['requester', 'internal'] as const;
export type SupportMessageAudience = (typeof SUPPORT_MESSAGE_AUDIENCE)[number];

@Entity('support_ticket_messages')
@Check('CHK_support_msg_audience', "audience IN ('requester','internal')")
@Index('IDX_support_msgs_ticket', ['ticket_id', 'created_at'])
@Index('IDX_support_msgs_org', ['organization_id', 'created_at'])
export class SupportTicketMessage {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @Column('uuid')
  ticket_id: string;

  @Column({ type: 'varchar', length: 20, default: 'requester' })
  audience: SupportMessageAudience;

  @Column({ length: 20, default: 'reply' })
  message_type: string;

  @Column({ type: 'text' })
  body: string;

  @Column('uuid', { nullable: true })
  author_id: string | null;

  @Column({ length: 200, default: '' })
  author_name: string;

  @Column({ type: 'simple-json', default: '[]' })
  attachments: { name: string; url: string }[];

  @Column({ length: 120, default: '' })
  template_used: string;

  @CreateDateColumn()
  created_at: Date;
}