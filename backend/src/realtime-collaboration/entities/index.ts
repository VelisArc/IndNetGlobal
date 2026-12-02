import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  ManyToOne,
  JoinColumn,
  Index,
  OneToMany,
} from 'typeorm';
import { Organization } from '../../iam/entities/organization.entity';
import { User } from '../../iam/entities/user.entity';

export enum CollaborationSessionType {
  DOCUMENT = 'document',
  WHITEBOARD = 'whiteboard',
  WORKSPACE = 'workspace',
  DESIGN_REVIEW = 'design_review',
  CODE_REVIEW = 'code_review',
  PLANNING = 'planning',
}

export enum CollaborationSessionStatus {
  ACTIVE = 'active',
  PAUSED = 'paused',
  ENDED = 'ended',
  ARCHIVED = 'archived',
}

export enum ParticipantRole {
  OWNER = 'owner',
  EDITOR = 'editor',
  COMMENTER = 'commenter',
  VIEWER = 'viewer',
}

export enum PresenceStatus {
  ONLINE = 'online',
  AWAY = 'away',
  BUSY = 'busy',
  OFFLINE = 'offline',
}

export enum WhiteboardElementType {
  SHAPE = 'shape',
  TEXT = 'text',
  IMAGE = 'image',
  STICKY_NOTE = 'sticky_note',
  CONNECTOR = 'connector',
  FREEHAND = 'freehand',
  TEMPLATE = 'template',
}

export enum AnnotationType {
  COMMENT = 'comment',
  HIGHLIGHT = 'highlight',
  SUGGESTION = 'suggestion',
  QUESTION = 'question',
  APPROVAL = 'approval',
}

@Entity('collaboration_sessions')
@Index(['organization_id', 'status'])
@Index(['organization_id', 'type'])
@Index(['created_by_id'])
export class CollaborationSession {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ length: 255 })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({
    type: 'simple-enum',
    enum: CollaborationSessionType,
    default: CollaborationSessionType.WORKSPACE,
  })
  type: CollaborationSessionType;

  @Column({
    type: 'simple-enum',
    enum: CollaborationSessionStatus,
    default: CollaborationSessionStatus.ACTIVE,
  })
  status: CollaborationSessionStatus;

  @Column({ type: 'simple-json', nullable: true })
  settings: Record<string, any>;

  @Column({ type: 'simple-json', nullable: true })
  metadata: Record<string, any>;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ type: 'uuid' })
  organization_id: string;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'created_by_id' })
  createdBy: User;

  @Column({ type: 'uuid' })
  created_by_id: string;

  @Column({ type: Date, nullable: true })
  started_at: Date;

  @Column({ type: Date, nullable: true })
  ended_at: Date;

  @Column({ type: 'int', default: 0 })
  participant_count: number;

  @Column({ type: 'int', default: 0 })
  message_count: number;

  @CreateDateColumn({ type: Date })
  created_at: Date;

  @UpdateDateColumn({ type: Date })
  updated_at: Date;

  @OneToMany(() => CollaborationParticipant, (p) => p.session)
  participants: CollaborationParticipant[];

  @OneToMany(() => CollaborationMessage, (m) => m.session)
  messages: CollaborationMessage[];

  @OneToMany(() => Whiteboard, (w) => w.session)
  whiteboards: Whiteboard[];

  @OneToMany(() => DocumentCollaboration, (d) => d.session)
  documents: DocumentCollaboration[];
}

@Entity('collaboration_participants')
@Index(['session_id', 'user_id'], { unique: true })
@Index(['session_id', 'role'])
export class CollaborationParticipant {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @ManyToOne(() => CollaborationSession)
  @JoinColumn({ name: 'session_id' })
  session: CollaborationSession;

  @Column({ type: 'uuid' })
  session_id: string;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'user_id' })
  user: User;

  @Column({ type: 'uuid' })
  user_id: string;

  @Column({
    type: 'simple-enum',
    enum: ParticipantRole,
    default: ParticipantRole.VIEWER,
  })
  role: ParticipantRole;

  @Column({ type: 'simple-json', nullable: true })
  permissions: Record<string, any>;

  @Column({ type: Date, nullable: true })
  joined_at: Date;

  @Column({ type: Date, nullable: true })
  left_at: Date;

  @Column({ type: 'boolean', default: true })
  is_active: boolean;

  @Column({ type: 'simple-json', nullable: true })
  cursor_position: Record<string, any>;

  @Column({ type: 'simple-json', nullable: true })
  selection_range: Record<string, any>;

  @CreateDateColumn({ type: Date })
  created_at: Date;

  @UpdateDateColumn({ type: Date })
  updated_at: Date;
}

