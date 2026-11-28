import {
  Entity,
  PrimaryColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
  OneToMany,
} from 'typeorm';
import { CollaborationParticipant } from './collaboration-participant.entity';
import { DocumentOperation } from './document-operation.entity';
import { DocumentSnapshot } from './document-snapshot.entity';
import { CommentThread } from './comment-thread.entity';

export enum SessionType {
  DOCUMENT = 'document',
  SPREADSHEET = 'spreadsheet',
  PRESENTATION = 'presentation',
  WHITEBOARD = 'whiteboard',
  CODE = 'code',
  MARKDOWN = 'markdown',
  RICH_TEXT = 'rich_text',
  DIAGRAM = 'diagram',
  CUSTOM = 'custom',
}

export enum SessionStatus {
  ACTIVE = 'active',
  PAUSED = 'paused',
  ENDED = 'ended',
  ARCHIVED = 'archived',
}

export enum SyncStrategy {
  OPERATIONAL_TRANSFORM = 'operational_transform',
  CRDT = 'crdt',
  LAST_WRITE_WINS = 'last_write_wins',
  SERVER_AUTHORITATIVE = 'server_authoritative',
}

@Entity('collaboration_sessions')
@Index(['organizationId', 'status'])
@Index(['documentId'])
@Index(['ownerId'])
@Index(['createdAt'])
export class CollaborationSession {
  @PrimaryColumn('uuid')
  id: string;

  @Column('uuid')
  organizationId: string;

  @Column('uuid', { nullable: true })
  documentId: string;

  @Column('uuid')
  ownerId: string;

  @Column({ type: 'enum', enum: SessionType })
  type: SessionType;

  @Column({ type: 'enum', enum: SessionStatus, default: SessionStatus.ACTIVE })
  status: SessionStatus;

  @Column({ type: 'enum', enum: SyncStrategy, default: SyncStrategy.OPERATIONAL_TRANSFORM })
  syncStrategy: SyncStrategy;

  @Column('varchar', { length: 200 })
  title: string;

  @Column('text', { nullable: true })
  description: string;

  @Column('jsonb', { nullable: true })
  initialContent: any;

  @Column('jsonb', { nullable: true })
  currentContent: any;

  @Column('int', { default: 0 })
  version: number;

  @Column('jsonb', { nullable: true })
  settings: SessionSettings;

  @Column('jsonb', { nullable: true })
  metadata: Record<string, any>;

  @Column('jsonb', { nullable: true })
  permissions: SessionPermissions;

  @Column('timestamp', { nullable: true })
  startedAt: Date;

  @Column('timestamp', { nullable: true })
  endedAt: Date;

  @Column('timestamp', { nullable: true })
  lastActivityAt: Date;

  @Column('int', { default: 0 })
  maxParticipants: number;

  @Column('boolean', { default: true })
  allowGuests: boolean;

  @Column('boolean', { default: false })
  requireApproval: boolean;

  @Column('boolean', { default: true })
  enableComments: boolean;

  @Column('boolean', { default: true })
  enableCursors: boolean;

  @Column('boolean', { default: true })
  enableSelections: boolean;

  @Column('boolean', { default: false })
  enableVoiceChat: boolean;

  @Column('boolean', { default: false })
  enableVideoChat: boolean;

  @Column('boolean', { default: true })
  recordHistory: boolean;

  @Column('int', { default: 1000 })
  historyLimit: number;

  @Column('int', { default: 300 })
  snapshotInterval: number;

  @Column('boolean', { default: true })
  autoSave: boolean;

  @Column('int', { default: 30 })
  autoSaveInterval: number;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;

  @OneToMany(() => CollaborationParticipant, participant => participant.session)
  participants: CollaborationParticipant[];

  @OneToMany(() => DocumentOperation, operation => operation.session)
  operations: DocumentOperation[];

  @OneToMany(() => DocumentSnapshot, snapshot => snapshot.session)
  snapshots: DocumentSnapshot[];

  @OneToMany(() => CommentThread, thread => thread.session)
  commentThreads: CommentThread[];
}

export interface SessionSettings {
  theme?: 'light' | 'dark' | 'auto';
  language?: string;
  fontSize?: number;
  fontFamily?: string;
  lineHeight?: number;
  tabSize?: number;
  wordWrap?: boolean;
  showLineNumbers?: boolean;
  showMinimap?: boolean;
  autoIndent?: boolean;
  formatOnSave?: boolean;
  lintOnSave?: boolean;
  customSettings?: Record<string, any>;
}

export interface SessionPermissions {
  canEdit: string[];
  canComment: string[];
  canViewHistory: string[];
  canManageParticipants: string[];
  canChangeSettings: string[];
  canExport: string[];
  canPrint: string[];
  canCopy: string[];
  roles: Record<string, string[]>;
}