import { Column, Entity, Index, PrimaryGeneratedColumn, UpdateDateColumn } from 'typeorm';
import type { OwnedChatAttachment } from '../chat-attachment';

@Entity('chat_message_drafts')
@Index('UQ_chat_draft_owner', ['conversation_id', 'user_id'], { unique: true })
@Index('IDX_chat_draft_user', ['user_id', 'updated_at'])
export class ChatMessageDraft {
  @PrimaryGeneratedColumn('uuid') id: string;
  @Column('uuid') conversation_id: string;
  @Column('uuid') user_id: string;
  @Column('text') content: string;
  @Column({ type: 'simple-json', nullable: true }) attachments: OwnedChatAttachment[] | null;
  @Column('uuid') request_id: string;
  @Column({ type: 'integer', default: 1 }) revision: number;
  @UpdateDateColumn() updated_at: Date;
}
