import { Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, In, LessThan } from 'typeorm';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { ethers } from 'ethers';
import { CollaborationSession, SessionType, SessionStatus, SyncStrategy } from './entities/collaboration-session.entity';
import { CollaborationParticipant, ParticipantRole } from './entities/collaboration-participant.entity';
import { DocumentOperation, OperationType, OperationStatus } from './entities/document-operation.entity';
import { DocumentSnapshot, SnapshotType } from './entities/document-snapshot.entity';
import { Comment, CommentType, CommentStatus } from './entities/comment.entity';
import { CommentThread, ThreadStatus, ThreadPriority } from './entities/comment-thread.entity';
import { DocumentPermission, PermissionType, PermissionLevel } from './entities/document-permission.entity';
import { CursorPosition } from './entities/cursor-position.entity';
import { SelectionRange } from './entities/selection-range.entity';
import { OperationalTransformService } from './operational-transform.service';
import { CRDTService } from './crdt.service';
import { PresenceService } from './presence.service';
import { BlockchainService } from '../blockchain/blockchain.service';

export interface CreateSessionParams {
  organizationId: string;
  ownerId: string;
  documentId?: string;
  type: SessionType;
  title: string;
  description?: string;
  initialContent?: any;
  settings?: any;
  permissions?: any;
  syncStrategy?: SyncStrategy;
  maxParticipants?: number;
  allowGuests?: boolean;
  requireApproval?: boolean;
}

export interface SessionInviteParams {
  sessionId: string;
  inviteeIds: string[];
  role: 'editor' | 'commenter' | 'viewer';
  message?: string;
  expiresInHours?: number;
}

export interface OperationParams {
  sessionId: string;
  participantId: string;
  type: OperationType;
  position: number;
  length?: number;
  text?: string;
  attributes?: Record<string, any>;
  format?: any;
  version: number;
  baseVersion?: number;
}

export interface CommentParams {
  sessionId: string;
  threadId?: string;
  authorId: string;
  authorName: string;
  authorEmail?: string;
  authorAvatar?: string;
  type: CommentType;
  content: string;
  richContent?: any;
  documentPosition?: number;
  documentLength?: number;
  startLine?: number;
  endLine?: number;
  selection?: any;
  mentions?: any[];
  attachments?: any[];
  parentCommentId?: string;
}

export interface ThreadParams {
  sessionId: string;
  title: string;
  documentPosition?: number;
  documentLength?: number;
  startLine?: number;
  endLine?: number;
  selection?: any;
  assigneeId?: string;
  priority?: ThreadPriority;
  labels?: string[];
}

@Injectable()
export class DocumentService {
  private readonly logger = new Logger(DocumentService.name);

  constructor(
    @InjectRepository(CollaborationSession)
    private readonly sessionRepository: Repository<CollaborationSession>,
    @InjectRepository(CollaborationParticipant)
    private readonly participantRepository: Repository<CollaborationParticipant>,
    @InjectRepository(DocumentOperation)
    private readonly operationRepository: Repository<DocumentOperation>,
    @InjectRepository(DocumentSnapshot)
    private readonly snapshotRepository: Repository<DocumentSnapshot>,
    @InjectRepository(Comment)
    private readonly commentRepository: Repository<Comment>,
    @InjectRepository(CommentThread)
    private readonly threadRepository: Repository<CommentThread>,
    @InjectRepository(DocumentPermission)
    private readonly permissionRepository: Repository<DocumentPermission>,
    @InjectRepository(CursorPosition)
    private readonly cursorRepository: Repository<CursorPosition>,
    @InjectRepository(SelectionRange)
    private readonly selectionRepository: Repository<SelectionRange>,
    private readonly otService: OperationalTransformService,
    private readonly crdtService: CRDTService,
    private readonly presenceService: PresenceService,
    private readonly blockchainService: BlockchainService,
    private readonly eventEmitter: EventEmitter2,
  ) {}

