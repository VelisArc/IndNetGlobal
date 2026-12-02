import {
  Entity,
  Column,
  PrimaryGeneratedColumn,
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
  CODE = 'code',
  SPREADSHEET = 'spreadsheet',
  DIAGRAM = 'diagram',
  DESIGN = 'design',
  WORKFLOW = 'workflow',
  DASHBOARD = 'dashboard',
  FORM = 'form',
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
  PRESENTER = 'presenter',
}

export enum ParticipantStatus {
  ONLINE = 'online',
  AWAY = 'away',
  OFFLINE = 'offline',
  PRESENTING = 'presenting',
}

export enum OperationType {
  INSERT = 'insert',
  DELETE = 'delete',
  RETAIN = 'retain',
  REPLACE = 'replace',
  MOVE = 'move',
  FORMAT = 'format',
  ANNOTATE = 'annotate',
  COMMENT = 'comment',
  CUSTOM = 'custom',
}

export enum CursorType {
  SELECTION = 'selection',
  CARET = 'caret',
  HIGHLIGHT = 'highlight',
  ANNOTATION = 'annotation',
}

export enum PresenceEventType {
  JOIN = 'join',
  LEAVE = 'leave',
  CURSOR_MOVE = 'cursor_move',
  SELECTION_CHANGE = 'selection_change',
  STATUS_CHANGE = 'status_change',
  ACTIVITY = 'activity',
  TYPING_START = 'typing_start',
  TYPING_STOP = 'typing_stop',
  FOCUS_CHANGE = 'focus_change',
  SCROLL = 'scroll',
  VIEWPORT_CHANGE = 'viewport_change',
}

export enum CommentStatus {
  OPEN = 'open',
  RESOLVED = 'resolved',
  ARCHIVED = 'archived',
}

export enum CommentType {
  GENERAL = 'general',
  SUGGESTION = 'suggestion',
  QUESTION = 'question',
  TODO = 'todo',
  APPROVAL = 'approval',
  REVIEW = 'review',
}

