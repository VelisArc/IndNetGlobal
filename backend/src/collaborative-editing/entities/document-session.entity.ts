import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
  ManyToOne,
  JoinColumn,
} from 'typeorm';
import { CollaborativeDocumentEntity } from './collaborative-document.entity';

export enum SessionStatus {
  ACTIVE = 'active',
  IDLE = 'idle',
  DISCONNECTED = 'disconnected',
  ENDED = 'ended',
}

export enum UserRole {
  OWNER = 'owner',
  EDITOR = 'editor',
  COMMENTER = 'commenter',
  VIEWER = 'viewer',
}

@Entity('collaborative_document_sessions')
@Index(['document_id', 'status'])
@Index(['user_id', 'status'])
@Index(['connection_id'], { unique: true, where: '"connection_id" IS NOT NULL' })
export class DocumentSessionEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  document_id: string;

  @ManyToOne(() => CollaborativeDocumentEntity, (d) => d.sessions, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'document_id' })
  document: CollaborativeDocumentEntity;

  @Column({ type: 'uuid' })
  user_id: string;

  @Column({ length: 100 })
  user_name: string;

  @Column({ length: 100, nullable: true })
  user_email: string;

  @Column({ length: 100, nullable: true })
  user_avatar: string;

  @Column({
    type: 'enum',
    enum: UserRole,
  })
  role: UserRole;

  @Column({ length: 100, nullable: true })
  connection_id: string; // Socket.IO connection ID

  @Column({ length: 100, nullable: true })
  device_id: string;

  @Column({ length: 100, nullable: true })
  client_info: string; // Browser/app info

  @Column({
    type: 'enum',
    enum: SessionStatus,
    default: SessionStatus.ACTIVE,
  })
  status: SessionStatus;

  @Column({ type: 'jsonb', nullable: true })
  cursor: {
    position: number;
    selection_start?: number;
    selection_end?: number;
    color: string;
  };

  @Column({ type: 'jsonb', nullable: true })
  viewport: {
    scroll_top: number;
    scroll_left: number;
    width: number;
    height: number;
  };

  @Column({ type: 'jsonb', nullable: true })
  selection: {
    start: number;
    end: number;
    type: 'text' | 'element';
  };

  @Column({ default: 0 })
  operations_sent: number;

  @Column({ default: 0 })
  operations_received: number;

  @Column({ nullable: true })
  last_activity_at: Date;

  @Column({ nullable: true })
  joined_at: Date;

  @Column({ nullable: true })
  left_at: Date;

  @Column({ nullable: true })
  idle_since: Date;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}