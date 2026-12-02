import {
  Injectable,
  Logger,
  NotFoundException,
  BadRequestException,
  ForbiddenException,
  ConflictException,
  Inject,
  forwardRef,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, In, Between, MoreThanOrEqual, LessThanOrEqual } from 'typeorm';
import { ConfigService } from '@nestjs/config';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { Cron, CronExpression } from '@nestjs/schedule';
import * as crypto from 'crypto';

import {
  CollaborationSession,
  CollaborationParticipant,
  CollaborationOperation,
  CollaborationComment,
  CollaborationPresenceEvent,
  CollaborationVersion,
  CollaborationWhiteboard,
  CollaborationChatMessage,
  CollaborationSessionType,
  SessionStatus,
  ParticipantRole,
  ParticipantStatus,
  OperationType,
  CommentStatus,
  CommentType,
  PresenceEventType,
} from '../entities/realtime-collaboration.entity';

import {
  CreateSessionDto,
  UpdateSessionDto,
  JoinSessionDto,
  CreateCommentDto,
  UpdateCommentDto,
  CreateWhiteboardDto,
  SendChatMessageDto,
  SessionQueryDto,
  ParticipantQueryDto,
  OperationQueryDto,
  CommentQueryDto,
  SessionResponseDto,
  ParticipantResponseDto,
  OperationResponseDto,
  CommentResponseDto,
  WhiteboardResponseDto,
  ChatMessageResponseDto,
  PaginatedResponseDto,
} from '../dto/realtime-collaboration.dto';

import { AuthService } from '../../auth/services/auth.service';
import { NotificationsService } from '../../notifications/notifications.service';

@Injectable()
export class RealtimeCollaborationService {
  private readonly logger = new Logger(RealtimeCollaborationService.name);
  private readonly sessionConnections = new Map<string, Map<string, any>>(); // sessionId -> participantId -> connection info
  private readonly operationBuffers = new Map<string, any[]>(); // sessionId -> pending operations

  constructor(
    @InjectRepository(CollaborationSession)
    private readonly sessionRepository: Repository<CollaborationSession>,

    @InjectRepository(CollaborationParticipant)
    private readonly participantRepository: Repository<CollaborationParticipant>,

    @InjectRepository(CollaborationOperation)
    private readonly operationRepository: Repository<CollaborationOperation>,

    @InjectRepository(CollaborationComment)
    private readonly commentRepository: Repository<CollaborationComment>,

    @InjectRepository(CollaborationPresenceEvent)
    private readonly presenceRepository: Repository<CollaborationPresenceEvent>,

    @InjectRepository(CollaborationVersion)
    private readonly versionRepository: Repository<CollaborationVersion>,

    @InjectRepository(CollaborationWhiteboard)
    private readonly whiteboardRepository: Repository<CollaborationWhiteboard>,

    @InjectRepository(CollaborationChatMessage)
    private readonly chatRepository: Repository<CollaborationChatMessage>,

    private readonly configService: ConfigService,
    private readonly eventEmitter: EventEmitter2,
    private readonly authService: AuthService,
    private readonly notificationsService: NotificationsService,
  ) {}

  // ==================== SESSION MANAGEMENT ====================

  async createSession(
    createDto: CreateSessionDto,
    organizationId: string,
    userId: string,
  ): Promise<SessionResponseDto> {
    const session = this.sessionRepository.create({
      ...createDto,
      organizationId,
      createdById: userId,
      status: SessionStatus.ACTIVE,
      document: {
        content: createDto.initialContent || {},
        version: 0,
        format: createDto.format || 'json',
        encoding: 'utf-8',
        size: 0,
        checksum: '',
        language: createDto.language || null,
        schema: createDto.schema || null,
      },
      ot: {
        algorithm: 'json',
        serverRevision: 0,
        clientRevisions: {},
        pendingOperations: [],
        history: [],
        maxHistorySize: 10000,
        gcThreshold: 1000,
        transformFunction: null,
      },
      crdt: {
        enabled: false,
        type: 'yjs',
        documentState: null,
        awarenessState: {},
        persistence: {
          enabled: true,
          provider: 'websocket',
          config: {},
        },
      },
      settings: {
        maxParticipants: 50,
        allowAnonymous: false,
        requireAuthentication: true,
        readOnly: false,
        allowComments: true,
        allowSuggestions: true,
        trackChanges: true,
        autoSave: true,
        autoSaveIntervalMs: 30000,
        conflictResolution: 'operational_transform',
        permissions: {
          canEdit: [ParticipantRole.OWNER, ParticipantRole.EDITOR],
          canComment: [ParticipantRole.OWNER, ParticipantRole.EDITOR, ParticipantRole.COMMENTER],
          canViewHistory: [ParticipantRole.OWNER, ParticipantRole.EDITOR, ParticipantRole.COMMENTER, ParticipantRole.VIEWER],
          canManageParticipants: [ParticipantRole.OWNER],
          canExport: [ParticipantRole.OWNER, ParticipantRole.EDITOR, ParticipantRole.COMMENTER, ParticipantRole.VIEWER],
          canPresent: [ParticipantRole.OWNER, ParticipantRole.PRESENTER],
        },
        features: {
          cursors: true,
          selections: true,
          presence: true,
          chat: true,
          voice: false,
          video: false,
          screenShare: false,
          whiteboard: createDto.type === CollaborationSessionType.WHITEBOARD,
          annotations: true,
          versionHistory: true,
          export: true,
          print: true,
          copyPaste: true,
          undoRedo: true,
          findReplace: true,
          spellCheck: true,
          autoComplete: true,
          snippets: false,
          templates: false,
        },
        ...createDto.settings,
      },
      ui: {
        theme: 'light',
        language: 'en',
        timezone: 'UTC',
        fontSize: 14,
        fontFamily: 'system-ui',
        lineHeight: 1.5,
        showLineNumbers: true,
        showMinimap: false,
        wordWrap: true,
        tabSize: 2,
        indentSize: 2,
        colorScheme: {},
        customCSS: null,
      },
      integrations: createDto.integrations || {},
      participantCount: 0,
      operationCount: 0,
      commentCount: 0,
      lastActivityAt: new Date(),
    });

    const saved = await this.sessionRepository.save(session);

    // Add creator as owner
    await this.addParticipant(saved.id, {
      userId,
      role: ParticipantRole.OWNER,
    }, organizationId, userId);

    // Create whiteboard if needed
    if (createDto.type === CollaborationSessionType.WHITEBOARD) {
      await this.createWhiteboard(saved.id, organizationId, userId);
    }

    this.eventEmitter.emit('session.created', {
      sessionId: saved.id,
      organizationId,
      userId,
    });

    return this.mapSessionToResponse(saved);
  }