@Entity('collaboration_sessions')
@Index('IDX_collab_sessions_org_type', ['organizationId', 'type'])
@Index('IDX_collab_sessions_status', ['status'])
@Index('IDX_collab_sessions_resource', ['resourceType', 'resourceId'])
export class CollaborationSession {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'organization_id', type: 'uuid' })
  organizationId: string;

  @ManyToOne(() => Organization, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ name: 'created_by_id', type: 'uuid', nullable: true })
  createdById: string;

  @ManyToOne(() => User, { onDelete: 'SET NULL' })
  @JoinColumn({ name: 'created_by_id' })
  createdBy: User;

  @Column({ length: 100 })
  type: CollaborationSessionType;

  @Column({ length: 100, name: 'resource_type' })
  resourceType: string;

  @Column({ length: 255, name: 'resource_id' })
  resourceId: string;

  @Column({ length: 255, nullable: true })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({
    type: 'simple-enum',
    enum: SessionStatus,
    default: SessionStatus.ACTIVE,
  })
  status: SessionStatus;

  @Column({ type: 'simple-json', default: '{}' })
  document: {
    content: any;
    version: number;
    format: 'json' | 'text' | 'markdown' | 'html' | 'yaml' | 'code' | 'binary' | 'custom';
    encoding: string;
    size: number;
    checksum: string;
    language: string | null;
    schema: Record<string, any> | null;
  };

  @Column({ type: 'simple-json', default: '{}' })
  ot: {
    algorithm: 'text' | 'json' | 'tree' | 'custom';
    serverRevision: number;
    clientRevisions: Record<string, number>;
    pendingOperations: Array<{
      clientId: string;
      revision: number;
      operations: any[];
      timestamp: string;
    }>;
    history: Array<{
      revision: number;
      clientId: string;
      operations: any[];
      timestamp: string;
      author: string;
    }>;
    maxHistorySize: number;
    gcThreshold: number;
    transformFunction: string | null;
  };

  @Column({ type: 'simple-json', default: '{}' })
  crdt: {
    enabled: boolean;
    type: 'yjs' | 'automerge' | 'custom';
    documentState: string | null;
    awarenessState: Record<string, any>;
    persistence: {
      enabled: boolean;
      provider: 'indexeddb' | 'websocket' | 'webrtc' | 'custom';
      config: Record<string, any>;
    };
  };

  @Column({ type: 'simple-json', default: '{}' })
  settings: {
    maxParticipants: number;
    allowAnonymous: boolean;
    requireAuthentication: boolean;
    readOnly: boolean;
    allowComments: boolean;
    allowSuggestions: boolean;
    trackChanges: boolean;
    autoSave: boolean;
    autoSaveIntervalMs: number;
    conflictResolution: 'last_write_wins' | 'operational_transform' | 'crdt' | 'manual' | 'custom';
    permissions: {
      canEdit: string[];
      canComment: string[];
      canViewHistory: string[];
      canManageParticipants: string[];
      canExport: string[];
      canPresent: string[];
    };
    features: {
      cursors: boolean;
      selections: boolean;
      presence: boolean;
      chat: boolean;
      voice: boolean;
      video: boolean;
      screenShare: boolean;
      whiteboard: boolean;
      annotations: boolean;
      versionHistory: boolean;
      export: boolean;
      print: boolean;
      copyPaste: boolean;
      undoRedo: boolean;
      findReplace: boolean;
      spellCheck: boolean;
      autoComplete: boolean;
      snippets: boolean;
      templates: boolean;
    };
  };

  @Column({ type: 'simple-json', default: '{}' })
  ui: {
    theme: 'light' | 'dark' | 'auto' | 'custom';
    language: string;
    timezone: string;
    fontSize: number;
    fontFamily: string;
    lineHeight: number;
    showLineNumbers: boolean;
    showMinimap: boolean;
    wordWrap: boolean;
    tabSize: number;
    indentSize: number;
    colorScheme: Record<string, string>;
    customCSS: string | null;
  };

  @Column({ type: 'simple-json', default: '{}' })
  integrations: {
    aiAssistant: {
      enabled: boolean;
      model: string;
      features: string[];
      contextWindow: number;
    } | null;
    versionControl: {
      enabled: boolean;
      provider: 'git' | 'svn' | 'perforce' | 'custom';
      repository: string | null;
      branch: string | null;
      autoCommit: boolean;
      commitMessageTemplate: string | null;
    } | null;
    projectManagement: {
      enabled: boolean;
      provider: string;
      projectId: string | null;
      taskId: string | null;
      syncComments: boolean;
      syncStatus: boolean;
    } | null;
    communication: {
      enabled: boolean;
      channels: Array<{
        type: 'slack' | 'teams' | 'discord' | 'email' | 'webhook';
        config: Record<string, any>;
        events: string[];
      }>;
    } | null;
  };

  @Column({ type: 'simple-json', default: '{}', name: 'metadata' })
  metadata: Record<string, any>;

  @Column({ type: 'int', default: 0, name: 'participant_count' })
  participantCount: number;

  @Column({ type: 'int', default: 0, name: 'operation_count' })
  operationCount: number;

  @Column({ type: 'int', default: 0, name: 'comment_count' })
  commentCount: number;

  @Column({ type: Date, nullable: true, name: 'last_activity_at' })
  lastActivityAt: Date;

  @Column({ type: Date, nullable: true, name: 'ended_at' })
  endedAt: Date;

  @Column({ type: Date, nullable: true, name: 'deleted_at' })
  deletedAt: Date;

  @OneToMany(() => CollaborationParticipant, (participant) => participant.session)
  participants: CollaborationParticipant[];

  @OneToMany(() => CollaborationOperation, (operation) => operation.session)
  operations: CollaborationOperation[];

  @OneToMany(() => CollaborationComment, (comment) => comment.session)
  comments: CollaborationComment[];

  @OneToMany(() => CollaborationPresenceEvent, (event) => event.session)
  presenceEvents: CollaborationPresenceEvent[];

  @OneToMany(() => CollaborationVersion, (version) => version.session)
  versions: CollaborationVersion[];

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}

