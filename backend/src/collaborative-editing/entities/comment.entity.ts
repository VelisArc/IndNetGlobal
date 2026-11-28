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

export enum CommentStatus {
  OPEN = 'open',
  RESOLVED = 'resolved',
  ARCHIVED = 'archived',
  DELETED = 'deleted',
}

export enum CommentType {
  COMMENT = 'comment',
  SUGGESTION = 'suggestion',
  QUESTION = 'question',
  NOTE = 'note',
}

@Entity('collaborative_comments')
@Index(['document_id', 'status'])
@Index(['parent_comment_id'])
@Index(['user_id', 'created_at'])
export class CommentEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  document_id: string;

  @ManyToOne(() => CollaborativeDocumentEntity, (d) => d.comments, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'document_id' })
  document: CollaborativeDocumentEntity;

  @Column({ type: 'uuid', nullable: true })
  parent_comment_id: string;

  @ManyToOne(() => CommentEntity, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'parent_comment_id' })
  parent_comment: CommentEntity;

  @Column({ type: 'uuid' })
  user_id: string;

  @Column({ length: 100 })
  user_name: string;

  @Column({ length: 100, nullable: true })
  user_avatar: string;

  @Column({
    type: 'enum',
    enum: CommentType,
    default: CommentType.COMMENT,
  })
  type: CommentType;

  @Column('text')
  content: string;

  @Column({ type: 'jsonb', nullable: true })
  rich_content: any; // For rich text comments

  @Column({ type: 'jsonb', nullable: true })
  anchor: {
    position: number;
    length: number;
    version: number;
    path?: string[]; // For nested structures
  };

  @Column({ type: 'jsonb', nullable: true })
  highlighted_text: string;

  @Column({
    type: 'enum',
    enum: CommentStatus,
    default: CommentStatus.OPEN,
  })
  status: CommentStatus;

  @Column({ type: 'uuid', nullable: true })
  resolved_by: string;

  @Column({ nullable: true })
  resolved_at: Date;

  @Column({ type: 'jsonb', nullable: true })
  reactions: Array<{
    emoji: string;
    users: string[];
    count: number;
  }>;

  @Column({ type: 'jsonb', nullable: true })
  mentions: string[]; // User IDs mentioned

  @Column({ type: 'jsonb', nullable: true })
  metadata: Record<string, any>;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}
