import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  ManyToOne,
  JoinColumn,
  Index,
} from 'typeorm';
import { CollaborationThread } from './collaboration-thread.entity';
import { User } from '../../iam/entities/user.entity';

@Entity('collaboration_messages')
@Index(['thread_id', 'created_at'])
@Index(['thread_id', 'sender_id'])
export class CollaborationMessage {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  thread_id: string;

  @ManyToOne(() => CollaborationThread, (thread) => thread.messages, {
    onDelete: 'CASCADE',
  })
  @JoinColumn({ name: 'thread_id' })
  thread: CollaborationThread;

  @Column({ type: 'uuid' })
  sender_id: string;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'sender_id' })
  sender: User;

  @Column({ type: 'text' })
  content: string;

  @Column({ length: 50, default: 'text' })
  message_type: string; // 'text', 'file', 'system', 'mention', 'action'

  @Column({ type: 'simple-json', default: '[]' })
  attachments: any[];

  @Column({ type: 'simple-json', default: '[]' })
  mentions: string[]; // user IDs mentioned

  @Column({ type: 'simple-json', default: '{}' })
  metadata: Record<string, any>;

  @Column({ default: false })
  is_edited: boolean;

  @Column({ type: Date, nullable: true })
  edited_at: Date;

  @Column({ default: false })
  is_deleted: boolean;

  @CreateDateColumn({ type: Date })
  created_at: Date;

  @UpdateDateColumn({ type: Date })
  updated_at: Date;
}