@Entity('collaboration_participants')
@Index('IDX_collab_participants_session', ['sessionId'])
@Index('IDX_collab_participants_user', ['userId'])
@Index('IDX_collab_participants_status', ['status'])
export class CollaborationParticipant {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'session_id', type: 'uuid' })
  sessionId: string;

  @ManyToOne(() => CollaborationSession, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'session_id' })
  session: CollaborationSession;

  @Column({ name: 'organization_id', type: 'uuid' })
  organizationId: string;

  @ManyToOne(() => Organization, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ name: 'user_id', type: 'uuid', nullable: true })
  userId: string;

  @ManyToOne(() => User, { onDelete: 'SET NULL' })
  @JoinColumn({ name: 'user_id' })
  user: User;

  @Column({ length: 255, nullable: true })
  anonymousName: string;

  @Column({ length: 255, nullable: true })
  anonymousColor: string;

  @Column({
    type: 'simple-enum',
    enum: ParticipantRole,
    default: ParticipantRole.VIEWER,
  })
  role: ParticipantRole;

  @Column({
    type: 'simple-enum',
    enum: ParticipantStatus,
    default: ParticipantStatus.ONLINE,
  })
  status: ParticipantStatus;

  @Column({ type: 'simple-json', default: '{}' })
  permissions: {
    canEdit: boolean;
    canComment: boolean;
    canSuggest: boolean;
    canViewHistory: boolean;
    canManageParticipants: boolean;
    canExport: boolean;
    canPresent: boolean;
    canAnnotate: boolean;
    custom: Record<string, boolean>;
  };

  @Column({ type: 'simple-json', default: '{}' })
  presence: {
    cursor: {
      position: { x: number; y: number; line: number; column: number } | null;
      selection: {
        start: { line: number; column: number };
        end: { line: number; column: number };
      } | null;
      color: string;
      label: string;
      visible: boolean;
    };
    viewport: {
      scrollX: number;
      scrollY: number;
      zoom: number;
      width: number;
      height: number;
    } | null;
    activity: {
      lastEvent: string | null;
      lastEventAt: string | null;
      idleSince: string | null;
      typing: boolean;
      typingAt: string | null;
      focusedElement: string | null;
    };
    device: {
      type: 'desktop' | 'tablet' | 'mobile';
      os: string;
      browser: string;
      screenResolution: string;
      timezone: string;
      locale: string;
    } | null;
    connection: {
      quality: 'excellent' | 'good' | 'fair' | 'poor';
      latency: number;
      reconnectCount: number;
      lastPingAt: string | null;
    };
  };

  @Column({ type: 'simple-json', default: '{}' })
  ui: {
    theme: string | null;
    language: string | null;
    fontSize: number | null;
    customSettings: Record<string, any>;
  };

  @Column({ type: 'simple-json', default: '{}' })
  stats: {
    operationsSent: number;
    operationsReceived: number;
    commentsCreated: number;
    commentsResolved: number;
    timeSpentMs: number;
    activeTimeMs: number;
    idleTimeMs: number;
    joinsCount: number;
    lastJoinAt: string | null;
    lastLeaveAt: string | null;
  };

  @Column({ type: 'simple-json', default: '{}', name: 'metadata' })
  metadata: Record<string, any>;

  @Column({ type: Date, nullable: true, name: 'joined_at' })
  joinedAt: Date;

  @Column({ type: Date, nullable: true, name: 'left_at' })
  leftAt: Date;

  @Column({ type: Date, nullable: true, name: 'deleted_at' })
  deletedAt: Date;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}

@Entity('collaboration_operations')
@Index('IDX_collab_ops_session_revision', ['sessionId', 'revision'])
@Index('IDX_collab_ops_client', ['clientId'])
@Index('IDX_collab_ops_timestamp', ['timestamp'])
export class CollaborationOperation {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'session_id', type: 'uuid' })
  sessionId: string;

  @ManyToOne(() => CollaborationSession, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'session_id' })
  session: CollaborationSession;

  @Column({ name: 'organization_id', type: 'uuid' })
  organizationId: string;

  @ManyToOne(() => Organization, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ name: 'client_id', type: 'uuid' })
  clientId: string;

  @Column({ name: 'participant_id', type: 'uuid', nullable: true })
  participantId: string;

  @ManyToOne(() => CollaborationParticipant, { onDelete: 'SET NULL' })
  @JoinColumn({ name: 'participant_id' })
  participant: CollaborationParticipant;

  @Column({ type: 'int' })
  revision: number;

  @Column({ type: 'simple-json', default: '[]' })
  operations: Array<{
    type: OperationType;
    position: number | { line: number; column: number } | null;
    length: number | null;
    text: string | null;
    attributes: Record<string, any> | null;
    path: string[] | null;
    value: any | null;
    oldValue: any | null;
    metadata: Record<string, any> | null;
  }>;

  @Column({ type: 'simple-json', default: '{}' })
  baseOperations: Array<any>;

  @Column({ type: 'simple-json', default: '{}' })
  transformedOperations: Array<any>;

  @Column({ type: 'boolean', default: false })
  acknowledged: boolean;

  @Column({ type: 'boolean', default: false })
  applied: boolean;

  @Column({ type: 'int', default: 0, name: 'retry_count' })
  retryCount: number;

  @Column({ type: 'text', nullable: true })
  error: string;

  @Column({ type: 'simple-json', default: '{}' })
  context: {
    documentVersion: number;
    documentLength: number;
    concurrentOps: number;
    transformTimeMs: number;
    applyTimeMs: number;
  };

  @Column({ type: 'simple-json', default: '{}', name: 'metadata' })
  metadata: Record<string, any>;

  @Column({ name: 'timestamp', type: 'timestamp' })
  timestamp: Date;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;
}

