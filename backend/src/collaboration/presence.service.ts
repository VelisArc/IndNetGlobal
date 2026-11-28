import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, LessThan } from 'typeorm';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { Cron, CronExpression } from '@nestjs/schedule';
import { CollaborationSession } from './entities/collaboration-session.entity';
import { CollaborationParticipant, ParticipantRole, ParticipantStatus } from './entities/collaboration-participant.entity';
import { CursorPosition } from './entities/cursor-position.entity';
import { SelectionRange } from './entities/selection-range.entity';

export interface PresenceUpdate {
  sessionId: string;
  participantId: string;
  userId: string;
  status: ParticipantStatus;
  cursor?: CursorState;
  selection?: SelectionState;
  viewport?: ViewportState;
  deviceInfo?: DeviceInfo;
  timestamp: Date;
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

export interface ParticipantPresence {
  participant: CollaborationParticipant;
  cursor?: CursorPosition;
  selection?: SelectionRange;
  lastUpdate: Date;
  isActive: boolean;
}

export interface SessionPresence {
  sessionId: string;
  participants: Map<string, ParticipantPresence>;
  totalOnline: number;
  totalIdle: number;
  totalOffline: number;
}

@Injectable()
export class PresenceService implements OnModuleInit {
  private readonly logger = new Logger(PresenceService.name);
  private sessionPresence: Map<string, SessionPresence> = new Map();
  private participantSessions: Map<string, Set<string>> = new Map(); // userId -> sessionIds

  constructor(
    @InjectRepository(CollaborationSession)
    private readonly sessionRepository: Repository<CollaborationSession>,
    @InjectRepository(CollaborationParticipant)
    private readonly participantRepository: Repository<CollaborationParticipant>,
    @InjectRepository(CursorPosition)
    private readonly cursorRepository: Repository<CursorPosition>,
    @InjectRepository(SelectionRange)
    private readonly selectionRepository: Repository<SelectionRange>,
    private readonly eventEmitter: EventEmitter2,
  ) {}

  async onModuleInit() {
    this.logger.log('Presence Service initialized');
  }

  // ============ Session Presence Management ============

  async joinSession(
    sessionId: string,
    userId: string,
    userName: string,
    userEmail: string,
    userAvatar: string,
    role: ParticipantRole,
    deviceInfo: DeviceInfo,
    isAnonymous: boolean = false,
    guestName?: string,
    guestColor?: string,
  ): Promise<CollaborationParticipant> {
    let sessionPresence = this.sessionPresence.get(sessionId);
    if (!sessionPresence) {
      sessionPresence = {
        sessionId,
        participants: new Map(),
        totalOnline: 0,
        totalIdle: 0,
        totalOffline: 0,
      };
      this.sessionPresence.set(sessionId, sessionPresence);
    }

    // Check if user already in session
    let participant = await this.participantRepository.findOne({
      where: { sessionId, userId },
    });

    const now = new Date();

    if (participant) {
      // Update existing participant
      participant.status = ParticipantStatus.ONLINE;
      participant.deviceInfo = deviceInfo;
      participant.joinedAt = now;
      participant.lastActiveAt = now;
      participant.lastSeenAt = now;
      participant.isAnonymous = isAnonymous;
      if (guestName) participant.guestName = guestName;
      if (guestColor) participant.guestColor = guestColor;
    } else {
      // Create new participant
      participant = this.participantRepository.create({
        id: `part-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`,
        sessionId,
        userId,
        userName,
        userEmail,
        userAvatar,
        role,
        status: ParticipantStatus.ONLINE,
        deviceInfo,
        joinedAt: now,
        lastActiveAt: now,
        lastSeenAt: now,
        isAnonymous,
        guestName,
        guestColor: guestColor || this.generateParticipantColor(),
        preferences: this.getDefaultPreferences(),
      });
    }

    await this.participantRepository.save(participant);

    // Update in-memory presence
    const presence: ParticipantPresence = {
      participant,
      lastUpdate: now,
      isActive: true,
    };
    sessionPresence.participants.set(participant.id, presence);
    this.updateSessionCounts(sessionPresence);

    // Track user's sessions
    if (!this.participantSessions.has(userId)) {
      this.participantSessions.set(userId, new Set());
    }
    this.participantSessions.get(userId)!.add(sessionId);

    // Emit event
    this.eventEmitter.emit('presence.joined', {
      sessionId,
      participantId: participant.id,
      userId,
      userName,
      role,
    });

    // Notify others in session
    this.broadcastPresenceUpdate(sessionId, {
      type: 'participant_joined',
      participant: this.serializeParticipant(participant),
    }, participant.id);

    return participant;
  }

