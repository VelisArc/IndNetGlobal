import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
  OneToMany,
  ManyToOne,
  JoinColumn,
} from 'typeorm';

export enum SessionType {
  DECISION_MAKING = 'decision_making',
  BRAINSTORMING = 'brainstorming',
  PLANNING = 'planning',
  RETROSPECTIVE = 'retrospective',
  STRATEGY = 'strategy',
  INCIDENT_RESPONSE = 'incident_response',
  DESIGN_REVIEW = 'design_review',
  CUSTOM = 'custom',
}

export enum SessionStatus {
  SCHEDULED = 'scheduled',
  ACTIVE = 'active',
  PAUSED = 'paused',
  COMPLETED = 'completed',
  CANCELLED = 'cancelled',
  ARCHIVED = 'archived',
}

export enum ParticipantRole {
  FACILITATOR = 'facilitator',
  CONTRIBUTOR = 'contributor',
  OBSERVER = 'observer',
  DECISION_MAKER = 'decision_maker',
  EXPERT = 'expert',
  STAKEHOLDER = 'stakeholder',
}

export enum ArtifactType {
  NOTE = 'note',
  IDEA = 'idea',
  DECISION = 'decision',
  ACTION_ITEM = 'action_item',
  RISK = 'risk',
  ASSUMPTION = 'assumption',
  QUESTION = 'question',
  VOTE = 'vote',
  DOCUMENT = 'document',
  DIAGRAM = 'diagram',
  WHITEBOARD = 'whiteboard',
  POLL = 'poll',
  SURVEY = 'survey',
}

export enum ArtifactStatus {
  DRAFT = 'draft',
  ACTIVE = 'active',
  RESOLVED = 'resolved',
  ARCHIVED = 'archived',
}

export enum VotingMethod {
  MAJORITY = 'majority',
  CONSENSUS = 'consensus',
  WEIGHTED = 'weighted',
  DOT_VOTING = 'dot_voting',
  RANKED_CHOICE = 'ranked_choice',
  APPROVAL = 'approval',
  QUADRATIC = 'quadratic',
}

@Entity('ci_sessions')
@Index(['name'], { unique: true })
@Index(['status'])
@Index(['type', 'status'])
@Index(['scheduledAt'])
export class CollaborativeSessionEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ length: 255 })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({
    type: 'enum',
    enum: SessionType,
    default: SessionType.DECISION_MAKING,
  })
  type: SessionType;

  @Column({
    type: 'enum',
    enum: SessionStatus,
    default: SessionStatus.SCHEDULED,
  })
  status: SessionStatus;

  @Column({ type: 'jsonb', nullable: true })
  agenda: Array<{
    id: string;
    title: string;
    description?: string;
    durationMinutes?: number;
    order: number;
    status: 'pending' | 'active' | 'completed' | 'skipped';
    artifacts?: string[]; // artifact IDs
  }>;

  @Column({ type: 'jsonb', nullable: true })
  configuration: {
    maxParticipants?: number;
    allowAnonymous?: boolean;
    requireAuth?: boolean;
    votingEnabled?: boolean;
    defaultVotingMethod?: VotingMethod;
    realTimeCursors?: boolean;
    chatEnabled?: boolean;
    recordingEnabled?: boolean;
    transcriptionEnabled?: boolean;
    aiAssistanceEnabled?: boolean;
    aiModel?: string;
    language?: string;
    timezone?: string;
  };

  @Column({ type: 'jsonb', nullable: true })
  metadata: {
    organizerId?: string;
    organizerName?: string;
    tags?: string[];
    projectId?: string;
    projectName?: string;
    department?: string;
    confidentialityLevel?: 'public' | 'internal' | 'confidential' | 'restricted';
    complianceLabels?: string[];
    documentationUrl?: string;
    meetingLink?: string;
    calendarEventId?: string;
  };

  @Column({ type: 'jsonb', nullable: true })
  statistics: {
    totalParticipants?: number;
    totalArtifacts?: number;
    totalVotes?: number;
    totalComments?: number;
    durationMinutes?: number;
    engagementScore?: number;
    decisionCount?: number;
    actionItemCount?: number;
  };

  @Column({ nullable: true })
  scheduledAt: Date;

  @Column({ nullable: true })
  startedAt: Date;

  @Column({ nullable: true })
  endedAt: Date;

  @Column({ nullable: true })
  actualDurationMinutes: number;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;

  @Column({ nullable: true })
  deletedAt: Date;

  // Relations
  @OneToMany(() => SessionParticipantEntity, (participant) => participant.session)
  participants: SessionParticipantEntity[];

  @OneToMany(() => SessionArtifactEntity, (artifact) => artifact.session)
  artifacts: SessionArtifactEntity[];

  @OneToMany(() => SessionVoteEntity, (vote) => vote.session)
  votes: SessionVoteEntity[];

  @OneToMany(() => SessionCommentEntity, (comment) => comment.session)
  comments: SessionCommentEntity[];

  @OneToMany(() => SessionActivityEntity, (activity) => activity.session)
  activities: SessionActivityEntity[];
}