@Entity('collaboration_comments')
@Index('IDX_collab_comments_session', ['sessionId'])
@Index('IDX_collab_comments_thread', ['threadId'])
@Index('IDX_collab_comments_status', ['status'])
@Index('IDX_collab_comments_author', ['authorId'])
export class CollaborationComment {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'session_id', type: 'uuid' })
  sessionId: string;

  @ManyToOne(() => CollaborationSession, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'session_id' })
  session: CollaborationSession;

  @Column({ name: 'organization_id', type: 'uuid' })
  organizationId: string;

  @ManyToOne(() => Organization, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ name: 'thread_id', type: 'uuid', nullable: true })
  threadId: string;

  @Column({ name: 'parent_id', type: 'uuid', nullable: true })
  parentId: string;

  @ManyToOne(() => CollaborationComment, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'parent_id' })
  parent: CollaborationComment;

  @OneToMany(() => CollaborationComment, (comment) => comment.parent)
  replies: CollaborationComment[];

  @Column({ name: 'author_id', type: 'uuid' })
  authorId: string;

  @ManyToOne(() => User, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'author_id' })
  author: User;

  @Column({ type: 'text' })
  content: string;

  @Column({ type: 'simple-json', default: '{}' })
  contentRich: {
    format: 'markdown' | 'html' | 'plain' | 'slate' | 'prosemirror' | 'quill';
    nodes: any[];
  };

  @Column({
    type: 'simple-enum',
    enum: CommentType,
    default: CommentType.GENERAL,
  })
  type: CommentType;

  @Column({
    type: 'simple-enum',
    enum: CommentStatus,
    default: CommentStatus.OPEN,
  })
  status: CommentStatus;

  @Column({ type: 'simple-json', default: '{}' })
  anchor: {
    type: 'position' | 'range' | 'element' | 'selection' | 'line' | 'custom';
    position: { line: number; column: number } | null;
    range: {
      start: { line: number; column: number };
      end: { line: number; column: number };
    } | null;
    elementId: string | null;
    selector: string | null;
    path: string[] | null;
    context: {
      before: string;
      after: string;
      length: number;
    } | null;
  };

  @Column({ type: 'simple-json', default: '[]' })
  mentions: Array<{
    userId: string;
    name: string;
    position: number;
  }>;

  @Column({ type: 'simple-json', default: '[]' })
  attachments: Array<{
    id: string;
    name: string;
    type: string;
    size: number;
    url: string;
    thumbnailUrl: string | null;
    uploadedBy: string;
    uploadedAt: string;
  }>;

  @Column({ type: 'simple-json', default: '{}' })
  reactions: Record<string, Array<{
    userId: string;
    emoji: string;
    timestamp: string;
  }>>;

  @Column({ type: 'simple-json', default: '{}' })
  assignment: {
    assigneeId: string | null;
    assignedBy: string | null;
    assignedAt: string | null;
    dueDate: string | null;
    priority: 'low' | 'medium' | 'high' | 'urgent' | null;
  };

  @Column({ type: 'simple-json', default: '{}' })
  resolution: {
    resolvedBy: string | null;
    resolvedAt: string | null;
    resolution: string | null;
    actionTaken: string | null;
  };

  @Column({ type: 'simple-json', default: '{}' })
  formatting: {
    bold: boolean;
    italic: boolean;
    strikethrough: boolean;
    code: boolean;
    link: string | null;
  };

  @Column({ type: 'int', default: 0, name: 'reply_count' })
  replyCount: number;

  @Column({ type: 'simple-json', default: '{}', name: 'metadata' })
  metadata: Record<string, any>;

  @Column({ type: Date, nullable: true, name: 'edited_at' })
  editedAt: Date;

  @Column({ type: Date, nullable: true, name: 'resolved_at' })
  resolvedAt: Date;

  @Column({ type: Date, nullable: true, name: 'deleted_at' })
  deletedAt: Date;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}