  async leaveSession(sessionId: string, participantId: string): Promise<void> {
    const sessionPresence = this.sessionPresence.get(sessionId);
    if (!sessionPresence) return;

    const presence = sessionPresence.participants.get(participantId);
    if (!presence) return;

    const now = new Date();
    presence.participant.status = ParticipantStatus.OFFLINE;
    presence.participant.leftAt = now;
    presence.participant.lastSeenAt = now;
    presence.isActive = false;

    await this.participantRepository.save(presence.participant);

    // Update in-memory
    sessionPresence.participants.delete(participantId);
    this.updateSessionCounts(sessionPresence);

    // Remove from user's sessions
    const userId = presence.participant.userId;
    if (this.participantSessions.has(userId)) {
      this.participantSessions.get(userId)!.delete(sessionId);
      if (this.participantSessions.get(userId)!.size === 0) {
        this.participantSessions.delete(userId);
      }
    }

    // Emit event
    this.eventEmitter.emit('presence.left', {
      sessionId,
      participantId,
      userId: presence.participant.userId,
    });

    // Notify others
    this.broadcastPresenceUpdate(sessionId, {
      type: 'participant_left',
      participantId,
      userId: presence.participant.userId,
    }, participantId);
  }

  async updatePresence(
    sessionId: string,
    participantId: string,
    updates: Partial<PresenceUpdate>,
  ): Promise<void> {
    const sessionPresence = this.sessionPresence.get(sessionId);
    if (!sessionPresence) return;

    const presence = sessionPresence.participants.get(participantId);
    if (!presence) return;

    const now = new Date();

    // Update participant in DB
    if (updates.status) {
      presence.participant.status = updates.status;
      if (updates.status === ParticipantStatus.ONLINE) {
        presence.participant.lastActiveAt = now;
      }
    }

    if (updates.cursor) {
      presence.participant.cursor = updates.cursor;
      // Save cursor position
      const cursor = this.cursorRepository.create({
        id: `cursor-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`,
        sessionId,
        participantId,
        position: updates.cursor.position,
        line: updates.cursor.line,
        column: updates.cursor.column,
        x: updates.cursor.x,
        y: updates.cursor.y,
        color: updates.cursor.color,
        label: updates.cursor.label,
        visible: updates.cursor.visible,
      });
      await this.cursorRepository.save(cursor);
      presence.cursor = cursor;
    }

    if (updates.selection) {
      presence.participant.selection = updates.selection;
      // Save selection
      const selection = this.selectionRepository.create({
        id: `sel-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`,
        sessionId,
        participantId,
        start: updates.selection.start,
        end: updates.selection.end,
        startLine: updates.selection.startLine,
        startColumn: updates.selection.startColumn,
        endLine: updates.selection.endLine,
        endColumn: updates.selection.endColumn,
        color: updates.selection.color,
        label: updates.selection.label,
        visible: updates.selection.visible,
      });
      await this.selectionRepository.save(selection);
      presence.selection = selection;
    }

    if (updates.viewport) {
      presence.participant.viewport = updates.viewport;
    }

    if (updates.deviceInfo) {
      presence.participant.deviceInfo = updates.deviceInfo;
    }

    presence.participant.lastActiveAt = now;
    presence.participant.lastSeenAt = now;
    await this.participantRepository.save(presence.participant);

    presence.lastUpdate = now;

    // Broadcast to others
    this.broadcastPresenceUpdate(sessionId, {
      type: 'presence_updated',
      participantId,
      userId: presence.participant.userId,
      status: updates.status,
      cursor: updates.cursor,
      selection: updates.selection,
      viewport: updates.viewport,
    }, participantId);
  }

  // ============ Cursor & Selection Management ============

  async updateCursor(
    sessionId: string,
    participantId: string,
    cursor: CursorState,
  ): Promise<void> {
    await this.updatePresence(sessionId, participantId, { cursor });
  }

  async updateSelection(
    sessionId: string,
    participantId: string,
    selection: SelectionState,
  ): Promise<void> {
    await this.updatePresence(sessionId, participantId, { selection });
  }

  async updateViewport(
    sessionId: string,
    participantId: string,
    viewport: ViewportState,
  ): Promise<void> {
    await this.updatePresence(sessionId, participantId, { viewport });
  }

  // ============ Presence Queries ============

  getSessionPresence(sessionId: string): SessionPresence | undefined {
    return this.sessionPresence.get(sessionId);
  }

  getParticipantPresence(sessionId: string, participantId: string): ParticipantPresence | undefined {
    const sessionPresence = this.sessionPresence.get(sessionId);
    return sessionPresence?.participants.get(participantId);
  }

  getOnlineParticipants(sessionId: string): CollaborationParticipant[] {
    const sessionPresence = this.sessionPresence.get(sessionId);
    if (!sessionPresence) return [];

    return Array.from(sessionPresence.participants.values())
      .filter(p => p.participant.status === ParticipantStatus.ONLINE && p.isActive)
      .map(p => p.participant);
  }

  getParticipantCount(sessionId: string): { online: number; idle: number; offline: number } {
    const sessionPresence = this.sessionPresence.get(sessionId);
    if (!sessionPresence) return { online: 0, idle: 0, offline: 0 };

    return {
      online: sessionPresence.totalOnline,
      idle: sessionPresence.totalIdle,
      offline: sessionPresence.totalOffline,
    };
  }

  getUserSessions(userId: string): string[] {
    return Array.from(this.participantSessions.get(userId) || []);
  }

  isUserInSession(userId: string, sessionId: string): boolean {
    const sessions = this.participantSessions.get(userId);
    return sessions?.has(sessionId) || false;
  }