  // ============ Session Management ============

  async createSession(params: CreateSessionParams): Promise<CollaborationSession> {
    const session = this.sessionRepository.create({
      id: `sess-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`,
      organizationId: params.organizationId,
      ownerId: params.ownerId,
      documentId: params.documentId,
      type: params.type,
      title: params.title,
      description: params.description,
      initialContent: params.initialContent,
      currentContent: params.initialContent,
      version: 0,
      settings: params.settings,
      permissions: params.permissions,
      syncStrategy: params.syncStrategy || SyncStrategy.OPERATIONAL_TRANSFORM,
      status: SessionStatus.ACTIVE,
      startedAt: new Date(),
      lastActivityAt: new Date(),
      maxParticipants: params.maxParticipants || 50,
      allowGuests: params.allowGuests ?? true,
      requireApproval: params.requireApproval ?? false,
    });

    const saved = await this.sessionRepository.save(session);

    // Add owner as participant
    await this.presenceService.joinSession(
      saved.id,
      params.ownerId,
      'Owner', // Would get from user service
      '',
      '',
      ParticipantRole.OWNER,
      { userAgent: '', platform: '', browser: '', version: '', screenWidth: 0, screenHeight: 0, devicePixelRatio: 1, isMobile: false, isTablet: false, timezone: 'UTC', locale: 'en' }
    );

    // Initialize CRDT document if using CRDT strategy
    if (saved.syncStrategy === SyncStrategy.CRDT) {
      this.crdtService.createDocument(saved.id, 'text', params.initialContent || '');
    }

    this.eventEmitter.emit('session.created', { sessionId: saved.id, ownerId: params.ownerId });
    return saved;
  }

  async getSession(sessionId: string): Promise<CollaborationSession | null> {
    return this.sessionRepository.findOne({ where: { id: sessionId } });
  }

  async sessionBelongsToOrganization(sessionId: string, organizationId: string): Promise<boolean> {
    if (!sessionId || !organizationId) return false;
    return Boolean(await this.sessionRepository.findOne({
      where: { id: sessionId, organizationId },
      select: ['id'],
    }));
  }

  async hasParticipant(sessionId: string, userId: string): Promise<boolean> {
    return Boolean(await this.participantRepository.findOne({
      where: { sessionId, userId },
      select: ['id'],
    }));
  }

  async getSessionIdForThread(threadId: string): Promise<string | undefined> {
    const thread = await this.threadRepository.findOne({
      where: { id: threadId },
      select: ['sessionId'],
    });
    return thread?.sessionId;
  }

  async getSessionIdForComment(commentId: string): Promise<string | undefined> {
    const comment = await this.commentRepository.findOne({
      where: { id: commentId },
      select: ['threadId'],
    });
    return comment ? this.getSessionIdForThread(comment.threadId) : undefined;
  }

  async getSessions(organizationId: string, filters?: {
    status?: SessionStatus;
    type?: SessionType;
    ownerId?: string;
    documentId?: string;
    limit?: number;
    offset?: number;
  }): Promise<CollaborationSession[]> {
    const query = this.sessionRepository.createQueryBuilder('s')
      .where('s.organizationId = :organizationId', { organizationId });

    if (filters?.status) query.andWhere('s.status = :status', { status: filters.status });
    if (filters?.type) query.andWhere('s.type = :type', { type: filters.type });
    if (filters?.ownerId) query.andWhere('s.ownerId = :ownerId', { ownerId: filters.ownerId });
    if (filters?.documentId) query.andWhere('s.documentId = :documentId', { documentId: filters.documentId });

    query.orderBy('s.createdAt', 'DESC');
    if (filters?.limit) query.limit(filters.limit);
    if (filters?.offset) query.offset(filters.offset);

    return query.getMany();
  }