@Entity('collaboration_presence_events')
@Index('IDX_collab_presence_session_time', ['sessionId', 'timestamp'])
@Index('IDX_collab_presence_participant', ['participantId'])
@Index('IDX_collab_presence_type', ['type'])
export class CollaborationPresenceEvent {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'session_id', type: 'uuid' })
  sessionId: string;

  @ManyToOne(() => CollaborationSession, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'session_id' })
  session: CollaborationSession;

  @Column({ name: 'organization_id', type: 'uuid' })
  organizationId: string;

  @ManyToOne(() => Organization, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ name: 'participant_id', type: 'uuid' })
  participantId: string;

  @ManyToOne(() => CollaborationParticipant, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'participant_id' })
  participant: CollaborationParticipant;

  @Column({ length: 50 })
  type: string;

  @Column({ type: 'simple-json', default: '{}' })
  data: Record<string, any>;

  @Column({ type: 'simple-json', default: '{}', name: 'metadata' })
  metadata: Record<string, any>;

  @Column({ name: 'timestamp', type: 'timestamp' })
  timestamp: Date;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;
}

@Entity('collaboration_versions')
@Index('IDX_collab_versions_session', ['sessionId'])
@Index('IDX_collab_versions_number', ['versionNumber'])
export class CollaborationVersion {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'session_id', type: 'uuid' })
  sessionId: string;

  @ManyToOne(() => CollaborationSession, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'session_id' })
  session: CollaborationSession;

  @Column({ name: 'organization_id', type: 'uuid' })
  organizationId: string;

  @ManyToOne(() => Organization, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ name: 'created_by_id', type: 'uuid', nullable: true })
  createdById: string;

  @ManyToOne(() => User, { onDelete: 'SET NULL' })
  @JoinColumn({ name: 'created_by_id' })
  createdBy: User;

  @Column({ name: 'version_number', type: 'int' })
  versionNumber: number;

  @Column({ length: 255, nullable: true })
  label: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ type: 'simple-json', default: '{}' })
  snapshot: {
    content: any;
    checksum: string;
    size: number;
    operationsSinceLastVersion: number;
  };

  @Column({ type: 'simple-json', default: '[]' })
  changes: Array<{
    type: string;
    description: string;
    author: string;
    timestamp: string;
    operations: any[];
  }>;

  @Column({ type: 'simple-json', default: '[]' })
  contributors: Array<{
    userId: string;
    name: string;
    operationsCount: number;
    timeSpentMs: number;
  }>;

  @Column({ type: 'simple-json', default: '{}', name: 'metadata' })
  metadata: Record<string, any>;

  @Column({ type: Date, nullable: true, name: 'deleted_at' })
  deletedAt: Date;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}