  // ============ Session Management ============

  async endSession(sessionId: string): Promise<void> {
    const sessionPresence = this.sessionPresence.get(sessionId);
    if (!sessionPresence) return;

    // Notify all participants
    for (const presence of sessionPresence.participants.values()) {
      presence.participant.status = ParticipantStatus.OFFLINE;
      presence.participant.leftAt = new Date();
      await this.participantRepository.save(presence.participant);

      this.eventEmitter.emit('presence.session_ended', {
        sessionId,
        participantId: presence.participant.id,
        userId: presence.participant.userId,
      });
    }

    // Clear in-memory state
    this.sessionPresence.delete(sessionId);

    // Clean up user sessions
    for (const presence of sessionPresence.participants.values()) {
      const userId = presence.participant.userId;
      if (this.participantSessions.has(userId)) {
        this.participantSessions.get(userId)!.delete(sessionId);
        if (this.participantSessions.get(userId)!.size === 0) {
          this.participantSessions.delete(userId);
        }
      }
    }
  }

  // ============ Broadcasting ============

  private broadcastPresenceUpdate(
    sessionId: string,
    update: any,
    excludeParticipantId?: string,
  ): void {
    this.eventEmitter.emit('presence.broadcast', {
      sessionId,
      update,
      excludeParticipantId,
    });
  }

  // ============ Utility ============

  private updateSessionCounts(sessionPresence: SessionPresence): void {
    let online = 0, idle = 0, offline = 0;
    for (const presence of sessionPresence.participants.values()) {
      switch (presence.participant.status) {
        case ParticipantStatus.ONLINE: online++; break;
        case ParticipantStatus.IDLE: idle++; break;
        case ParticipantStatus.OFFLINE:
        case ParticipantStatus.DISCONNECTED: offline++; break;
      }
    }
    sessionPresence.totalOnline = online;
    sessionPresence.totalIdle = idle;
    sessionPresence.totalOffline = offline;
  }

  private serializeParticipant(participant: CollaborationParticipant): any {
    return {
      id: participant.id,
      userId: participant.userId,
      userName: participant.userName,
      userEmail: participant.userEmail,
      userAvatar: participant.userAvatar,
      role: participant.role,
      status: participant.status,
      cursor: participant.cursor,
      selection: participant.selection,
      viewport: participant.viewport,
      joinedAt: participant.joinedAt,
      isAnonymous: participant.isAnonymous,
      guestName: participant.guestName,
      guestColor: participant.guestColor,
    };
  }

  private generateParticipantColor(): string {
    const colors = [
      '#6366f1', '#ec4899', '#10b981', '#f59e0b', '#ef4444',
      '#8b5cf6', '#06b6d4', '#84cc16', '#f97316', '#e11d48',
    ];
    return colors[Math.floor(Math.random() * colors.length)];
  }

  private getDefaultPreferences() {
    return {
      theme: 'light' as const,
      fontSize: 14,
      fontFamily: 'system-ui',
      showCursors: true,
      showSelections: true,
      showPresence: true,
      notifications: {
        mentions: true,
        comments: true,
        edits: true,
        joins: true,
        leaves: true,
      },
      sounds: {
        enabled: true,
        volume: 0.5,
        events: ['mention', 'comment', 'join'],
      },
      autoFollow: true,
      focusMode: false,
    };
  }

  // ============ Cleanup ============

  @Cron(CronExpression.EVERY_5_MINUTES)
  async cleanupStalePresence() {
    const now = new Date();
    const staleThreshold = new Date(now.getTime() - 5 * 60 * 1000); // 5 minutes

    for (const [sessionId, sessionPresence] of this.sessionPresence) {
      const staleParticipants: string[] = [];

      for (const [participantId, presence] of sessionPresence.participants) {
        if (presence.lastUpdate < staleThreshold && presence.participant.status === ParticipantStatus.ONLINE) {
          // Mark as idle
          presence.participant.status = ParticipantStatus.IDLE;
          await this.participantRepository.save(presence.participant);

          this.broadcastPresenceUpdate(sessionId, {
            type: 'participant_idle',
            participantId,
            userId: presence.participant.userId,
          }, participantId);
        }

        // If offline for too long, remove from in-memory
        if (presence.lastUpdate < new Date(now.getTime() - 30 * 60 * 1000)) {
          staleParticipants.push(participantId);
        }
      }

      for (const participantId of staleParticipants) {
        sessionPresence.participants.delete(participantId);
      }

      this.updateSessionCounts(sessionPresence);

      // Clean up empty sessions
      if (sessionPresence.participants.size === 0) {
        this.sessionPresence.delete(sessionId);
      }
    }
  }

  @Cron(CronExpression.EVERY_HOUR)
  async persistPresenceData() {
    // Persist cursor and selection data to database
    for (const [sessionId, sessionPresence] of this.sessionPresence) {
      for (const presence of sessionPresence.participants.values()) {
        if (presence.cursor) {
          // Already saved on update
        }
        if (presence.selection) {
          // Already saved on update
        }
      }
    }
  }
}
