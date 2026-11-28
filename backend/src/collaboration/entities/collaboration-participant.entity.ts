import {
  Entity,
  PrimaryColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
  ManyToOne,
  JoinColumn,
} from 'typeorm';
import { CollaborationSession } from './collaboration-session.entity';

export enum ParticipantRole {
  OWNER = 'owner',
  EDITOR = 'editor',
  COMMENTER = 'commenter',
  VIEWER = 'viewer',
  GUEST = 'guest',
}

export enum ParticipantStatus {
  ONLINE = 'online',
  IDLE = 'idle',
  OFFLINE = 'offline',
  DISCONNECTED = 'disconnected',
}

@Entity('collaboration_participants')
@Index(['sessionId', 'userId'])
@Index(['sessionId', 'status'])
export class CollaborationParticipant {
  @PrimaryColumn('uuid')
  id: string;

  @Column('uuid')
  sessionId: string;

  @ManyToOne(() => CollaborationSession, session => session.participants)
  @JoinColumn({ name: 'sessionId' })
  session: CollaborationSession;

  @Column('uuid')
  userId: string;

  @Column({ type: 'varchar', length: 100, nullable: true })
  userName: string;

  @Column({ type: 'varchar', length: 200, nullable: true })
  userEmail: string;

  @Column({ type: 'varchar', length: 500, nullable: true })
  userAvatar: string;

  @Column({ type: 'enum', enum: ParticipantRole, default: ParticipantRole.VIEWER })
  role: ParticipantRole;

  @Column({ type: 'enum', enum: ParticipantStatus, default: ParticipantStatus.OFFLINE })
  status: ParticipantStatus;

  @Column('jsonb', { nullable: true })
  cursor: CursorState;

  @Column('jsonb', { nullable: true })
  selection: SelectionState;

  @Column('jsonb', { nullable: true })
  viewport: ViewportState;

  @Column('jsonb', { nullable: true })
  deviceInfo: DeviceInfo;

  @Column('jsonb', { nullable: true })
  preferences: ParticipantPreferences;

  @Column('timestamp', { nullable: true })
  joinedAt: Date;

  @Column('timestamp', { nullable: true })
  leftAt: Date;

  @Column('timestamp', { nullable: true })
  lastActiveAt: Date;

  @Column('timestamp', { nullable: true })
  lastSeenAt: Date;

  @Column('int', { default: 0 })
  operationCount: number;

  @Column('int', { default: 0 })
  commentCount: number;

  @Column('int', { default: 0 })
  timeSpentSeconds: number;

  @Column('boolean', { default: false })
  isAnonymous: boolean;

  @Column({ type: 'varchar', length: 100, nullable: true })
  guestName: string;

  @Column({ type: 'varchar', length: 100, nullable: true })
  guestColor: string;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}

export interface CursorState {
  position: number;
  line?: number;
  column?: number;
  x?: number;
  y?: number;
  color: string;
  label: string;
  visible: boolean;
  lastUpdate?: Date;
}

export interface SelectionState {
  start: number;
  end: number;
  startLine?: number;
  startColumn?: number;
  endLine?: number;
  endColumn?: number;
  color: string;
  label: string;
  visible: boolean;
  lastUpdate?: Date;
}

export interface ViewportState {
  scrollTop: number;
  scrollLeft: number;
  width: number;
  height: number;
  zoom: number;
  centerX?: number;
  centerY?: number;
}

export interface DeviceInfo {
  userAgent: string;
  platform: string;
  browser: string;
  version: string;
  screenWidth: number;
  screenHeight: number;
  devicePixelRatio: number;
  isMobile: boolean;
  isTablet: boolean;
  timezone: string;
  locale: string;
}

export interface ParticipantPreferences {
  theme: 'light' | 'dark' | 'auto';
  fontSize: number;
  fontFamily: string;
  showCursors: boolean;
  showSelections: boolean;
  showPresence: boolean;
  notifications: {
    mentions: boolean;
    comments: boolean;
    edits: boolean;
    joins: boolean;
    leaves: boolean;
  };
  sounds: {
    enabled: boolean;
    volume: number;
    events: string[];
  };
  autoFollow: boolean;
  focusMode: boolean;
}