@Entity('collaboration_whiteboard')
@Index('IDX_collab_whiteboard_session', ['sessionId'])
export class CollaborationWhiteboard {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'session_id', type: 'uuid' })
  sessionId: string;

  @ManyToOne(() => CollaborationSession, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'session_id' })
  session: CollaborationSession;

  @Column({ name: 'organization_id', type: 'uuid' })
  organizationId: string;

  @ManyToOne(() => Organization, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ type: 'simple-json', default: '{}' })
  canvas: {
    width: number;
    height: number;
    backgroundColor: string;
    grid: {
      enabled: boolean;
      size: number;
      color: string;
      opacity: number;
    };
    zoom: {
      min: number;
      max: number;
      default: number;
    };
    viewport: {
      x: number;
      y: number;
      zoom: number;
    };
  };

  @Column({ type: 'simple-json', default: '[]' })
  objects: Array<{
    id: string;
    type: 'rectangle' | 'ellipse' | 'line' | 'arrow' | 'text' | 'sticky' | 'image' | 'shape' | 'connector' | 'freehand' | 'frame' | 'group' | 'template';
    x: number;
    y: number;
    width: number;
    height: number;
    rotation: number;
    fill: string;
    stroke: string;
    strokeWidth: number;
    strokeStyle: 'solid' | 'dashed' | 'dotted';
    opacity: number;
    visible: boolean;
    locked: boolean;
    zIndex: number;
    data: Record<string, any>;
    style: Record<string, any>;
    children: string[];
    parentId: string | null;
    constraints: Record<string, any>;
    metadata: Record<string, any>;
  }>;

  @Column({ type: 'simple-json', default: '{}' })
  templates: Array<{
    id: string;
    name: string;
    category: string;
    thumbnail: string;
    objects: Array<any>;
    variables: Array<{
      name: string;
      type: 'string' | 'number' | 'boolean' | 'array' | 'object';
      defaultValue: any;
      description: string;
    }>;
  }>;

  @Column({ type: 'simple-json', default: '{}' })
  stencils: Array<{
    id: string;
    name: string;
    category: string;
    shapes: Array<any>;
  }>;

  @Column({ type: 'simple-json', default: '{}' })
  layers: Array<{
    id: string;
    name: string;
    visible: boolean;
    locked: boolean;
    opacity: number;
    zIndex: number;
    objects: string[];
  }>;

  @Column({ type: 'simple-json', default: '{}' })
  history: {
    undoStack: Array<{
      action: string;
      objects: Array<any>;
      timestamp: string;
      author: string;
    }>;
    redoStack: Array<{
      action: string;
      objects: Array<any>;
      timestamp: string;
      author: string;
    }>;
    maxSize: number;
  };

  @Column({ type: 'simple-json', default: '{}', name: 'metadata' })
  metadata: Record<string, any>;

  @Column({ type: Date, nullable: true, name: 'deleted_at' })
  deletedAt: Date;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}

@Entity('collaboration_chat_messages')
@Index('IDX_collab_chat_session', ['sessionId'])
@Index('IDX_collab_chat_thread', ['threadId'])
@Index('IDX_collab_chat_author', ['authorId'])
export class CollaborationChatMessage {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'session_id', type: 'uuid' })
  sessionId: string;

  @ManyToOne(() => CollaborationSession, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'session_id' })
  session: CollaborationSession;

  @Column({ name: 'organization_id', type: 'uuid' })
  organizationId: string;

  @ManyToOne(() => Organization, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ name: 'thread_id', type: 'uuid', nullable: true })
  threadId: string;

  @Column({ name: 'author_id', type: 'uuid' })
  authorId: string;

  @ManyToOne(() => User, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'author_id' })
  author: User;

  @Column({ type: 'text' })
  content: string;

  @Column({ type: 'simple-json', default: '{}' })
  contentRich: {
    format: 'markdown' | 'html' | 'plain' | 'slate' | 'prosemirror' | 'quill';
    nodes: any[];
  };

  @Column({ type: 'simple-json', default: '[]' })
  mentions: Array<{
    userId: string;
    name: string;
    position: number;
  }>;

  @Column({ type: 'simple-json', default: '[]' })
  attachments: Array<{
    id: string;
    name: string;
    type: string;
    size: number;
    url: string;
    thumbnailUrl: string | null;
    uploadedBy: string;
    uploadedAt: string;
  }>;

  @Column({ type: 'simple-json', default: '{}' })
  reactions: Record<string, Array<{
    userId: string;
    emoji: string;
    timestamp: string;
  }>>;

  @Column({ type: 'simple-json', default: '{}' })
  replyTo: {
    messageId: string | null;
    authorId: string | null;
    content: string | null;
  } | null;

  @Column({ type: 'boolean', default: false, name: 'is_system' })
  isSystem: boolean;

  @Column({ type: 'boolean', default: false, name: 'is_announcement' })
  isAnnouncement: boolean;

  @Column({ type: 'simple-json', default: '{}', name: 'metadata' })
  metadata: Record<string, any>;

  @Column({ type: Date, nullable: true, name: 'edited_at' })
  editedAt: Date;

  @Column({ type: Date, nullable: true, name: 'deleted_at' })
  deletedAt: Date;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;
}