  async updateSession(sessionId: string, updates: Partial<CollaborationSession>): Promise<CollaborationSession> {
    await this.sessionRepository.update(sessionId, {
      ...updates,
      lastActivityAt: new Date(),
    });
    return this.getSession(sessionId)!;
  }

  async endSession(sessionId: string): Promise<void> {
    await this.sessionRepository.update(sessionId, {
      status: SessionStatus.ENDED,
      endedAt: new Date(),
      lastActivityAt: new Date(),
    });
    await this.presenceService.endSession(sessionId);
    this.eventEmitter.emit('session.ended', { sessionId });
  }

  async deleteSession(sessionId: string): Promise<void> {
    // Clean up all related data
    await this.operationRepository.delete({ sessionId });
    await this.snapshotRepository.delete({ sessionId });
    await this.commentRepository.delete({ threadId: In(
      (await this.threadRepository.find({ where: { sessionId }, select: ['id'] })).map(t => t.id)
    )});
    await this.threadRepository.delete({ sessionId });
    await this.participantRepository.delete({ sessionId });
    await this.cursorRepository.delete({ sessionId });
    await this.selectionRepository.delete({ sessionId });
    await this.permissionRepository.delete({ sessionId });
    await this.sessionRepository.delete(sessionId);

    this.eventEmitter.emit('session.deleted', { sessionId });
  }

  // ============ Participant Management ============

  async inviteParticipants(params: SessionInviteParams): Promise<CollaborationParticipant[]> {
    const session = await this.getSession(params.sessionId);
    if (!session) throw new Error('Session not found');

    const participants: CollaborationParticipant[] = [];

    for (const inviteeId of params.inviteeIds) {
      // Check if already participant
      const existing = await this.participantRepository.findOne({
        where: { sessionId: params.sessionId, userId: inviteeId },
      });
      if (existing) continue;

      const participant = await this.presenceService.joinSession(
        params.sessionId,
        inviteeId,
        `User ${inviteeId}`, // Would get from user service
        '',
        '',
        params.role as any,
        { userAgent: '', platform: '', browser: '', version: '', screenWidth: 0, screenHeight: 0, devicePixelRatio: 1, isMobile: false, isTablet: false, timezone: 'UTC', locale: 'en' }
      );
      participants.push(participant);
    }

    // Send notifications
    this.eventEmitter.emit('session.invited', {
      sessionId: params.sessionId,
      participants: participants.map(p => p.id),
      role: params.role,
    });

    return participants;
  }

  async removeParticipant(sessionId: string, participantId: string, removedBy: string): Promise<void> {
    const participant = await this.participantRepository.findOne({
      where: { id: participantId, sessionId },
    });
    if (!participant) throw new Error('Participant not found');

    // Check permissions
    const session = await this.getSession(sessionId);
    if (!session) throw new Error('Session not found');
    if (session.ownerId !== removedBy && !(await this.hasPermission(removedBy, sessionId, 'canManageParticipants'))) {
      throw new Error('Insufficient permissions');
    }

    await this.presenceService.leaveSession(sessionId, participantId);
  }

  async changeParticipantRole(
    sessionId: string,
    participantId: string,
    newRole: string,
    changedBy: string,
  ): Promise<CollaborationParticipant> {
    const participant = await this.participantRepository.findOne({
      where: { id: participantId, sessionId },
    });
    if (!participant) throw new Error('Participant not found');

    // Check permissions
    if (!(await this.hasPermission(changedBy, sessionId, 'canChangeRoles'))) {
      throw new Error('Insufficient permissions');
    }

    participant.role = newRole as any;
    return this.participantRepository.save(participant);
  }

  // ============ Document Operations ============

