import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  ManyToOne,
  JoinColumn,
  OneToMany,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
} from 'typeorm';
import { Organization } from '../../iam/entities/organization.entity';
import { User } from '../../iam/entities/user.entity';

@Entity('chat_conversations')
@Index(['organization_id'])
@Index(['created_at'])
@Index(['type'])
@Index('UQ_chat_direct_pair', ['direct_pair_key'], { unique: true })
export class Conversation {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ length: 50 })
  type: string; // direct, group, project, supplier, rfq_thread, order_thread

  @Column({ length: 100, nullable: true, select: false })
  direct_pair_key: string | null;

  @Column({ length: 300, nullable: true })
  name: string;

  @Column({ nullable: true })
  organization_id: string;

  @Column({ nullable: true })
  created_by: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ default: true })
  is_active: boolean;

  @Column({ type: 'simple-json', nullable: true })
  metadata: Record<string, any>;

  @Column({ default: false })
  is_archived: boolean;

  @Column({ default: false })
  is_pinned: boolean;

  @Column({ nullable: true })
  mute_until: Date;

  @Column({ nullable: true })
  avatar_url: string;

  @Column({ type: 'simple-json', nullable: true })
  settings: Record<string, any>;

  @Column({ type: 'simple-json', nullable: true })
  pinned_messages: Array<{
    message_id: string;
    pinned_by: string;
    pinned_at: Date;
  }>;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @OneToMany(() => Message, (msg) => msg.conversation)
  messages: Message[];

  @OneToMany(
    () => ConversationParticipant,
    (participant) => participant.conversation,
  )
  participants: ConversationParticipant[];

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}

@Entity('chat_messages')
@Index(['conversation_id'])
@Index(['created_at'])
@Index('IDX_chat_message_cursor', ['conversation_id', 'created_at', 'id'])
@Index('UQ_chat_message_client_request', ['conversation_id', 'sender_id', 'client_request_id'], { unique: true })
export class Message {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  conversation_id: string;

  @Column()
  sender_id: string;

  @Column({ type: 'uuid', nullable: true })
  client_request_id?: string | null;

  @Column({ length: 64, nullable: true, select: false })
  request_hash?: string | null;

  @Column({ type: 'text' })
  content: string;

  @Column({ length: 20, default: 'text' })
  message_type: string; // text, image, file, system, voice

  @Column({ nullable: true, type: 'simple-json' })
  attachments: any[];

  @Column({ nullable: true, type: 'simple-json' })
  reactions: any[];

  @Column({ default: false })
  is_edited: boolean;

  @Column({ default: false })
  is_deleted: boolean;

  @Column({ nullable: true })
  deleted_at: Date;

  @ManyToOne(() => Conversation, (conv) => conv.messages)
  @JoinColumn({ name: 'conversation_id' })
  conversation: Conversation;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}

@Entity('chat_participants')
@Index(['conversation_id', 'user_id'], { unique: true })
@Index(['conversation_id'])
@Index(['user_id'])
export class ConversationParticipant {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  conversation_id: string;

  @Column()
  user_id: string;

  @Column({ length: 20, default: 'member' })
  role: string; // admin, moderator, member

  @Column({ default: true })
  is_active: boolean;

  @Column({ default: false })
  is_muted: boolean;

  // Per-member conversation preferences. These are deliberately stored on the
  // participant row: archiving, pinning or muting a thread must not change it
  // for everyone else in a group conversation.
  @Column({ default: false })
  is_archived: boolean;

  @Column({ default: false })
  is_pinned: boolean;

  @Column({ nullable: true })
  mute_until: Date;

  @Column({ nullable: true })
  last_read_at: Date;

  @Column('uuid', { nullable: true })
  last_read_message_id?: string | null;

  @Column({ nullable: true })
  last_typing_at: Date;

  @ManyToOne(() => Conversation, (conversation) => conversation.participants)
  @JoinColumn({ name: 'conversation_id' })
  conversation: Conversation;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'user_id' })
  user: User;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}

@Entity('chat_reports')
@Index(['status'])
@Index(['created_at'])
@Index(['reporter_user_id'])
@Index(['reporter_org_id'])
@Index(['reported_org_id'])
@Index(['conversation_id'])
export class ChatReport {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ nullable: true })
  reporter_user_id: string;

  @Column({ nullable: true })
  reporter_org_id: string;

  @Column({ nullable: true })
  reported_org_id: string;

  @Column({ nullable: true })
  reported_user_id: string;

  @Column({ nullable: true })
  conversation_id: string;

  @Column({ nullable: true })
  message_id: string;

  @Column({ length: 80 })
  reason: string;

  @Column({ type: 'text', nullable: true })
  details: string;

  @Column({ length: 30, default: 'pending' })
  status: string;

  @Column({ type: 'text', nullable: true })
  notes: string;

  @Column({ nullable: true })
  reviewed_by: string;

  @Column({ nullable: true })
  reviewed_at: Date;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}

@Entity('chat_notifications')
@Index(['user_id'])
@Index(['created_at'])
export class ChatNotification {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  user_id: string;

  @Column({ length: 100 })
  type: string;

  @Column({ length: 300 })
  title: string;

  @Column({ type: 'text' })
  body: string;

  @Column({ length: 50, default: 'normal' })
  priority: string;

  @Column({ default: false })
  is_read: boolean;

  @Column({ type: 'simple-json', nullable: true })
  action_data: Record<string, any>;

  @Column({ nullable: true })
  read_at: Date;

  @CreateDateColumn()
  created_at: Date;
}
