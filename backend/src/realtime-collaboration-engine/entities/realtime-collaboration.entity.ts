import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
  ManyToOne,
  JoinColumn,
  OneToMany,
} from 'typeorm';
import { Organization } from '../../iam/entities/organization.entity';
import { User } from '../../iam/entities/user.entity';

export enum CollaborationSessionType {
  DOCUMENT = 'document',
  WHITEBOARD = 'whiteboard',
  CODE = 'code',
  DESIGN = 'design',
  SPREADSHEET = 'spreadsheet',
  CUSTOM = 'custom',
}

export enum SessionStatus {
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

export enum OperationType {
  INSERT = 'insert',
  DELETE = 'delete',
  RETAIN = 'retain',
  REPLACE = 'replace',
  MOVE = 'move',
  FORMAT = 'format',
  ANNOTATE = 'annotate',
}

export enum ConflictResolutionStrategy {
  LAST_WRITE_WINS = 'last_write_wins',
  OPERATIONAL_TRANSFORM = 'operational_transform',
  CRDT = 'crdt',
  MANUAL = 'manual',
  SERVER_AUTHORITY = 'server_authority',
}

@Entity('collaboration_sessions')
@Index(['organizationId', 'status'])
@Index(['organizationId', 'type', 'status'])
@Index(['organizationId', 'createdBy'])
export class CollaborationSessionEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'organization_id', type: 'uuid' })
  organizationId: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ name: 'name', length: 255 })
  name: string;

  @Column({ name: 'description', type: 'text', nullable: true })
  description: string;

  @Column({ name: 'type', type: 'simple-enum', enum: CollaborationSessionType })
  type: CollaborationSessionType;

  @Column({ name: 'status', type: 'simple-enum', enum: SessionStatus, default: SessionStatus.ACTIVE })
  status: SessionStatus;

  @Column({ name: 'resource_id', type: 'uuid', nullable: true })
  resourceId: string;

  @Column({ name: 'resource_type', length: 100, nullable: true })
  resourceType: string;

  @Column({ name: 'initial_content', type: 'simple-json', nullable: true })
  initialContent: Record<string, any>;

  @Column({ name: 'current_version', type: 'bigint', default: 0 })
  currentVersion: number;

  @Column({ name: 'conflict_resolution', type: 'simple-enum', enum: ConflictResolutionStrategy, default: ConflictResolutionStrategy.OPERATIONAL_TRANSFORM })
  conflictResolution: ConflictResolutionStrategy;

  @Column({ name: 'settings', type: 'simple-json', nullable: true })
  settings: {
    maxParticipants: number;
    allowAnonymous: boolean;
    requireApproval: boolean;
    autoSaveIntervalMs: number;
    historyRetentionDays: number;
    enableCursors: boolean;
    enableSelection: boolean;
    enableComments: boolean;
    enableReactions: boolean;
    readOnly: boolean;
  };

  @Column({ name: 'permissions', type: 'simple-json', default: '{}' })
  permissions: Record<string, string[]>;

  @Column({ name: 'created_by', type: 'uuid' })
  createdBy: string;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'created_by' })
  creator: User;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;

  @Column({ name: 'ended_at', type: 'timestamp', nullable: true })
  endedAt: Date;

  @Column({ name: 'archived_at', type: 'timestamp', nullable: true })
  archivedAt: Date;
}