  async applyOperation(params: OperationParams): Promise<DocumentOperation> {
    const session = await this.getSession(params.sessionId);
    if (!session) throw new Error('Session not found');

    const participant = await this.participantRepository.findOne({
      where: { id: params.participantId, sessionId: params.sessionId },
    });
    if (!participant) throw new Error('Participant not found');

    // Check edit permissions
    if (!this.canEdit(participant)) {
      throw new Error('Insufficient permissions to edit');
    }

    // Create operation record
    const operation = this.operationRepository.create({
      id: `op-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`,
      sessionId: params.sessionId,
      participantId: params.participantId,
      type: params.type,
      position: params.position,
      length: params.length,
      text: params.text,
      attributes: params.attributes,
      format: params.format,
      version: params.version,
      baseVersion: params.baseVersion,
      status: OperationStatus.PENDING,
    });

    // Transform against concurrent operations if using OT
    if (session.syncStrategy === SyncStrategy.OPERATIONAL_TRANSFORM) {
      const concurrentOps = await this.operationRepository.find({
        where: {
          sessionId: params.sessionId,
          version: params.version,
          status: In([OperationStatus.APPLIED, OperationStatus.PENDING]),
        },
        order: { timestamp: 'ASC' },
      });

      let transformedOp = { ...params } as any;
      for (const concurrentOp of concurrentOps) {
        if (concurrentOp.participantId === params.participantId) continue;

        const otOpA = this.mapToOTOperation(transformedOp);
        const otOpB = this.mapToOTOperation(concurrentOp);

        const result = this.otService.transform(otOpA, otOpB);
        transformedOp = this.mapFromOTOperation(result.operation);

        if (result.conflicts.length > 0) {
          operation.conflicts = result.conflicts.map(conflict => ({
            conflictingOperationId: conflict.resolvedOperation?.id || result.operation.id,
            conflictType: 'concurrent_edit',
            resolution: conflict.resolution,
            resolvedAt: conflict.resolution === 'auto' ? new Date() : undefined,
            details: {
              type: conflict.type,
              position: conflict.position,
              description: conflict.description,
              resolvedOperation: conflict.resolvedOperation,
            },
          }));
          operation.status = OperationStatus.TRANSFORMED;
        }
      }

      // Apply transformed operation
      operation.position = transformedOp.position;
      operation.length = transformedOp.length;
      operation.text = transformedOp.text;
      operation.attributes = transformedOp.attributes;
    }

    // Apply to document content
    if (session.syncStrategy === SyncStrategy.CRDT) {
      const crdtOp = this.mapToCRDTOperation(params);
      this.crdtService.applyOperation(session.id, crdtOp);
    } else {
      // Apply directly for OT or simple strategies
      session.currentContent = this.applyToContent(session.currentContent, operation);
    }

    session.version++;
    session.lastActivityAt = new Date();
    await this.sessionRepository.save(session);

    // Save operation
    operation.status = OperationStatus.APPLIED;
    const savedOp = await this.operationRepository.save(operation);

    // Update participant stats
    participant.operationCount++;
    participant.lastActiveAt = new Date();
    await this.participantRepository.save(participant);

    // Broadcast to other participants
    this.eventEmitter.emit('operation.applied', {
      sessionId: params.sessionId,
      operation: savedOp,
      authorId: params.participantId,
    });

    // Create snapshot if needed
    if (session.autoSave && session.version % session.snapshotInterval === 0) {
      await this.createSnapshot(session.id, SnapshotType.CHECKPOINT);
    }

    return savedOp;
  }

  private applyToContent(content: any, operation: DocumentOperation): any {
    if (!content) return content;

    switch (operation.type) {
      case OperationType.INSERT:
        if (typeof content === 'string' && operation.text) {
          const pos = Math.min(Math.max(operation.position, 0), content.length);
          return content.slice(0, pos) + operation.text + content.slice(pos);
        }
        break;
      case OperationType.DELETE:
        if (typeof content === 'string') {
          const pos = Math.min(Math.max(operation.position, 0), content.length);
          const len = Math.min(operation.length || 0, content.length - pos);
          return content.slice(0, pos) + content.slice(pos + len);
        }
        break;
      case OperationType.FORMAT:
        // For rich text, apply formatting
        break;
    }
    return content;
  }

