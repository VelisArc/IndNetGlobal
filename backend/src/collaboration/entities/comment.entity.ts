import {
  Entity,
  PrimaryColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
} from 'typeorm';

export enum CommentType {
  GENERAL = 'general',
  SUGGESTION = 'suggestion',
  QUESTION = 'question',
  ISSUE = 'issue',
  APPROVAL = 'approval',
  REJECTION = 'rejection',
  TODO = 'todo',
  NOTE = 'note',
  MENTION = 'mention',
  SYSTEM = 'system',
}

export enum CommentStatus {
  OPEN = 'open',
  RESOLVED = 'resolved',
  REJECTED = 'rejected',
  ARCHIVED = 'archived',
  DELETED = 'deleted',
}

@Entity('comments')
@Index(['threadId', 'createdAt'])
@Index(['authorId'])
@Index(['status'])
@Index(['documentPosition'])
export class Comment {
  @PrimaryColumn('uuid')
  id: string;

  @Column('uuid')
  threadId: string;

  @Column('uuid')
  authorId: string;

  @Column('varchar', { length: 100 })
  authorName: string;

  @Column({ type: 'varchar', length: 200, nullable: true })
  authorEmail: string;

  @Column({ type: 'varchar', length: 500, nullable: true })
  authorAvatar: string;

  @Column({ type: 'enum', enum: CommentType, default: CommentType.GENERAL })
  type: CommentType;

  @Column({ type: 'enum', enum: CommentStatus, default: CommentStatus.OPEN })
  status: CommentStatus;

  @Column('text')
  content: string;

  @Column('jsonb', { nullable: true })
  richContent: any;

  @Column('int', { nullable: true })
  documentPosition: number;

  @Column('int', { nullable: true })
  documentLength: number;

  @Column('int', { nullable: true })
  startLine: number;

  @Column('int', { nullable: true })
  endLine: number;

  @Column('jsonb', { nullable: true })
  selection: CommentSelection;

  @Column('jsonb', { nullable: true })
  mentions: Mention[];

  @Column('jsonb', { nullable: true })
  attachments: Attachment[];

  @Column('jsonb', { nullable: true })
  reactions: Reaction[];

  @Column('jsonb', { nullable: true })
  metadata: Record<string, any>;

  @Column('uuid', { nullable: true })
  parentCommentId: string;

  @Column('int', { default: 0 })
  depth: number;

  @Column('boolean', { default: false })
  isEdited: boolean;

  @Column('timestamp', { nullable: true })
  editedAt: Date;

  @Column('timestamp', { nullable: true })
  resolvedAt: Date;

  @Column('uuid', { nullable: true })
  resolvedBy: string;

  @Column('text', { nullable: true })
  resolutionNote: string;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}

export interface CommentSelection {
  start: number;
  end: number;
  startLine?: number;
  startColumn?: number;
  endLine?: number;
  endColumn?: number;
  text: string;
}

export interface Mention {
  userId: string;
  userName: string;
  position: number;
  length: number;
}

export interface Attachment {
  id: string;
  name: string;
  url: string;
  mimeType: string;
  size: number;
  uploadedAt: Date;
}

export interface Reaction {
  emoji: string;
  users: string[];
  count: number;
}
