import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
  OneToMany,
} from 'typeorm';
import { DocumentSessionEntity } from './document-session.entity';
import { DocumentOperationEntity } from './document-operation.entity';
import { CommentEntity } from './comment.entity';

export enum DocumentType {
  TEXT = 'text',
  MARKDOWN = 'markdown',
  RICH_TEXT = 'rich_text',
  CODE = 'code',
  SPREADSHEET = 'spreadsheet',
  CONTRACT = 'contract',
  PROPOSAL = 'proposal',
  SPECIFICATION = 'specification',
}

export enum DocumentStatus {
  DRAFT = 'draft',
  ACTIVE = 'active',
  REVIEW = 'review',
  APPROVED = 'approved',
  ARCHIVED = 'archived',
  LOCKED = 'locked',
}

@Entity('collaborative_documents')
@Index(['organization_id', 'status'])
@Index(['owner_id'])
@Index(['type', 'status'])
export class CollaborativeDocumentEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organization_id: string;

  @Column({ type: 'uuid' })
  owner_id: string;

  @Column({ length: 200 })
  title: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({
    type: 'enum',
    enum: DocumentType,
    default: DocumentType.RICH_TEXT,
  })
  type: DocumentType;

  @Column({
    type: 'enum',
    enum: DocumentStatus,
    default: DocumentStatus.DRAFT,
  })
  status: DocumentStatus;

  @Column({ type: 'jsonb' })
  content: any; // Document content (JSON for rich text, string for plain text)

  @Column({ type: 'jsonb', nullable: true })
  initial_content: any; // For diff/comparison

  @Column({ default: 1 })
  version: number;

  @Column({ type: 'jsonb', nullable: true })
  schema: Record<string, any>; // Document schema for validation

  @Column({ type: 'jsonb', nullable: true })
  settings: {
    auto_save_interval_ms?: number;
    max_history_size?: number;
    allow_anonymous?: boolean;
    require_approval_for_changes?: boolean;
    track_changes?: boolean;
    show_presence?: boolean;
    comments_enabled?: boolean;
    suggestions_enabled?: boolean;
    read_only?: boolean;
  };

  @Column({ type: 'jsonb', nullable: true })
  permissions: {
    owners: string[];
    editors: string[];
    commenters: string[];
    viewers: string[];
    public_access?: 'none' | 'view' | 'comment' | 'edit';
  };

  @Column({ type: 'jsonb', nullable: true })
  metadata: Record<string, any>;

  @Column({ nullable: true })
  locked_at: Date;

  @Column({ type: 'uuid', nullable: true })
  locked_by: string;

  @Column({ nullable: true })
  last_edited_at: Date;

  @Column({ type: 'uuid', nullable: true })
  last_edited_by: string;

  @Column({ nullable: true })
  published_at: Date;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;

  @OneToMany(() => DocumentSessionEntity, (s) => s.document)
  sessions: DocumentSessionEntity[];

  @OneToMany(() => DocumentOperationEntity, (o) => o.document)
  operations: DocumentOperationEntity[];

  @OneToMany(() => CommentEntity, (c) => c.document)
  comments: CommentEntity[];
}