  async getSession(id: string, organizationId: string): Promise<SessionResponseDto> {
    const session = await this.sessionRepository.findOne({
      where: { id, organizationId },
    });

    if (!session) {
      throw new NotFoundException(`Session ${id} not found`);
    }

    return this.mapSessionToResponse(session);
  }

  async getSessions(query: SessionQueryDto, organizationId: string): Promise<PaginatedResponseDto<SessionResponseDto>> {
    const { search, type, status, resourceType, resourceId, page = 1, limit = 20, sortBy = 'createdAt', sortOrder = 'DESC' } = query;

    const qb = this.sessionRepository.createQueryBuilder('session')
      .where('session.organizationId = :organizationId', { organizationId })
      .andWhere('session.deletedAt IS NULL');

    if (search) {
      qb.andWhere('(session.name ILIKE :search OR session.description ILIKE :search)', { search: `%${search}%` });
    }

    if (type) {
      qb.andWhere('session.type = :type', { type });
    }

    if (status) {
      qb.andWhere('session.status = :status', { status });
    }

    if (resourceType) {
      qb.andWhere('session.resourceType = :resourceType', { resourceType });
    }

    if (resourceId) {
      qb.andWhere('session.resourceId = :resourceId', { resourceId });
    }

    qb.orderBy(`session.${sortBy}`, sortOrder)
      .skip((page - 1) * limit)
      .take(limit);

    const [sessions, total] = await qb.getManyAndCount();

    return {
      data: sessions.map(this.mapSessionToResponse),
      total,
      page,
      limit,
      totalPages: Math.ceil(total / limit),
    };
  }

  async updateSession(
    id: string,
    updateDto: UpdateSessionDto,
    organizationId: string,
    userId: string,
  ): Promise<SessionResponseDto> {
    const session = await this.sessionRepository.findOne({ where: { id, organizationId } });
    if (!session) {
      throw new NotFoundException(`Session ${id} not found`);
    }

    // Check permissions
    const participant = await this.participantRepository.findOne({
      where: { sessionId: id, userId, organizationId },
    });
    if (!participant || ![ParticipantRole.OWNER, ParticipantRole.EDITOR].includes(participant.role)) {
      throw new ForbiddenException('Not authorized to update this session');
    }

    Object.assign(session, updateDto);
    session.lastActivityAt = new Date();
    const saved = await this.sessionRepository.save(session);

    this.eventEmitter.emit('session.updated', {
      sessionId: saved.id,
      organizationId,
      userId,
    });

    return this.mapSessionToResponse(saved);
  }

  async endSession(id: string, organizationId: string, userId: string): Promise<SessionResponseDto> {
    const session = await this.sessionRepository.findOne({ where: { id, organizationId } });
    if (!session) {
      throw new NotFoundException(`Session ${id} not found`);
    }

    const participant = await this.participantRepository.findOne({
      where: { sessionId: id, userId, organizationId },
    });
    if (!participant || participant.role !== ParticipantRole.OWNER) {
      throw new ForbiddenException('Only the session owner can end the session');
    }

    session.status = SessionStatus.ENDED;
    session.endedAt = new Date();
    await this.sessionRepository.save(session);

    // Mark all participants as left
    await this.participantRepository
      .createQueryBuilder()
      .update(CollaborationParticipant)
      .set({ leftAt: new Date(), status: ParticipantStatus.OFFLINE })
      .where('sessionId = :sessionId', { sessionId: id })
      .execute();

    // Clean up connections
    this.sessionConnections.delete(id);
    this.operationBuffers.delete(id);

    this.eventEmitter.emit('session.ended', {
      sessionId: id,
      organizationId,
      userId,
    });

    return this.mapSessionToResponse(session);
  }

  async pauseSession(id: string, organizationId: string, userId: string): Promise<SessionResponseDto> {
    const session = await this.sessionRepository.findOne({ where: { id, organizationId } });
    if (!session) {
      throw new NotFoundException(`Session ${id} not found`);
    }

    const participant = await this.participantRepository.findOne({
      where: { sessionId: id, userId, organizationId },
    });
    if (!participant || ![ParticipantRole.OWNER, ParticipantRole.EDITOR].includes(participant.role)) {
      throw new ForbiddenException('Not authorized to pause this session');
    }

    session.status = SessionStatus.PAUSED;
    await this.sessionRepository.save(session);

    this.eventEmitter.emit('session.paused', {
      sessionId: id,
      organizationId,
      userId,
    });

    return this.mapSessionToResponse(session);
  }

  // ==================== PARTICIPANT MANAGEMENT ====================

  async addParticipant(
    sessionId: string,
    participantDto: { userId: string; role?: ParticipantRole },
    organizationId: string,
    _addedByUserId: string,
  ): Promise<ParticipantResponseDto> {
    return this.joinSession(
      sessionId,
      { role: participantDto.role || ParticipantRole.VIEWER },
      organizationId,
      participantDto.userId,
    );
  }