@Entity('collaboration_participants')
@Index(['sessionId', 'userId'], { unique: true })
@Index(['sessionId', 'status'])
@Index(['userId', 'status'])
export class CollaborationParticipantEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'session_id', type: 'uuid' })
  sessionId: string;

  @ManyToOne(() => CollaborationSessionEntity, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'session_id' })
  session: CollaborationSessionEntity;

  @Column({ name: 'user_id', type: 'uuid', nullable: true })
  userId: string;

  @ManyToOne(() => User, { nullable: true })
  @JoinColumn({ name: 'user_id' })
  user: User;

  @Column({ name: 'anonymous_id', length: 255, nullable: true })
  anonymousId: string;

  @Column({ name: 'name', length: 255 })
  name: string;

  @Column({ name: 'color', length: 20, nullable: true })
  color: string;

  @Column({ name: 'avatar_url', length: 500, nullable: true })
  avatarUrl: string;

  @Column({ name: 'role', type: 'simple-enum', enum: ParticipantRole, default: ParticipantRole.VIEWER })
  role: ParticipantRole;

  @Column({ name: 'status', type: 'simple-enum', enum: PresenceStatus, default: PresenceStatus.ONLINE })
  status: PresenceStatus;

  @Column({ name: 'cursor_position', type: 'simple-json', nullable: true })
  cursorPosition: {
    x: number;
    y: number;
    selectionStart?: number;
    selectionEnd?: number;
  };

  @Column({ name: 'last_activity_at', type: 'timestamp', nullable: true })
  lastActivityAt: Date;

  @Column({ name: 'joined_at', type: 'timestamp', default: () => 'CURRENT_TIMESTAMP' })
  joinedAt: Date;

  @Column({ name: 'left_at', type: 'timestamp', nullable: true })
  leftAt: Date;

  @Column({ name: 'connection_id', length: 255, nullable: true })
  connectionId: string;

  @Column({ name: 'client_info', type: 'simple-json', nullable: true })
  clientInfo: {
    userAgent: string;
    platform: string;
    viewport: { width: number; height: number };
  };

  @Column({ name: 'permissions', type: 'simple-json', default: '[]' })
  permissions: string[];
}

@Entity('collaboration_operations')
@Index(['sessionId', 'version'])
@Index(['sessionId', 'userId', 'createdAt'])
@Index(['sessionId', 'createdAt'])
export class CollaborationOperationEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'session_id', type: 'uuid' })
  sessionId: string;

  @ManyToOne(() => CollaborationSessionEntity, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'session_id' })
  session: CollaborationSessionEntity;

  @Column({ name: 'user_id', type: 'uuid' })
  userId: string;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'user_id' })
  user: User;

  @Column({ name: 'version', type: 'bigint' })
  version: number;

  @Column({ name: 'base_version', type: 'bigint' })
  baseVersion: number;

  @Column({ name: 'type', type: 'simple-enum', enum: OperationType })
  type: OperationType;

  @Column({ name: 'path', type: 'simple-json' })
  path: (string | number)[];

  @Column({ name: 'operation', type: 'simple-json' })
  operation: Record<string, any>;

  @Column({ name: 'transformed', type: 'boolean', default: false })
  transformed: boolean;

  @Column({ name: 'transformed_operations', type: 'simple-json', nullable: true })
  transformedOperations: Record<string, any>[];

  @Column({ name: 'is_acknowledged', type: 'boolean', default: false })
  isAcknowledged: boolean;

  @Column({ name: 'acknowledged_at', type: 'timestamp', nullable: true })
  acknowledgedAt: Date;

  @Column({ name: 'metadata', type: 'simple-json', nullable: true })
  metadata: Record<string, any>;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;
}

@Entity('collaboration_comments')
@Index(['sessionId', 'status'])
@Index(['sessionId', 'parentId'])
@Index(['userId', 'createdAt'])
export class CollaborationCommentEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'session_id', type: 'uuid' })
  sessionId: string;

  @ManyToOne(() => CollaborationSessionEntity, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'session_id' })
  session: CollaborationSessionEntity;

  @Column({ name: 'user_id', type: 'uuid' })
  userId: string;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'user_id' })
  user: User;

  @Column({ name: 'parent_id', type: 'uuid', nullable: true })
  parentId: string;

  @ManyToOne(() => CollaborationCommentEntity, { nullable: true })
  @JoinColumn({ name: 'parent_id' })
  parent: CollaborationCommentEntity;

  @OneToMany(() => CollaborationCommentEntity, c => c.parent)
  replies: CollaborationCommentEntity[];

  @Column({ name: 'content', type: 'text' })
  content: string;

  @Column({ name: 'anchor', type: 'simple-json', nullable: true })
  anchor: {
    path: (string | number)[];
    offset: number;
    length: number;
  };

  @Column({ name: 'status', length: 50, default: 'active' })
  status: string;

  @Column({ name: 'resolved_by', type: 'uuid', nullable: true })
  resolvedBy: string;

  @ManyToOne(() => User, { nullable: true })
  @JoinColumn({ name: 'resolved_by' })
  resolver: User;

  @Column({ name: 'resolved_at', type: 'timestamp', nullable: true })
  resolvedAt: Date;

  @Column({ name: 'mentions', type: 'simple-json', default: '[]' })
  mentions: string[];

  @Column({ name: 'reactions', type: 'simple-json', default: '{}' })
  reactions: Record<string, string[]>;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}