@Entity('ci_session_participants')
@Index(['sessionId', 'userId'], { unique: true })
@Index(['sessionId', 'role'])
export class SessionParticipantEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'sessionId' })
  sessionId: string;

  @Column({ length: 100, name: 'userId' })
  userId: string;

  @Column({ length: 255, name: 'userName' })
  userName: string;

  @Column({ length: 255, name: 'userEmail', nullable: true })
  userEmail: string;

  @Column({ length: 100, name: 'userAvatar', nullable: true })
  userAvatar: string;

  @Column({
    type: 'enum',
    enum: ParticipantRole,
    default: ParticipantRole.CONTRIBUTOR,
  })
  role: ParticipantRole;

  @Column({ default: true })
  isActive: boolean;

  @Column({ default: false })
  isAnonymous: boolean;

  @Column({ type: 'jsonb', nullable: true })
  permissions: {
    canCreateArtifacts?: boolean;
    canVote?: boolean;
    canComment?: boolean;
    canFacilitate?: boolean;
    canManageParticipants?: boolean;
    canEditAgenda?: boolean;
    canExportData?: boolean;
  };

  @Column({ type: 'jsonb', nullable: true })
  metadata: {
    department?: string;
    title?: string;
    expertise?: string[];
    votingWeight?: number;
  };

  @Column({ nullable: true })
  joinedAt: Date;

  @Column({ nullable: true })
  leftAt: Date;

  @Column({ nullable: true })
  deletedAt: Date | null;

  @Column({ type: 'jsonb', nullable: true })
  presence: {
    status: 'online' | 'away' | 'offline' | 'presenting';
    lastActiveAt: Date;
    cursorPosition?: { x: number; y: number };
    currentArtifactId?: string;
  };

  @CreateDateColumn({ name: 'createdAt' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updatedAt' })
  updatedAt: Date;

  // Relations
  @ManyToOne(() => CollaborativeSessionEntity, (session) => session.participants, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'sessionId' })
  session: CollaborativeSessionEntity;
}

@Entity('ci_session_artifacts')
@Index(['sessionId', 'type'])
@Index(['sessionId', 'status'])
@Index(['sessionId', 'createdBy'])
export class SessionArtifactEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'sessionId' })
  sessionId: string;

  @Column({
    type: 'enum',
    enum: ArtifactType,
  })
  type: ArtifactType;

  @Column({ length: 500 })
  title: string;

  @Column({ type: 'text', nullable: true })
  content: string; // JSON string for structured content

  @Column({
    type: 'enum',
    enum: ArtifactStatus,
    default: ArtifactStatus.DRAFT,
  })
  status: ArtifactStatus;

  @Column({ name: 'createdBy' })
  createdBy: string;

  @Column({ name: 'createdByName' })
  createdByName: string;

  @Column({ type: 'jsonb', nullable: true })
  data: Record<string, any>; // Structured data based on artifact type

  @Column({ type: 'jsonb', nullable: true })
  positioning: {
    x: number;
    y: number;
    width?: number;
    height?: number;
    zIndex?: number;
    pageId?: string;
  };

  @Column({ type: 'jsonb', nullable: true })
  styling: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  metadata: {
    tags?: string[];
    priority?: 'low' | 'medium' | 'high' | 'critical';
    assigneeId?: string;
    assigneeName?: string;
    dueDate?: Date;
    relatedArtifacts?: string[];
    parentArtifactId?: string;
    childArtifactIds?: string[];
    votingEnabled?: boolean;
    votingMethod?: VotingMethod;
    voteOptions?: Array<{ id: string; label: string; description?: string }>;
  };

  @Column({ type: 'jsonb', nullable: true })
  collaboration: {
    lockedBy?: string;
    lockedAt?: Date;
    version: number;
    lastEditedBy?: string;
    lastEditedAt?: Date;
    commentCount?: number;
    reactionCounts?: Record<string, number>;
  };

  @Column({ nullable: true })
  resolvedAt: Date;

  @Column({ nullable: true })
  resolvedBy: string;

  @CreateDateColumn({ name: 'createdAt' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updatedAt' })
  updatedAt: Date;

  @Column({ nullable: true })
  deletedAt: Date;

  // Relations
  @ManyToOne(() => CollaborativeSessionEntity, (session) => session.artifacts, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'sessionId' })
  session: CollaborativeSessionEntity;

  @OneToMany(() => SessionVoteEntity, (vote) => vote.artifact)
  votes: SessionVoteEntity[];

  @OneToMany(() => SessionCommentEntity, (comment) => comment.artifact)
  comments: SessionCommentEntity[];

  @OneToMany(() => ArtifactVersionEntity, (version) => version.artifact)
  versions: ArtifactVersionEntity[];
}

@Entity('ci_artifact_versions')
@Index(['artifactId', 'version'])
export class ArtifactVersionEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'artifactId' })
  artifactId: string;

  @Column()
  version: number;

  @Column({ type: 'text' })
  content: string;

  @Column({ type: 'jsonb', nullable: true })
  data: Record<string, any>;

  @Column({ name: 'createdBy' })
  createdBy: string;

  @Column({ name: 'createdByName' })
  createdByName: string;

  @Column({ type: 'text', nullable: true })
  changeDescription: string;

  @CreateDateColumn({ name: 'createdAt' })
  createdAt: Date;

  // Relations
  @ManyToOne(() => SessionArtifactEntity, (artifact) => artifact.versions, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'artifactId' })
  artifact: SessionArtifactEntity;
}