  async joinSession(
    sessionId: string,
    joinDto: JoinSessionDto,
    organizationId: string,
    userId: string,
  ): Promise<ParticipantResponseDto> {
    const session = await this.sessionRepository.findOne({ where: { id: sessionId, organizationId } });
    if (!session) {
      throw new NotFoundException(`Session ${sessionId} not found`);
    }

    if (session.status !== SessionStatus.ACTIVE) {
      throw new BadRequestException('Session is not active');
    }

    // Check if already joined
    let participant = await this.participantRepository.findOne({
      where: { sessionId, userId, organizationId },
    });

    if (participant) {
      // Rejoin
      participant.status = ParticipantStatus.ONLINE;
      participant.joinedAt = new Date();
      participant.stats.joinsCount += 1;
      participant.stats.lastJoinAt = new Date().toISOString();
    } else {
      // Check max participants
      const currentCount = await this.participantRepository.count({
        where: { sessionId, status: In([ParticipantStatus.ONLINE, ParticipantStatus.AWAY]) },
      });
      if (currentCount >= session.settings.maxParticipants) {
        throw new BadRequestException('Session has reached maximum participants');
      }

      participant = this.participantRepository.create({
        sessionId,
        organizationId,
        userId,
        role: joinDto.role || ParticipantRole.VIEWER,
        status: ParticipantStatus.ONLINE,
        permissions: this.getDefaultPermissions(joinDto.role || ParticipantRole.VIEWER),
        presence: {
          cursor: { position: null, selection: null, color: this.generateColor(), label: '', visible: true },
          viewport: null,
          activity: { lastEvent: 'join', lastEventAt: new Date().toISOString(), idleSince: null, typing: false, typingAt: null, focusedElement: null },
          device: joinDto.device || null,
          connection: { quality: 'excellent', latency: 0, reconnectCount: 0, lastPingAt: new Date().toISOString() },
        },
        stats: {
          operationsSent: 0,
          operationsReceived: 0,
          commentsCreated: 0,
          commentsResolved: 0,
          timeSpentMs: 0,
          activeTimeMs: 0,
          idleTimeMs: 0,
          joinsCount: 1,
          lastJoinAt: new Date().toISOString(),
          lastLeaveAt: null,
        },
        joinedAt: new Date(),
      });
    }

    const saved = await this.participantRepository.save(participant);

    // Update session participant count
    session.participantCount = await this.participantRepository.count({
      where: { sessionId, status: In([ParticipantStatus.ONLINE, ParticipantStatus.AWAY]) },
    });
    await this.sessionRepository.save(session);

    // Broadcast presence event
    await this.broadcastPresenceEvent(sessionId, participant.id, PresenceEventType.JOIN, { userId });

    this.eventEmitter.emit('session.participant.joined', {
      sessionId,
      participantId: saved.id,
      userId,
      organizationId,
    });

    return this.mapParticipantToResponse(saved);
  }

  async leaveSession(sessionId: string, organizationId: string, userId: string): Promise<void> {
    const participant = await this.participantRepository.findOne({
      where: { sessionId, userId, organizationId },
    });
    if (!participant) {
      return; // Already left
    }

    participant.status = ParticipantStatus.OFFLINE;
    participant.leftAt = new Date();
    participant.stats.lastLeaveAt = new Date().toISOString();
    await this.participantRepository.save(participant);

    // Update session participant count
    const session = await this.sessionRepository.findOne({ where: { id: sessionId } });
    if (session) {
      session.participantCount = await this.participantRepository.count({
        where: { sessionId, status: In([ParticipantStatus.ONLINE, ParticipantStatus.AWAY]) },
      });
      await this.sessionRepository.save(session);
    }

    // Broadcast presence event
    await this.broadcastPresenceEvent(sessionId, participant.id, PresenceEventType.LEAVE, { userId });

    this.eventEmitter.emit('session.participant.left', {
      sessionId,
      participantId: participant.id,
      userId,
      organizationId,
    });
  }

  async updateParticipantRole(
    sessionId: string,
    targetUserId: string,
    role: ParticipantRole,
    organizationId: string,
    userId: string,
  ): Promise<ParticipantResponseDto> {
    const session = await this.sessionRepository.findOne({ where: { id: sessionId, organizationId } });
    if (!session) {
      throw new NotFoundException(`Session ${sessionId} not found`);
    }

    const requester = await this.participantRepository.findOne({
      where: { sessionId, userId, organizationId },
    });
    if (!requester || requester.role !== ParticipantRole.OWNER) {
      throw new ForbiddenException('Only the session owner can change roles');
    }

    const target = await this.participantRepository.findOne({
      where: { sessionId, userId: targetUserId, organizationId },
    });
    if (!target) {
      throw new NotFoundException('Participant not found');
    }

    if (target.role === ParticipantRole.OWNER) {
      throw new BadRequestException('Cannot change owner role');
    }

    target.role = role;
    target.permissions = this.getDefaultPermissions(role);
    const saved = await this.participantRepository.save(target);

    this.eventEmitter.emit('session.participant.role_changed', {
      sessionId,
      participantId: saved.id,
      newRole: role,
      organizationId,
      userId,
    });

    return this.mapParticipantToResponse(saved);
  }