  async getOperations(sessionId: string, fromVersion: number, toVersion?: number): Promise<DocumentOperation[]> {
    const query = this.operationRepository.createQueryBuilder('op')
      .where('op.sessionId = :sessionId', { sessionId })
      .andWhere('op.version > :fromVersion', { fromVersion })
      .andWhere('op.status = :status', { status: OperationStatus.APPLIED });

    if (toVersion) {
      query.andWhere('op.version <= :toVersion', { toVersion });
    }

    return query.orderBy('op.version', 'ASC').getMany();
  }

  async getOperationHistory(sessionId: string, limit: number = 100): Promise<DocumentOperation[]> {
    return this.operationRepository.find({
      where: { sessionId, status: OperationStatus.APPLIED },
      order: { version: 'DESC' },
      take: limit,
    });
  }

  // ============ Snapshots ============

  async createSnapshot(
    sessionId: string,
    type: SnapshotType = SnapshotType.INCREMENTAL,
  ): Promise<DocumentSnapshot> {
    const session = await this.getSession(sessionId);
    if (!session) throw new Error('Session not found');

    const lastSnapshot = await this.snapshotRepository.findOne({
      where: { sessionId },
      order: { version: 'DESC' },
    });

    const delta = lastSnapshot
      ? await this.computeDelta(lastSnapshot.version, session.version, sessionId)
      : session.currentContent;

    const snapshot = this.snapshotRepository.create({
      id: `snap-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`,
      sessionId,
      type,
      version: session.version,
      content: type === SnapshotType.FULL ? session.currentContent : null,
      delta: type === SnapshotType.INCREMENTAL ? delta : null,
      operationCount: session.version - (lastSnapshot?.version || 0),
      contentHash: this.hashContent(session.currentContent),
      sizeBytes: JSON.stringify(session.currentContent).length,
      participantStates: await this.getParticipantStates(sessionId),
    });

    return this.snapshotRepository.save(snapshot);
  }

  async getSnapshots(sessionId: string, limit: number = 50): Promise<DocumentSnapshot[]> {
    return this.snapshotRepository.find({
      where: { sessionId },
      order: { version: 'DESC' },
      take: limit,
    });
  }

  async restoreSnapshot(sessionId: string, snapshotId: string): Promise<CollaborationSession> {
    const snapshot = await this.snapshotRepository.findOne({ where: { id: snapshotId, sessionId } });
    if (!snapshot) throw new Error('Snapshot not found');

    const session = await this.getSession(sessionId);
    if (!session) throw new Error('Session not found');

    session.currentContent = snapshot.content || session.currentContent;
    session.version = snapshot.version;
    session.lastActivityAt = new Date();

    return this.sessionRepository.save(session);
  }

  private async computeDelta(fromVersion: number, toVersion: number, sessionId: string): Promise<any> {
    const ops = await this.getOperations(sessionId, fromVersion, toVersion);
    return ops.map(op => ({
      type: op.type,
      position: op.position,
      length: op.length,
      text: op.text,
      attributes: op.attributes,
    }));
  }

  private async getParticipantStates(sessionId: string): Promise<any[]> {
    const participants = await this.participantRepository.find({ where: { sessionId } });
    return participants.map(p => ({
      participantId: p.id,
      userId: p.userId,
      cursor: p.cursor,
      selection: p.selection,
      viewport: p.viewport,
    }));
  }

  private hashContent(content: any): string {
    return ethers.keccak256(ethers.toUtf8Bytes(JSON.stringify(content)));
  }

  // ============ Comments & Threads ============