@Entity('ci_session_votes')
@Index(['sessionId', 'artifactId'])
@Index(['sessionId', 'userId'])
@Index(['artifactId', 'userId'], { unique: true })
export class SessionVoteEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'sessionId' })
  sessionId: string;

  @Column({ name: 'artifactId', nullable: true })
  artifactId: string;

  @Column({ length: 100, name: 'userId' })
  userId: string;

  @Column({ length: 255, name: 'userName' })
  userName: string;

  @Column({ type: 'jsonb' })
  vote: Record<string, any>; // Structure depends on voting method

  @Column({ default: 1 })
  weight: number;

  @Column({ nullable: true })
  comment: string;

  @CreateDateColumn({ name: 'createdAt' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updatedAt' })
  updatedAt: Date;

  // Relations
  @ManyToOne(() => CollaborativeSessionEntity, (session) => session.votes, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'sessionId' })
  session: CollaborativeSessionEntity;

  @ManyToOne(() => SessionArtifactEntity, (artifact) => artifact.votes, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'artifactId' })
  artifact: SessionArtifactEntity;
}

@Entity('ci_session_comments')
@Index(['sessionId', 'artifactId'])
@Index(['sessionId', 'createdBy'])
@Index(['artifactId', 'createdAt'])
export class SessionCommentEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'sessionId' })
  sessionId: string;

  @Column({ name: 'artifactId', nullable: true })
  artifactId: string;

  @Column({ name: 'parentCommentId', nullable: true })
  parentCommentId: string;

  @Column({ length: 100, name: 'createdBy' })
  createdBy: string;

  @Column({ length: 255, name: 'createdByName' })
  createdByName: string;

  @Column({ type: 'text' })
  content: string;

  @Column({ type: 'jsonb', nullable: true })
  mentions: string[]; // user IDs mentioned

  @Column({ type: 'jsonb', nullable: true })
  reactions: Record<string, string[]>; // emoji -> user IDs

  @Column({ default: false })
  isSystem: boolean;

  @CreateDateColumn({ name: 'createdAt' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updatedAt' })
  updatedAt: Date;

  @Column({ nullable: true })
  deletedAt: Date;

  // Relations
  @ManyToOne(() => CollaborativeSessionEntity, (session) => session.comments, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'sessionId' })
  session: CollaborativeSessionEntity;

  @ManyToOne(() => SessionArtifactEntity, (artifact) => artifact.comments, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'artifactId' })
  artifact: SessionArtifactEntity;
}

@Entity('ci_session_activities')
@Index(['sessionId', 'timestamp'])
@Index(['sessionId', 'userId'])
@Index(['sessionId', 'type'])
export class SessionActivityEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'sessionId' })
  sessionId: string;

  @Column({ length: 100, name: 'userId' })
  userId: string;

  @Column({ length: 255, name: 'userName' })
  userName: string;

  @Column({
    type: 'enum',
    enum: [
      'joined',
      'left',
      'artifact_created',
      'artifact_updated',
      'artifact_deleted',
      'artifact_resolved',
      'vote_cast',
      'vote_changed',
      'comment_added',
      'comment_updated',
      'comment_deleted',
      'agenda_updated',
      'role_changed',
      'permission_changed',
      'cursor_moved',
      'presence_changed',
      'recording_started',
      'recording_stopped',
      'ai_suggestion',
      'export',
    ],
  })
  type: string;

  @Column({ type: 'jsonb', nullable: true })
  details: Record<string, any>;

  @Column({ type: 'timestamp with time zone', name: 'timestamp', default: () => 'CURRENT_TIMESTAMP' })
  timestamp: Date;

  // Relations
  @ManyToOne(() => CollaborativeSessionEntity, (session) => session.activities, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'sessionId' })
  session: CollaborativeSessionEntity;
}

@Entity('ci_ai_insights')
@Index(['sessionId', 'type'])
@Index(['sessionId', 'createdAt'])
export class AIInsightEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'sessionId' })
  sessionId: string;

  @Column({
    type: 'enum',
    enum: [
      'summary',
      'action_items',
      'decisions',
      'risks',
      'sentiment',
      'participation',
      'topic_clustering',
      'anomaly_detection',
      'recommendation',
      'conflict_detection',
    ],
  })
  type: string;

  @Column({ length: 500 })
  title: string;

  @Column({ type: 'text' })
  content: string;

  @Column({ type: 'jsonb', nullable: true })
  data: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  sourceArtifacts: string[];

  @Column({ type: 'jsonb', nullable: true })
  confidence: number; // 0-1

  @Column({ default: false })
  acknowledged: boolean;

  @Column({ nullable: true })
  acknowledgedBy: string;

  @Column({ nullable: true })
  acknowledgedAt: Date;

  @CreateDateColumn({ name: 'createdAt' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updatedAt' })
  updatedAt: Date;
}