  async removeParticipant(
    sessionId: string,
    targetUserId: string,
    organizationId: string,
    userId: string,
  ): Promise<void> {
    const requester = await this.participantRepository.findOne({
      where: { sessionId, userId, organizationId },
    });
    if (!requester || requester.role !== ParticipantRole.OWNER) {
      throw new ForbiddenException('Only the session owner can remove participants');
    }

    const target = await this.participantRepository.findOne({
      where: { sessionId, userId: targetUserId, organizationId },
    });
    if (!target) {
      throw new NotFoundException('Participant not found');
    }

    if (target.role === ParticipantRole.OWNER) {
      throw new BadRequestException('Cannot remove the owner');
    }

    await this.participantRepository.remove(target);

    // Update session participant count
    const session = await this.sessionRepository.findOne({ where: { id: sessionId } });
    if (session) {
      session.participantCount = await this.participantRepository.count({
        where: { sessionId, status: In([ParticipantStatus.ONLINE, ParticipantStatus.AWAY]) },
      });
      await this.sessionRepository.save(session);
    }

    // Broadcast presence event
    await this.broadcastPresenceEvent(sessionId, target.id, PresenceEventType.LEAVE, { userId: targetUserId, removed: true });

    this.eventEmitter.emit('session.participant.removed', {
      sessionId,
      removedUserId: targetUserId,
      organizationId,
      userId,
    });
  }

  async getParticipants(sessionId: string, organizationId: string, query?: ParticipantQueryDto): Promise<ParticipantResponseDto[]> {
    const qb = this.participantRepository.createQueryBuilder('participant')
      .where('participant.sessionId = :sessionId', { sessionId })
      .andWhere('participant.organizationId = :organizationId', { organizationId });

    if (query?.status) {
      qb.andWhere('participant.status = :status', { status: query.status });
    }

    if (query?.role) {
      qb.andWhere('participant.role = :role', { role: query.role });
    }

    const participants = await qb.orderBy('participant.joinedAt', 'ASC').getMany();
    return participants.map(this.mapParticipantToResponse);
  }

  private getDefaultPermissions(role: ParticipantRole): any {
    const basePermissions = {
      canEdit: false,
      canComment: false,
      canSuggest: false,
      canViewHistory: false,
      canManageParticipants: false,
      canExport: false,
      canPresent: false,
      canAnnotate: false,
      custom: {},
    };

    switch (role) {
      case ParticipantRole.OWNER:
        return { ...basePermissions, canEdit: true, canComment: true, canSuggest: true, canViewHistory: true, canManageParticipants: true, canExport: true, canPresent: true, canAnnotate: true };
      case ParticipantRole.EDITOR:
        return { ...basePermissions, canEdit: true, canComment: true, canSuggest: true, canViewHistory: true, canExport: true };
      case ParticipantRole.COMMENTER:
        return { ...basePermissions, canComment: true, canSuggest: true, canViewHistory: true, canExport: true };
      case ParticipantRole.VIEWER:
        return { ...basePermissions, canViewHistory: true, canExport: true };
      case ParticipantRole.PRESENTER:
        return { ...basePermissions, canViewHistory: true, canExport: true, canPresent: true };
      default:
        return basePermissions;
    }
  }

  private generateColor(): string {
    const colors = ['#FF6B6B', '#4ECDC4', '#45B7D1', '#FFBE0B', '#FB5607', '#8338EC', '#3A86FF', '#06D6A0'];
    return colors[Math.floor(Math.random() * colors.length)];
  }

  // ==================== OPERATIONAL TRANSFORM ====================

  async applyOperation(
    sessionId: string,
    participantId: string,
    operations: any[],
    clientRevision: number,
    organizationId: string,
    userId: string,
  ): Promise<{ serverRevision: number; transformedOperations: any[] }> {
    const session = await this.sessionRepository.findOne({ where: { id: sessionId, organizationId } });
    if (!session) {
      throw new NotFoundException(`Session ${sessionId} not found`);
    }

    const participant = await this.participantRepository.findOne({ where: { id: participantId, sessionId, organizationId } });
    if (!participant) {
      throw new NotFoundException('Participant not found');
    }

    if (!participant.permissions.canEdit) {
      throw new ForbiddenException('Participant does not have edit permission');
    }

    if (session.status !== SessionStatus.ACTIVE) {
      throw new BadRequestException('Session is not active');
    }

    const ot = session.ot;
    let transformedOps = operations;

    // Transform against concurrent operations
    if (clientRevision < ot.serverRevision) {
      const concurrentOps = ot.history.slice(clientRevision);
      for (const histOp of concurrentOps) {
        transformedOps = this.transformOperations(transformedOps, histOp.operations);
      }
    }

    // Apply operations to document
    const newContent = this.applyOperationsToDocument(session.document.content, transformedOps);
    const newRevision = ot.serverRevision + 1;

    // Update session
    session.document.content = newContent;
    session.document.version = newRevision;
    session.document.size = JSON.stringify(newContent).length;
    session.document.checksum = crypto.createHash('md5').update(JSON.stringify(newContent)).digest('hex');
    session.ot.serverRevision = newRevision;
    session.ot.clientRevisions[participantId] = newRevision;
    session.ot.history.push({
      revision: newRevision,
      clientId: participantId,
      operations: transformedOps,
      timestamp: new Date().toISOString(),
      author: userId,
    });

    // Trim history
    if (session.ot.history.length > session.ot.maxHistorySize) {
      session.ot.history = session.ot.history.slice(-session.ot.maxHistorySize);
    }

    // Garbage collection
    if (session.ot.history.length > session.ot.gcThreshold) {
      this.garbageCollectHistory(session);
    }

    await this.sessionRepository.save(session);

    // Record operation
    const operation = this.operationRepository.create({
      sessionId,
      organizationId,
      clientId: participantId,
      participantId,
      revision: newRevision,
      operations: transformedOps,
      baseOperations: operations,
      transformedOperations: transformedOps,
      acknowledged: true,
      applied: true,
      context: {
        documentVersion: newRevision - 1,
        documentLength: session.document.size,
        concurrentOps: Math.max(0, ot.serverRevision - clientRevision),
        transformTimeMs: 0,
        applyTimeMs: 0,
      },
      timestamp: new Date(),
    });

    await this.operationRepository.save(operation);

    // Update participant stats
    participant.stats.operationsSent += 1;
    await this.participantRepository.save(participant);

    // Update session stats
    session.operationCount += 1;
    session.lastActivityAt = new Date();
    await this.sessionRepository.save(session);

    // Broadcast to other participants
    this.broadcastOperation(sessionId, participantId, transformedOps, newRevision);

    this.eventEmitter.emit('session.operation.applied', {
      sessionId,
      participantId,
      revision: newRevision,
      organizationId,
      userId,
    });

    return { serverRevision: newRevision, transformedOperations: transformedOps };
  }