  async createComment(params: CommentParams): Promise<Comment> {
    const session = await this.getSession(params.sessionId);
    if (!session) throw new Error('Session not found');

    let threadId = params.threadId;

    if (!threadId) {
      // Create new thread
      const thread = await this.createThread({
        sessionId: params.sessionId,
        title: params.content.slice(0, 50) + (params.content.length > 50 ? '...' : ''),
        documentPosition: params.documentPosition,
        documentLength: params.documentLength,
        startLine: params.startLine,
        endLine: params.endLine,
        selection: params.selection,
      });
      threadId = thread.id;
    }

    const comment = this.commentRepository.create({
      id: `cmt-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`,
      threadId,
      authorId: params.authorId,
      authorName: params.authorName,
      authorEmail: params.authorEmail,
      authorAvatar: params.authorAvatar,
      type: params.type,
      content: params.content,
      richContent: params.richContent,
      documentPosition: params.documentPosition,
      documentLength: params.documentLength,
      startLine: params.startLine,
      endLine: params.endLine,
      selection: params.selection,
      mentions: params.mentions,
      attachments: params.attachments,
      parentCommentId: params.parentCommentId,
      depth: params.parentCommentId ? 1 : 0,
    });

    const saved = await this.commentRepository.save(comment);

    // Update thread stats
    await this.threadRepository.increment({ id: threadId }, 'commentCount', 1);
    await this.threadRepository.update(threadId, {
      lastActivityAt: new Date(),
      lastActivityBy: params.authorId,
      unresolvedCount: () => 'unresolvedCount + 1',
    });

    // Notify
    this.eventEmitter.emit('comment.created', {
      sessionId: params.sessionId,
      threadId,
      commentId: saved.id,
      authorId: params.authorId,
    });

    return saved;
  }

  async createThread(params: ThreadParams): Promise<CommentThread> {
    const thread = this.threadRepository.create({
      id: `thr-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`,
      sessionId: params.sessionId,
      title: params.title,
      documentPosition: params.documentPosition,
      documentLength: params.documentLength,
      startLine: params.startLine,
      endLine: params.endLine,
      selection: params.selection,
      assigneeId: params.assigneeId,
      priority: params.priority || ThreadPriority.NORMAL,
      labels: params.labels,
      status: ThreadStatus.OPEN,
    });

    return this.threadRepository.save(thread);
  }

  async getThread(threadId: string): Promise<CommentThread | null> {
    return this.threadRepository.findOne({ where: { id: threadId } });
  }

  async getThreadComments(threadId: string): Promise<Comment[]> {
    return this.commentRepository.find({
      where: { threadId, status: In([CommentStatus.OPEN, CommentStatus.RESOLVED]) },
      order: { createdAt: 'ASC' },
    });
  }

  async getSessionThreads(sessionId: string): Promise<CommentThread[]> {
    return this.threadRepository.find({
      where: { sessionId, status: In([ThreadStatus.OPEN, ThreadStatus.RESOLVED]) },
      order: { lastActivityAt: 'DESC' },
    });
  }

  async resolveThread(threadId: string, resolvedBy: string, note?: string): Promise<CommentThread> {
    const thread = await this.getThread(threadId);
    if (!thread) throw new Error('Thread not found');

    thread.status = ThreadStatus.RESOLVED;
    thread.resolvedAt = new Date();
    thread.resolvedBy = resolvedBy;

    if (note) {
      // Add resolution comment
      await this.createComment({
        sessionId: thread.sessionId,
        threadId,
        authorId: resolvedBy,
        authorName: 'System',
        type: CommentType.SYSTEM,
        content: `Thread resolved: ${note}`,
      });
    }

    return this.threadRepository.save(thread);
  }

