import { Entity, PrimaryGeneratedColumn, Column, CreateDateColumn, ManyToOne, JoinColumn } from 'typeorm';
import { Conversation } from './conversation.entity.js';

@Entity('messages')
export class Message {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  conversation_id: string;

  @Column()
  sender_id: string;

  @Column({ nullable: true })
  sender_name: string;

  @Column({ type: 'text' })
  content: string;

  @Column({ default: 'text' })
  message_type: string; // text, file, voice_note, system

  @Column({ nullable: true })
  file_url: string;

  @Column({ default: false })
  is_read: boolean;

  @ManyToOne(() => Conversation)
  @JoinColumn({ name: 'conversation_id' })
  conversation: Conversation;

  @CreateDateColumn()
  created_at: Date;
}