  private transformOperations(ops1: any[], ops2: any[]): any[] {
    // Operational Transform implementation
    // This is a simplified version - real implementation would be more complex
    return ops1; // Placeholder
  }

  private applyOperationsToDocument(content: any, operations: any[]): any {
    // Apply operations to document content
    // This would use a proper OT library like ShareDB or custom implementation
    return content; // Placeholder
  }

  private garbageCollectHistory(session: CollaborationSession): void {
    // Keep only recent history
    const keepFrom = session.ot.serverRevision - session.ot.gcThreshold;
    session.ot.history = session.ot.history.filter(h => h.revision > keepFrom);
  }

  private broadcastOperation(sessionId: string, fromParticipantId: string, operations: any[], revision: number): void {
    // Broadcast to WebSocket connections
    const connections = this.sessionConnections.get(sessionId);
    if (connections) {
      for (const [participantId, connection] of connections.entries()) {
        if (participantId !== fromParticipantId) {
          // Send operation to participant
        }
      }
    }
  }

  // ==================== COMMENTS ====================

  async createComment(
    sessionId: string,
    createDto: CreateCommentDto,
    organizationId: string,
    userId: string,
  ): Promise<CommentResponseDto> {
    const session = await this.sessionRepository.findOne({ where: { id: sessionId, organizationId } });
    if (!session) {
      throw new NotFoundException(`Session ${sessionId} not found`);
    }

    if (!session.settings.allowComments) {
      throw new BadRequestException('Comments are not allowed in this session');
    }

    const participant = await this.participantRepository.findOne({
      where: { sessionId, userId, organizationId },
    });
    if (!participant || !participant.permissions.canComment) {
      throw new ForbiddenException('You do not have permission to comment');
    }

    const comment = this.commentRepository.create({
      sessionId,
      organizationId,
      threadId: createDto.threadId,
      parentId: createDto.parentId,
      authorId: userId,
      content: createDto.content,
      contentRich: createDto.contentRich || { format: 'markdown', nodes: [] },
      type: createDto.type || CommentType.GENERAL,
      status: CommentStatus.OPEN,
      anchor: createDto.anchor,
      mentions: createDto.mentions || [],
      attachments: createDto.attachments || [],
      reactions: {},
      assignment: createDto.assignment || {},
      formatting: createDto.formatting || {},
      replyCount: 0,
    });

    const saved = await this.commentRepository.save(comment);

    // Update parent reply count
    if (createDto.parentId) {
      await this.commentRepository.increment({ id: createDto.parentId }, 'replyCount', 1);
    }

    // Update session comment count
    session.commentCount += 1;
    await this.sessionRepository.save(session);

    // Update participant stats
    participant.stats.commentsCreated += 1;
    await this.participantRepository.save(participant);

    // Notify mentions
    for (const mention of createDto.mentions || []) {
      this.notificationsService.createNotification({
        userId: mention.userId,
        type: 'comment_mention',
        title: 'You were mentioned in a comment',
        body: `${participant.user?.first_name || 'Someone'} mentioned you in a comment`,
        priority: 'normal',
        action_data: { sessionId, commentId: saved.id },
      });
    }

    this.eventEmitter.emit('session.comment.created', {
      commentId: saved.id,
      sessionId,
      organizationId,
      userId,
    });

    return this.mapCommentToResponse(saved);
  }

  async getComments(sessionId: string, organizationId: string, query?: CommentQueryDto): Promise<CommentResponseDto[]> {
    const qb = this.commentRepository.createQueryBuilder('comment')
      .where('comment.sessionId = :sessionId', { sessionId })
      .andWhere('comment.organizationId = :organizationId', { organizationId })
      .andWhere('comment.deletedAt IS NULL');

    if (query?.threadId) {
      qb.andWhere('comment.threadId = :threadId', { threadId: query.threadId });
    }

    if (query?.status) {
      qb.andWhere('comment.status = :status', { status: query.status });
    }

    if (query?.authorId) {
      qb.andWhere('comment.authorId = :authorId', { authorId: query.authorId });
    }

    const comments = await qb.orderBy('comment.createdAt', 'ASC').getMany();
    return comments.map(this.mapCommentToResponse);
  }

  async updateComment(
    commentId: string,
    updateDto: UpdateCommentDto,
    organizationId: string,
    userId: string,
  ): Promise<CommentResponseDto> {
    const comment = await this.commentRepository.findOne({ where: { id: commentId, organizationId } });
    if (!comment) {
      throw new NotFoundException(`Comment ${commentId} not found`);
    }

    if (comment.authorId !== userId) {
      throw new ForbiddenException('You can only edit your own comments');
    }

    comment.content = updateDto.content || comment.content;
    comment.contentRich = updateDto.contentRich || comment.contentRich;
    comment.editedAt = new Date();
    if (updateDto.formatting) {
      comment.formatting = {
        bold: updateDto.formatting.bold ?? comment.formatting?.bold ?? false,
        italic: updateDto.formatting.italic ?? comment.formatting?.italic ?? false,
        strikethrough: updateDto.formatting.strikethrough ?? comment.formatting?.strikethrough ?? false,
        code: updateDto.formatting.code ?? comment.formatting?.code ?? false,
        link: updateDto.formatting.link !== undefined ? updateDto.formatting.link : (comment.formatting?.link ?? null),
      };
    }

    const saved = await this.commentRepository.save(comment);
    return this.mapCommentToResponse(saved);
  }