  async updateComment(
    commentId: string,
    updates: { content?: string; richContent?: any; status?: CommentStatus },
    updatedBy: string,
  ): Promise<Comment> {
    const comment = await this.commentRepository.findOne({ where: { id: commentId } });
    if (!comment) throw new Error('Comment not found');

    if (comment.authorId !== updatedBy && !this.hasPermission(updatedBy, comment.threadId, 'canManagePermissions')) {
      throw new Error('Insufficient permissions');
    }

    if (updates.content) {
      comment.content = updates.content;
      comment.isEdited = true;
      comment.editedAt = new Date();
    }
    if (updates.richContent) comment.richContent = updates.richContent;
    if (updates.status) comment.status = updates.status;

    if (updates.status === CommentStatus.RESOLVED) {
      comment.resolvedAt = new Date();
      comment.resolvedBy = updatedBy;
      // Update thread
      await this.threadRepository.decrement({ id: comment.threadId }, 'unresolvedCount', 1);
    }

    return this.commentRepository.save(comment);
  }

  async deleteComment(commentId: string, deletedBy: string): Promise<void> {
    const comment = await this.commentRepository.findOne({ where: { id: commentId } });
    if (!comment) throw new Error('Comment not found');

    if (comment.authorId !== deletedBy && !this.hasPermission(deletedBy, comment.threadId, 'canManagePermissions')) {
      throw new Error('Insufficient permissions');
    }

    const wasOpen = comment.status === CommentStatus.OPEN;
    comment.status = CommentStatus.DELETED;
    await this.commentRepository.save(comment);

    // Update thread counts
    await this.threadRepository.decrement({ id: comment.threadId }, 'commentCount', 1);
    if (wasOpen) {
      await this.threadRepository.decrement({ id: comment.threadId }, 'unresolvedCount', 1);
    }
  }

  // ============ Permissions ============

  async setPermission(params: {
    documentId: string;
    sessionId?: string;
    entityType: PermissionType;
    entityId?: string;
    entityName?: string;
    permissionLevel: PermissionLevel;
    specificPermissions?: any;
    conditions?: any[];
    expiresAt?: Date;
    grantedBy: string;
  }): Promise<DocumentPermission> {
    const permission = this.permissionRepository.create({
      id: `perm-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`,
      documentId: params.documentId,
      sessionId: params.sessionId,
      entityType: params.entityType,
      entityId: params.entityId,
      entityName: params.entityName,
      permissionLevel: params.permissionLevel,
      specificPermissions: params.specificPermissions,
      conditions: params.conditions,
      expiresAt: params.expiresAt,
      grantedBy: params.grantedBy,
    });

    return this.permissionRepository.save(permission);
  }

  async getPermissions(documentId: string): Promise<DocumentPermission[]> {
    return this.permissionRepository.find({
      where: { documentId, revoked: false },
      order: { permissionLevel: 'DESC' },
    });
  }

  async checkPermission(
    userId: string,
    documentId: string,
    sessionId: string | undefined,
    requiredPermission: keyof any,
  ): Promise<boolean> {
    const permissions = await this.getPermissions(documentId);

    for (const perm of permissions) {
      if (perm.expiresAt && perm.expiresAt < new Date()) continue;

      let matches = false;
      switch (perm.entityType) {
        case PermissionType.USER:
          matches = perm.entityId === userId;
          break;
        case PermissionType.ROLE:
          // Would check user's roles
          break;
        case PermissionType.GROUP:
          // Would check user's groups
          break;
        case PermissionType.ORGANIZATION:
          matches = true; // All users in org
          break;
        case PermissionType.PUBLIC:
          matches = true;
          break;
      }

      if (matches) {
        const permissionName = String(requiredPermission);
        if (perm.specificPermissions?.[String(requiredPermission)] === true) return true;
        if (perm.permissionLevel === PermissionLevel.ADMIN || perm.permissionLevel === PermissionLevel.OWNER) return true;
        if (perm.permissionLevel === PermissionLevel.EDIT && ['canEdit', 'canComment', 'canView'].includes(permissionName)) return true;
        if (perm.permissionLevel === PermissionLevel.COMMENT && ['canComment', 'canView'].includes(permissionName)) return true;
        if (perm.permissionLevel === PermissionLevel.VIEW && permissionName === 'canView') return true;
      }
    }

    return false;
  }