@Entity('collaboration_messages')
@Index(['session_id', 'created_at'])
@Index(['session_id', 'author_id'])
export class CollaborationMessage {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @ManyToOne(() => CollaborationSession)
  @JoinColumn({ name: 'session_id' })
  session: CollaborationSession;

  @Column({ type: 'uuid' })
  session_id: string;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'author_id' })
  author: User;

  @Column({ type: 'uuid' })
  author_id: string;

  @Column({ type: 'text' })
  content: string;

  @Column({ type: 'simple-json', nullable: true })
  metadata: Record<string, any>;

  @Column({ type: 'simple-json', nullable: true })
  mentions: string[];

  @Column({ type: 'boolean', default: false })
  is_system: boolean;

  @Column({ type: 'uuid', nullable: true })
  reply_to_id: string;

  @ManyToOne(() => CollaborationMessage, { nullable: true })
  @JoinColumn({ name: 'reply_to_id' })
  replyTo: CollaborationMessage;

  @OneToMany(() => CollaborationMessage, (m) => m.replyTo)
  replies: CollaborationMessage[];

  @CreateDateColumn({ type: Date })
  created_at: Date;

  @UpdateDateColumn({ type: Date })
  updated_at: Date;
}

@Entity('whiteboards')
@Index(['session_id', 'status'])
export class Whiteboard {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @ManyToOne(() => CollaborationSession)
  @JoinColumn({ name: 'session_id' })
  session: CollaborationSession;

  @Column({ type: 'uuid' })
  session_id: string;

  @Column({ length: 255 })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ type: 'simple-json', nullable: true })
  canvas_state: Record<string, any>;

  @Column({ type: 'simple-json', nullable: true })
  viewport: Record<string, any>;

  @Column({ type: 'simple-json', nullable: true })
  settings: Record<string, any>;

  @Column({ type: 'boolean', default: true })
  is_active: boolean;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'created_by_id' })
  createdBy: User;

  @Column({ type: 'uuid' })
  created_by_id: string;

  @CreateDateColumn({ type: Date })
  created_at: Date;

  @UpdateDateColumn({ type: Date })
  updated_at: Date;

  @OneToMany(() => WhiteboardElement, (e) => e.whiteboard)
  elements: WhiteboardElement[];
}

@Entity('whiteboard_elements')
@Index(['whiteboard_id', 'z_index'])
@Index(['whiteboard_id', 'created_by_id'])
export class WhiteboardElement {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @ManyToOne(() => Whiteboard)
  @JoinColumn({ name: 'whiteboard_id' })
  whiteboard: Whiteboard;

  @Column({ type: 'uuid' })
  whiteboard_id: string;

  @Column({
    type: 'simple-enum',
    enum: WhiteboardElementType,
  })
  type: WhiteboardElementType;

  @Column({ type: 'simple-json' })
  geometry: Record<string, any>;

  @Column({ type: 'simple-json', nullable: true })
  style: Record<string, any>;

  @Column({ type: 'simple-json', nullable: true })
  content: Record<string, any>;

  @Column({ type: 'int', default: 0 })
  z_index: number;

  @Column({ type: 'boolean', default: true })
  is_visible: boolean;

  @Column({ type: 'boolean', default: false })
  is_locked: boolean;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'created_by_id' })
  createdBy: User;

  @Column({ type: 'uuid' })
  created_by_id: string;

  @Column({ type: 'uuid', nullable: true })
  parent_id: string;

  @ManyToOne(() => WhiteboardElement, { nullable: true })
  @JoinColumn({ name: 'parent_id' })
  parent: WhiteboardElement;

  @OneToMany(() => WhiteboardElement, (e) => e.parent)
  children: WhiteboardElement[];

  @CreateDateColumn({ type: Date })
  created_at: Date;

  @UpdateDateColumn({ type: Date })
  updated_at: Date;
}