  async resolveComment(
    commentId: string,
    organizationId: string,
    userId: string,
    resolution?: string,
  ): Promise<CommentResponseDto> {
    const comment = await this.commentRepository.findOne({ where: { id: commentId, organizationId } });
    if (!comment) {
      throw new NotFoundException(`Comment ${commentId} not found`);
    }

    // Check permissions - author, thread participants, or session owner/editor can resolve
    const participant = await this.participantRepository.findOne({
      where: { sessionId: comment.sessionId, userId, organizationId },
    });
    if (!participant || (![ParticipantRole.OWNER, ParticipantRole.EDITOR].includes(participant.role) && comment.authorId !== userId)) {
      throw new ForbiddenException('Not authorized to resolve this comment');
    }

    comment.status = CommentStatus.RESOLVED;
    comment.resolvedAt = new Date();
    comment.resolution = {
      resolvedBy: userId,
      resolvedAt: new Date().toISOString(),
      resolution: resolution || 'Resolved',
      actionTaken: resolution || 'Marked as resolved',
    };

    const saved = await this.commentRepository.save(comment);

    // Update participant stats
    const resolver = await this.participantRepository.findOne({ where: { sessionId: comment.sessionId, userId, organizationId } });
    if (resolver) {
      resolver.stats.commentsResolved += 1;
      await this.participantRepository.save(resolver);
    }

    this.eventEmitter.emit('session.comment.resolved', {
      commentId: saved.id,
      sessionId: comment.sessionId,
      organizationId,
      userId,
    });

    return this.mapCommentToResponse(saved);
  }

  async addReaction(
    commentId: string,
    emoji: string,
    organizationId: string,
    userId: string,
  ): Promise<CommentResponseDto> {
    const comment = await this.commentRepository.findOne({ where: { id: commentId, organizationId } });
    if (!comment) {
      throw new NotFoundException(`Comment ${commentId} not found`);
    }

    if (!comment.reactions[emoji]) {
      comment.reactions[emoji] = [];
    }

    const existing = comment.reactions[emoji].find(r => r.userId === userId);
    if (existing) {
      // Remove reaction
      comment.reactions[emoji] = comment.reactions[emoji].filter(r => r.userId !== userId);
      if (comment.reactions[emoji].length === 0) {
        delete comment.reactions[emoji];
      }
    } else {
      // Add reaction
      comment.reactions[emoji].push({
        userId,
        emoji,
        timestamp: new Date().toISOString(),
      });
    }

    const saved = await this.commentRepository.save(comment);
    return this.mapCommentToResponse(saved);
  }

  // ==================== WHITEBOARD ====================

  async createWhiteboard(
    sessionId: string,
    organizationId: string,
    userId: string,
  ): Promise<WhiteboardResponseDto> {
    const session = await this.sessionRepository.findOne({ where: { id: sessionId, organizationId } });
    if (!session) {
      throw new NotFoundException(`Session ${sessionId} not found`);
    }

    const existing = await this.whiteboardRepository.findOne({ where: { sessionId } });
    if (existing) {
      return this.mapWhiteboardToResponse(existing);
    }

    const whiteboard = this.whiteboardRepository.create({
      sessionId,
      organizationId,
      canvas: {
        width: 1920,
        height: 1080,
        backgroundColor: '#ffffff',
        grid: { enabled: true, size: 20, color: '#e0e0e0', opacity: 0.5 },
        zoom: { min: 0.1, max: 10, default: 1 },
        viewport: { x: 0, y: 0, zoom: 1 },
      },
      objects: [],
      templates: [],
      stencils: [],
      layers: [{
        id: 'default',
        name: 'Layer 1',
        visible: true,
        locked: false,
        opacity: 1,
        zIndex: 0,
        objects: [],
      }],
      history: {
        undoStack: [],
        redoStack: [],
        maxSize: 100,
      },
    });

    const saved = await this.whiteboardRepository.save(whiteboard);
    return this.mapWhiteboardToResponse(saved);
  }

  async getWhiteboard(sessionId: string, organizationId: string): Promise<WhiteboardResponseDto> {
    const whiteboard = await this.whiteboardRepository.findOne({ where: { sessionId, organizationId } });
    if (!whiteboard) {
      throw new NotFoundException('Whiteboard not found');
    }
    return this.mapWhiteboardToResponse(whiteboard);
  }

  async updateWhiteboard(
    sessionId: string,
    updates: Partial<CollaborationWhiteboard>,
    organizationId: string,
    userId: string,
  ): Promise<WhiteboardResponseDto> {
    const whiteboard = await this.whiteboardRepository.findOne({ where: { sessionId, organizationId } });
    if (!whiteboard) {
      throw new NotFoundException('Whiteboard not found');
    }

    Object.assign(whiteboard, updates);
    const saved = await this.whiteboardRepository.save(whiteboard);
    return this.mapWhiteboardToResponse(saved);
  }

  async addWhiteboardObject(
    sessionId: string,
    object: any,
    organizationId: string,
    userId: string,
  ): Promise<any> {
    const whiteboard = await this.whiteboardRepository.findOne({ where: { sessionId, organizationId } });
    if (!whiteboard) {
      throw new NotFoundException('Whiteboard not found');
    }

    const newObject = {
      id: crypto.randomUUID(),
      ...object,
      createdBy: userId,
      createdAt: new Date().toISOString(),
    };

    whiteboard.objects.push(newObject);
    whiteboard.history.undoStack.push({
      action: 'add',
      objects: [newObject],
      timestamp: new Date().toISOString(),
      author: userId,
    });
    whiteboard.history.redoStack = [];

    if (whiteboard.history.undoStack.length > whiteboard.history.maxSize) {
      whiteboard.history.undoStack.shift();
    }

    await this.whiteboardRepository.save(whiteboard);
    return newObject;
  }