@Entity('collaboration_presence')
@Index(['sessionId', 'userId'], { unique: true })
@Index(['sessionId', 'status'])
export class CollaborationPresenceEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'session_id', type: 'uuid' })
  sessionId: string;

  @ManyToOne(() => CollaborationSessionEntity, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'session_id' })
  session: CollaborationSessionEntity;

  @Column({ name: 'user_id', type: 'uuid' })
  userId: string;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'user_id' })
  user: User;

  @Column({ name: 'status', type: 'simple-enum', enum: PresenceStatus, default: PresenceStatus.ONLINE })
  status: PresenceStatus;

  @Column({ name: 'custom_status', length: 255, nullable: true })
  customStatus: string;

  @Column({ name: 'cursor', type: 'simple-json', nullable: true })
  cursor: {
    x: number;
    y: number;
    selectionStart?: number;
    selectionEnd?: number;
    elementId?: string;
  };

  @Column({ name: 'viewport', type: 'simple-json', nullable: true })
  viewport: {
    x: number;
    y: number;
    width: number;
    height: number;
    zoom: number;
  };

  @Column({ name: 'active_tool', length: 100, nullable: true })
  activeTool: string;

  @Column({ name: 'last_heartbeat', type: 'timestamp', default: () => 'CURRENT_TIMESTAMP' })
  lastHeartbeat: Date;

  @Column({ name: 'idle_since', type: 'timestamp', nullable: true })
  idleSince: Date;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}

@Entity('collaboration_snapshots')
@Index(['sessionId', 'version'])
@Index(['sessionId', 'createdAt'])
export class CollaborationSnapshotEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'session_id', type: 'uuid' })
  sessionId: string;

  @ManyToOne(() => CollaborationSessionEntity, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'session_id' })
  session: CollaborationSessionEntity;

  @Column({ name: 'version', type: 'bigint' })
  version: number;

  @Column({ name: 'content', type: 'simple-json' })
  content: Record<string, any>;

  @Column({ name: 'created_by', type: 'uuid' })
  createdBy: string;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'created_by' })
  creator: User;

  @Column({ name: 'size_bytes', type: 'bigint' })
  sizeBytes: number;

  @Column({ name: 'checksum', length: 64 })
  checksum: string;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;
}

@Entity('collaboration_invitations')
@Index(['sessionId', 'email'], { unique: true })
@Index(['token'], { unique: true })
@Index(['status', 'expiresAt'])
export class CollaborationInvitationEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'session_id', type: 'uuid' })
  sessionId: string;

  @ManyToOne(() => CollaborationSessionEntity, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'session_id' })
  session: CollaborationSessionEntity;

  @Column({ name: 'email', length: 255 })
  email: string;

  @Column({ name: 'name', length: 255, nullable: true })
  name: string;

  @Column({ name: 'role', type: 'simple-enum', enum: ParticipantRole, default: ParticipantRole.VIEWER })
  role: ParticipantRole;

  @Column({ name: 'token', length: 64 })
  token: string;

  @Column({ name: 'status', length: 50, default: 'pending' })
  status: string;

  @Column({ name: 'invited_by', type: 'uuid' })
  invitedBy: string;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'invited_by' })
  inviter: User;

  @Column({ name: 'accepted_by', type: 'uuid', nullable: true })
  acceptedBy: string;

  @ManyToOne(() => User, { nullable: true })
  @JoinColumn({ name: 'accepted_by' })
  acceptor: User;

  @Column({ name: 'accepted_at', type: 'timestamp', nullable: true })
  acceptedAt: Date;

  @Column({ name: 'expires_at', type: 'timestamp' })
  expiresAt: Date;

  @Column({ name: 'metadata', type: 'simple-json', nullable: true })
  metadata: Record<string, any>;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;
}

export const CollaborationEntities = [
  CollaborationSessionEntity,
  CollaborationParticipantEntity,
  CollaborationOperationEntity,
  CollaborationCommentEntity,
  CollaborationPresenceEntity,
  CollaborationSnapshotEntity,
  CollaborationInvitationEntity,
];