@Entity('presence_states')
@Index(['session_id', 'user_id'], { unique: true })
@Index(['session_id', 'status'])
export class PresenceState {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @ManyToOne(() => CollaborationSession)
  @JoinColumn({ name: 'session_id' })
  session: CollaborationSession;

  @Column({ type: 'uuid' })
  session_id: string;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'user_id' })
  user: User;

  @Column({ type: 'uuid' })
  user_id: string;

  @Column({
    type: 'simple-enum',
    enum: PresenceStatus,
    default: PresenceStatus.ONLINE,
  })
  status: PresenceStatus;

  @Column({ type: 'simple-json', nullable: true })
  custom_status: Record<string, any>;

  @Column({ type: 'simple-json', nullable: true })
  location: Record<string, any>;

  @Column({ type: Date, nullable: true })
  last_activity_at: Date;

  @Column({ type: 'boolean', default: true })
  is_active: boolean;

  @CreateDateColumn({ type: Date })
  created_at: Date;

  @UpdateDateColumn({ type: Date })
  updated_at: Date;
}

@Entity('cursor_positions')
@Index(['session_id', 'user_id'])
@Index(['created_at'])
export class CursorPosition {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @ManyToOne(() => CollaborationSession)
  @JoinColumn({ name: 'session_id' })
  session: CollaborationSession;

  @Column({ type: 'uuid' })
  session_id: string;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'user_id' })
  user: User;

  @Column({ type: 'uuid' })
  user_id: string;

  @Column({ type: 'simple-json' })
  position: Record<string, any>;

  @Column({ type: 'simple-json', nullable: true })
  selection: Record<string, any>;

  @CreateDateColumn({ type: Date })
  created_at: Date;
}

@Entity('document_collaborations')
@Index(['session_id', 'document_id'])
@Index(['session_id', 'status'])
export class DocumentCollaboration {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @ManyToOne(() => CollaborationSession)
  @JoinColumn({ name: 'session_id' })
  session: CollaborationSession;

  @Column({ type: 'uuid' })
  session_id: string;

  @Column({ type: 'uuid' })
  document_id: string;

  @Column({ length: 255 })
  document_name: string;

  @Column({ length: 100, nullable: true })
  document_type: string;

  @Column({ type: 'simple-json', nullable: true })
  document_state: Record<string, any>;

  @Column({ type: 'simple-json', nullable: true })
  permissions: Record<string, any>;

  @Column({ type: 'boolean', default: true })
  is_active: boolean;

  @CreateDateColumn({ type: Date })
  created_at: Date;

  @UpdateDateColumn({ type: Date })
  updated_at: Date;

  @OneToMany(() => DocumentAnnotation, (a) => a.documentCollaboration)
  annotations: DocumentAnnotation[];
}

@Entity('document_annotations')
@Index(['document_collaboration_id', 'status'])
@Index(['document_collaboration_id', 'author_id'])
export class DocumentAnnotation {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @ManyToOne(() => DocumentCollaboration)
  @JoinColumn({ name: 'document_collaboration_id' })
  documentCollaboration: DocumentCollaboration;

  @Column({ type: 'uuid' })
  document_collaboration_id: string;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'author_id' })
  author: User;

  @Column({ type: 'uuid' })
  author_id: string;

  @Column({
    type: 'simple-enum',
    enum: AnnotationType,
    default: AnnotationType.COMMENT,
  })
  type: AnnotationType;

  @Column({ type: 'text' })
  content: string;

  @Column({ type: 'simple-json', nullable: true })
  position: Record<string, any>;

  @Column({ type: 'simple-json', nullable: true })
  selection: Record<string, any>;

  @Column({
    type: 'simple-enum',
    enum: ['open', 'resolved', 'dismissed'],
    default: 'open',
  })
  status: string;

  @Column({ type: 'uuid', nullable: true })
  resolved_by_id: string;

  @ManyToOne(() => User, { nullable: true })
  @JoinColumn({ name: 'resolved_by_id' })
  resolvedBy: User;

  @Column({ type: Date, nullable: true })
  resolved_at: Date;

  @Column({ type: 'simple-json', nullable: true })
  metadata: Record<string, any>;

  @CreateDateColumn({ type: Date })
  created_at: Date;

  @UpdateDateColumn({ type: Date })
  updated_at: Date;
}