  // ==================== CHAT ====================

  async sendChatMessage(
    sessionId: string,
    sendDto: SendChatMessageDto,
    organizationId: string,
    userId: string,
  ): Promise<ChatMessageResponseDto> {
    const session = await this.sessionRepository.findOne({ where: { id: sessionId, organizationId } });
    if (!session) {
      throw new NotFoundException(`Session ${sessionId} not found`);
    }

    const participant = await this.participantRepository.findOne({
      where: { sessionId, userId, organizationId },
    });
    if (!participant) {
      throw new ForbiddenException('You are not a participant in this session');
    }

    const message = this.chatRepository.create({
      sessionId,
      organizationId,
      threadId: sendDto.threadId,
      authorId: userId,
      content: sendDto.content,
      contentRich: sendDto.contentRich || { format: 'markdown', nodes: [] },
      mentions: sendDto.mentions || [],
      attachments: sendDto.attachments || [],
      reactions: {},
      replyTo: sendDto.replyTo,
      isSystem: false,
      isAnnouncement: sendDto.isAnnouncement || false,
    });

    const saved = await this.chatRepository.save(message);

    // Notify mentions
    for (const mention of sendDto.mentions || []) {
      this.notificationsService.createNotification({
        userId: mention.userId,
        type: 'chat_mention',
        title: 'You were mentioned in chat',
        body: `${participant.user?.first_name || 'Someone'} mentioned you`,
        priority: 'normal',
        action_data: { sessionId, messageId: saved.id },
      });
    }

    this.eventEmitter.emit('session.chat.message', {
      messageId: saved.id,
      sessionId,
      organizationId,
      userId,
    });

    return this.mapChatMessageToResponse(saved);
  }

  async getChatMessages(sessionId: string, organizationId: string, threadId?: string, limit: number = 100): Promise<ChatMessageResponseDto[]> {
    const qb = this.chatRepository.createQueryBuilder('message')
      .where('message.sessionId = :sessionId', { sessionId })
      .andWhere('message.organizationId = :organizationId', { organizationId })
      .andWhere('message.deletedAt IS NULL');

    if (threadId) {
      qb.andWhere('message.threadId = :threadId', { threadId });
    }

    const messages = await qb.orderBy('message.createdAt', 'ASC').limit(limit).getMany();
    return messages.map(this.mapChatMessageToResponse);
  }

  // ==================== PRESENCE ====================

  private async broadcastPresenceEvent(
    sessionId: string,
    participantId: string,
    type: PresenceEventType,
    data: Record<string, any>,
  ): Promise<void> {
    const event = this.presenceRepository.create({
      sessionId,
      organizationId: '', // Will be filled from session
      participantId,
      type,
      data,
    });

    await this.presenceRepository.save(event);

    // Broadcast to WebSocket connections
    const connections = this.sessionConnections.get(sessionId);
    if (connections) {
      for (const [pid, connection] of connections.entries()) {
        if (pid !== participantId) {
          // Send presence event
        }
      }
    }
  }

  async updatePresence(
    sessionId: string,
    participantId: string,
    presence: Partial<CollaborationParticipant['presence']>,
    organizationId: string,
    userId: string,
  ): Promise<void> {
    const participant = await this.participantRepository.findOne({
      where: { id: participantId, sessionId, organizationId, userId },
    });
    if (!participant) {
      throw new NotFoundException('Participant not found');
    }

    participant.presence = { ...participant.presence, ...presence };
    await this.participantRepository.save(participant);

    // Broadcast cursor/selection changes
    if (presence.cursor || presence.cursor?.selection) {
      await this.broadcastPresenceEvent(sessionId, participantId, PresenceEventType.CURSOR_MOVE, {
        cursor: participant.presence.cursor,
        selection: participant.presence.cursor?.selection ?? null,
      });
    }
  }

  // ==================== VERSIONS ====================

  async createVersion(
    sessionId: string,
    label: string,
    description: string,
    organizationId: string,
    userId: string,
  ): Promise<CollaborationVersion> {
    const session = await this.sessionRepository.findOne({ where: { id: sessionId, organizationId } });
    if (!session) {
      throw new NotFoundException(`Session ${sessionId} not found`);
    }

    const versionNumber = session.ot.serverRevision + 1;
    const version = this.versionRepository.create({
      sessionId,
      organizationId,
      createdById: userId,
      versionNumber,
      label,
      description,
      snapshot: {
        content: session.document.content,
        checksum: session.document.checksum,
        size: session.document.size,
        operationsSinceLastVersion: 1,
      },
      changes: [{
        type: 'version_created',
        description: label || `Version ${versionNumber}`,
        author: userId,
        timestamp: new Date().toISOString(),
        operations: [],
      }],
      contributors: [],
    });

    return this.versionRepository.save(version);
  }

  async getVersions(sessionId: string, organizationId: string): Promise<CollaborationVersion[]> {
    return this.versionRepository.find({
      where: { sessionId, organizationId },
      order: { versionNumber: 'DESC' },
    });
  }

  async restoreVersion(
    sessionId: string,
    versionNumber: number,
    organizationId: string,
    userId: string,
  ): Promise<SessionResponseDto> {
    const session = await this.sessionRepository.findOne({ where: { id: sessionId, organizationId } });
    if (!session) {
      throw new NotFoundException(`Session ${sessionId} not found`);
    }

    const version = await this.versionRepository.findOne({
      where: { sessionId, versionNumber, organizationId },
    });
    if (!version) {
      throw new NotFoundException(`Version ${versionNumber} not found`);
    }

    // Restore document content
    session.document.content = version.snapshot.content;
    session.document.version = versionNumber;
    session.document.checksum = version.snapshot.checksum;
    session.document.size = version.snapshot.size;
    session.ot.serverRevision = versionNumber;

    await this.sessionRepository.save(session);

    this.eventEmitter.emit('session.version.restored', {
      sessionId,
      versionNumber,
      organizationId,
      userId,
    });

    return this.mapSessionToResponse(session);
  }