  private canEdit(participant: CollaborationParticipant): boolean {
    return ['owner', 'editor'].includes(participant.role);
  }

  private canComment(participant: CollaborationParticipant): boolean {
    return ['owner', 'editor', 'commenter'].includes(participant.role);
  }

  private async hasPermission(userId: string, sessionId: string, permission: string): Promise<boolean> {
    const session = await this.getSession(sessionId);
    if (!session) return false;
    if (session.ownerId === userId) return true;

    const permissions = session.permissions as unknown as Record<string, unknown> | null;
    const grantedUsers = permissions?.[permission];
    if (Array.isArray(grantedUsers) && grantedUsers.includes(userId)) return true;
    if (permission === 'canChangeRoles') {
      const managers = permissions?.canManageParticipants;
      return Array.isArray(managers) && managers.includes(userId);
    }
    return false;
  }

  // ============ Export & Import ============

  async exportSession(
    sessionId: string,
    format: 'json' | 'markdown' | 'html' | 'pdf' | 'docx' = 'json',
  ): Promise<{ content: string; filename: string }> {
    const session = await this.getSession(sessionId);
    if (!session) throw new Error('Session not found');

    const operations = await this.operationRepository.find({
      where: { sessionId, status: OperationStatus.APPLIED },
      order: { version: 'ASC' },
    });

    const comments = await this.getSessionThreads(sessionId);
    const snapshots = await this.getSnapshots(sessionId);

    const exportData = {
      session: {
        id: session.id,
        title: session.title,
        type: session.type,
        createdAt: session.createdAt,
        version: session.version,
        content: session.currentContent,
      },
      operations: operations.map(op => ({
        version: op.version,
        type: op.type,
        position: op.position,
        text: op.text,
        authorId: op.participantId,
        timestamp: op.timestamp,
      })),
      threads: await Promise.all(comments.map(async t => ({
        ...t,
        comments: await this.getThreadComments(t.id),
      }))),
      snapshots: snapshots.map(s => ({
        version: s.version,
        type: s.type,
        timestamp: s.timestamp,
      })),
    };

    if (format === 'json') {
      return {
        content: JSON.stringify(exportData, null, 2),
        filename: `${session.title}-${session.id}.json`,
      };
    }

    // Other formats would be implemented here
    return {
      content: JSON.stringify(exportData, null, 2),
      filename: `${session.title}-${session.id}.json`,
    };
  }

  // ============ Blockchain Anchoring ============

  async anchorSessionToBlockchain(sessionId: string): Promise<{ txHash: string; blockNumber: number }> {
    const session = await this.getSession(sessionId);
    if (!session) throw new Error('Session not found');

    const contentHash = this.hashContent(session.currentContent);

    // This would call the blockchain service to record the hash
    // Simplified for now
    this.logger.log(`Anchoring session ${sessionId} to blockchain with hash ${contentHash}`);

    return { txHash: '0x' + contentHash.slice(2, 66), blockNumber: 0 };
  }

  // ============ Helper Methods ============

  private mapToOTOperation(params: any): any {
    return {
      id: params.id || `op-${Date.now()}`,
      type: params.type,
      position: params.position,
      text: params.text,
      length: params.length,
      attributes: params.attributes,
      authorId: params.participantId,
      timestamp: Date.now(),
      version: params.version,
    };
  }

  private mapFromOTOperation(otOp: any): any {
    return {
      type: otOp.type,
      position: otOp.position,
      text: otOp.text,
      length: otOp.length,
      attributes: otOp.attributes,
    };
  }

  private mapToCRDTOperation(params: OperationParams): any {
    return {
      id: `crdt-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`,
      type: params.type === OperationType.INSERT ? 'insert' :
            params.type === OperationType.DELETE ? 'delete' : 'update',
      path: [params.position],
      value: params.text,
      timestamp: Date.now(),
      replicaId: params.participantId,
      clock: new Map(),
    };
  }
}