  // ==================== MAPPING METHODS ====================

  private mapSessionToResponse(session: CollaborationSession): SessionResponseDto {
    return {
      id: session.id,
      name: session.name,
      description: session.description,
      type: session.type,
      resourceType: session.resourceType,
      resourceId: session.resourceId,
      status: session.status,
      document: session.document,
      ot: session.ot,
      crdt: session.crdt,
      settings: session.settings,
      ui: session.ui,
      integrations: session.integrations,
      metadata: session.metadata,
      participantCount: session.participantCount,
      operationCount: session.operationCount,
      commentCount: session.commentCount,
      lastActivityAt: session.lastActivityAt,
      endedAt: session.endedAt,
      createdAt: session.createdAt,
      updatedAt: session.updatedAt,
    };
  }

  private mapParticipantToResponse(participant: CollaborationParticipant): ParticipantResponseDto {
    return {
      id: participant.id,
      sessionId: participant.sessionId,
      organizationId: participant.organizationId,
      userId: participant.userId,
      anonymousName: participant.anonymousName,
      anonymousColor: participant.anonymousColor,
      role: participant.role,
      status: participant.status,
      permissions: participant.permissions,
      presence: participant.presence,
      ui: participant.ui,
      stats: participant.stats,
      metadata: participant.metadata,
      joinedAt: participant.joinedAt,
      leftAt: participant.leftAt,
      createdAt: participant.createdAt,
      updatedAt: participant.updatedAt,
    };
  }

  private mapCommentToResponse(comment: CollaborationComment): CommentResponseDto {
    return {
      id: comment.id,
      sessionId: comment.sessionId,
      threadId: comment.threadId,
      parentId: comment.parentId,
      authorId: comment.authorId,
      content: comment.content,
      contentRich: comment.contentRich,
      type: comment.type,
      status: comment.status,
      anchor: comment.anchor,
      mentions: comment.mentions,
      attachments: comment.attachments,
      reactions: comment.reactions,
      assignment: comment.assignment,
      resolution: comment.resolution,
      formatting: comment.formatting,
      replyCount: comment.replyCount,
      metadata: comment.metadata,
      editedAt: comment.editedAt,
      resolvedAt: comment.resolvedAt,
      createdAt: comment.createdAt,
      updatedAt: comment.updatedAt,
    };
  }

  private mapWhiteboardToResponse(whiteboard: CollaborationWhiteboard): WhiteboardResponseDto {
    return {
      id: whiteboard.id,
      sessionId: whiteboard.sessionId,
      canvas: whiteboard.canvas,
      objects: whiteboard.objects,
      templates: whiteboard.templates,
      stencils: whiteboard.stencils,
      layers: whiteboard.layers,
      history: whiteboard.history,
      metadata: whiteboard.metadata,
      createdAt: whiteboard.createdAt,
      updatedAt: whiteboard.updatedAt,
    };
  }

  private mapChatMessageToResponse(message: CollaborationChatMessage): ChatMessageResponseDto {
    return {
      id: message.id,
      sessionId: message.sessionId,
      threadId: message.threadId,
      authorId: message.authorId,
      content: message.content,
      contentRich: message.contentRich,
      mentions: message.mentions,
      attachments: message.attachments,
      reactions: message.reactions,
      replyTo: message.replyTo,
      isSystem: message.isSystem,
      isAnnouncement: message.isAnnouncement,
      metadata: message.metadata,
      editedAt: message.editedAt,
      createdAt: message.createdAt,
    };
  }

  // ==================== SCHEDULED TASKS ====================

  @Cron(CronExpression.EVERY_MINUTE)
  async cleanupIdleParticipants(): Promise<void> {
    const idleThreshold = new Date(Date.now() - 5 * 60 * 1000); // 5 minutes

    const idleParticipants = await this.participantRepository
      .createQueryBuilder('p')
      .where('p.status = :status', { status: ParticipantStatus.ONLINE })
      .andWhere('p.presence.activity.idleSince < :threshold', { threshold: idleThreshold.toISOString() })
      .getMany();

    for (const participant of idleParticipants) {
      participant.status = ParticipantStatus.AWAY;
      participant.presence.activity.idleSince = new Date().toISOString();
      await this.participantRepository.save(participant);

      await this.broadcastPresenceEvent(
        participant.sessionId,
        participant.id,
        PresenceEventType.STATUS_CHANGE,
        { status: ParticipantStatus.AWAY },
      );
    }
  }

  @Cron(CronExpression.EVERY_HOUR)
  async cleanupOldPresenceEvents(): Promise<void> {
    const cutoffDate = new Date();
    cutoffDate.setHours(cutoffDate.getHours() - 24);

    await this.presenceRepository
      .createQueryBuilder()
      .delete()
      .where('timestamp < :cutoffDate', { cutoffDate })
      .execute();
  }

  @Cron(CronExpression.EVERY_DAY_AT_MIDNIGHT)
  async cleanupEndedSessions(): Promise<void> {
    const cutoffDate = new Date();
    cutoffDate.setDate(cutoffDate.getDate() - 30);

    await this.sessionRepository
      .createQueryBuilder()
      .delete()
      .where('status = :status', { status: SessionStatus.ENDED })
      .andWhere('endedAt < :cutoffDate', { cutoffDate })
      .execute();
  }
}