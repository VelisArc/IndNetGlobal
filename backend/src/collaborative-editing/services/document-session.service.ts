import { Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { CollaborativeDocumentEntity, DocumentType, DocumentStatus } from '../entities/collaborative-document.entity';
import { DocumentSessionEntity, SessionStatus, UserRole } from '../entities/document-session.entity';
import { DocumentOperationEntity, OperationType, OperationStatus } from '../entities/document-operation.entity';
import { PresenceEntity, PresenceType } from '../entities/presence.entity';
import { CommentEntity, CommentStatus, CommentType } from '../entities/comment.entity';
import { OperationalTransformService, TextOperation, CompositeOperation } from './operational-transform.service';
import { EventEmitter2 } from '@nestjs/event-emitter';

interface CreateDocumentParams {
  organizationId: string;
  ownerId: string;
  title: string;
  description?: string;
  type?: DocumentType;
  content?: any;
  permissions?: CollaborativeDocumentEntity['permissions'];
  settings?: CollaborativeDocumentEntity['settings'];
}

interface JoinSessionParams {
  documentId: string;
  userId: string;
  userName: string;
  userEmail?: string;
  userAvatar?: string;
  role: UserRole;
  connectionId?: string;
  deviceId?: string;
  clientInfo?: string;
}

@Injectable()
export class DocumentSessionService {
  private readonly logger = new Logger(DocumentSessionService.name);
  private activeSessions = new Map<string, DocumentSessionEntity>();
  private documentVersions = new Map<string, number>();
  private pendingOperations = new Map<string, DocumentOperationEntity[]>();

  constructor(
    @InjectRepository(CollaborativeDocumentEntity)
    private readonly documentRepo: Repository<CollaborativeDocumentEntity>,
    @InjectRepository(DocumentSessionEntity)
    private readonly sessionRepo: Repository<DocumentSessionEntity>,
    @InjectRepository(DocumentOperationEntity)
    private readonly operationRepo: Repository<DocumentOperationEntity>,
    @InjectRepository(PresenceEntity)
    private readonly presenceRepo: Repository<PresenceEntity>,
    @InjectRepository(CommentEntity)
    private readonly commentRepo: Repository<CommentEntity>,
    private readonly otService: OperationalTransformService,
    private readonly eventEmitter: EventEmitter2,
  ) {}

  async createDocument(params: CreateDocumentParams): Promise<CollaborativeDocumentEntity> {
    const document = this.documentRepo.create({
      organization_id: params.organizationId,
      owner_id: params.ownerId,
      title: params.title,
      description: params.description,
      type: params.type || DocumentType.RICH_TEXT,
      content: params.content || this.getDefaultContent(params.type || DocumentType.RICH_TEXT),
      initial_content: params.content || this.getDefaultContent(params.type || DocumentType.RICH_TEXT),
      version: 1,
      status: DocumentStatus.DRAFT,
      permissions: params.permissions || {
        owners: [params.ownerId],
        editors: [],
        commenters: [],
        viewers: [],
        public_access: 'none',
      },
      settings: params.settings || {
        auto_save_interval_ms: 5000,
        max_history_size: 1000,
        allow_anonymous: false,
        require_approval_for_changes: false,
        track_changes: true,
        show_presence: true,
        comments_enabled: true,
        suggestions_enabled: true,
        read_only: false,
      },
    });

    const saved = await this.documentRepo.save(document);
    this.documentVersions.set(saved.id, 1);

    this.eventEmitter.emit('collaborative.document.created', {
      documentId: saved.id,
      organizationId: params.organizationId,
      ownerId: params.ownerId,
    });

    return saved;
  }

  private getDefaultContent(type: DocumentType): any {
    switch (type) {
      case DocumentType.TEXT:
      case DocumentType.MARKDOWN:
      case DocumentType.CODE:
        return '';
      case DocumentType.RICH_TEXT:
      case DocumentType.CONTRACT:
      case DocumentType.PROPOSAL:
      case DocumentType.SPECIFICATION:
        return { type: 'doc', content: [] };
      case DocumentType.SPREADSHEET:
        return { sheets: [{ name: 'Sheet1', cells: {} }] };
      default:
        return '';
    }
  }

  async getDocument(documentId: string): Promise<CollaborativeDocumentEntity | null> {
    return this.documentRepo.findOne({ where: { id: documentId } });
  }

  async getDocuments(organizationId: string, filters?: {
    status?: DocumentStatus;
    type?: DocumentType;
    ownerId?: string;
  }): Promise<CollaborativeDocumentEntity[]> {
    const query = this.documentRepo.createQueryBuilder('d')
      .where('d.organization_id = :orgId', { orgId: organizationId });

    if (filters?.status) {
      query.andWhere('d.status = :status', { status: filters.status });
    }
    if (filters?.type) {
      query.andWhere('d.type = :type', { type: filters.type });
    }
    if (filters?.ownerId) {
      query.andWhere('d.owner_id = :ownerId', { ownerId: filters.ownerId });
    }

    return query.orderBy('d.updated_at', 'DESC').getMany();
  }

  async updateDocument(
    documentId: string,
    updates: Partial<Pick<CollaborativeDocumentEntity, 'title' | 'description' | 'content' | 'status' | 'permissions' | 'settings' | 'metadata'>>
  ): Promise<CollaborativeDocumentEntity> {
    const document = await this.getDocument(documentId);
    if (!document) throw new Error(`Document ${documentId} not found`);

    Object.assign(document, updates);
    document.updated_at = new Date();

    if (updates.content !== undefined) {
      document.version++;
      this.documentVersions.set(documentId, document.version);
    }

    const saved = await this.documentRepo.save(document);

    this.eventEmitter.emit('collaborative.document.updated', {
      documentId,
      version: document.version,
      updates: Object.keys(updates),
    });

    return saved;
  }

  async joinSession(params: JoinSessionParams): Promise<DocumentSessionEntity> {
    const document = await this.getDocument(params.documentId);
    if (!document) throw new Error(`Document ${params.documentId} not found`);

    // Check if user already has active session
    const existingSession = await this.sessionRepo.findOne({
      where: {
        document_id: params.documentId,
        user_id: params.userId,
        status: SessionStatus.ACTIVE,
      },
    });

    if (existingSession) {
      // Update existing session
      existingSession.connection_id = params.connectionId;
      existingSession.device_id = params.deviceId;
      existingSession.client_info = params.clientInfo;
      existingSession.status = SessionStatus.ACTIVE;
      existingSession.last_activity_at = new Date();
      existingSession.idle_since = null;
      return this.sessionRepo.save(existingSession);
    }

    const session = this.sessionRepo.create({
      document_id: params.documentId,
      user_id: params.userId,
      user_name: params.userName,
      user_email: params.userEmail,
      user_avatar: params.userAvatar,
      role: params.role,
      connection_id: params.connectionId,
      device_id: params.deviceId,
      client_info: params.clientInfo,
      status: SessionStatus.ACTIVE,
      joined_at: new Date(),
      last_activity_at: new Date(),
    });

    const saved = await this.sessionRepo.save(session);
    this.activeSessions.set(saved.id, saved);

    // Create presence entry
    await this.updatePresence(params.documentId, params.userId, {
      type: PresenceType.ACTIVE,
      data: { role: params.role, joinedAt: new Date() },
    });

    this.eventEmitter.emit('collaborative.session.joined', {
      sessionId: saved.id,
      documentId: params.documentId,
      userId: params.userId,
      role: params.role,
    });

    return saved;
  }

  async leaveSession(sessionId: string): Promise<void> {
    const session = await this.sessionRepo.findOne({ where: { id: sessionId } });
    if (!session) return;

    session.status = SessionStatus.ENDED;
    session.left_at = new Date();
    await this.sessionRepo.save(session);

    this.activeSessions.delete(sessionId);

    // Remove presence
    await this.removePresence(session.document_id, session.user_id);

    this.eventEmitter.emit('collaborative.session.left', {
      sessionId,
      documentId: session.document_id,
      userId: session.user_id,
    });
  }

  async updateSessionActivity(sessionId: string, updates: {
    cursor?: DocumentSessionEntity['cursor'];
    viewport?: DocumentSessionEntity['viewport'];
    selection?: DocumentSessionEntity['selection'];
  }): Promise<void> {
    const session = this.activeSessions.get(sessionId);
    if (!session) return;

    if (updates.cursor) session.cursor = updates.cursor;
    if (updates.viewport) session.viewport = updates.viewport;
    if (updates.selection) session.selection = updates.selection;

    session.last_activity_at = new Date();
    session.idle_since = null;

    await this.sessionRepo.save(session);

    // Update presence
    if (updates.cursor) {
      await this.updatePresence(session.document_id, session.user_id, {
        type: PresenceType.CURSOR,
        data: updates.cursor,
      });
    }
    if (updates.selection) {
      await this.updatePresence(session.document_id, session.user_id, {
        type: PresenceType.SELECTION,
        data: updates.selection,
      });
    }
  }

  async submitOperation(
    documentId: string,
    sessionId: string,
    userId: string,
    operations: TextOperation[],
    baseVersion: number,
    metadata?: DocumentOperationEntity['metadata']
  ): Promise<{ operation: DocumentOperationEntity; transformed: boolean }> {
    const document = await this.getDocument(documentId);
    if (!document) throw new Error(`Document ${documentId} not found`);

    const currentVersion = this.documentVersions.get(documentId) || document.version;

    // Check if operation needs transformation
    let transformed = false;
    let finalOperations = operations;

    if (baseVersion < currentVersion) {
      // Get operations since base version
      const concurrentOps = await this.operationRepo.find({
        where: {
          document_id: documentId,
          version: baseVersion,
        },
        order: { created_at: 'ASC' },
      });

      // Transform against concurrent operations
      const compositeOp: CompositeOperation = {
        id: `op_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`,
        userId,
        documentId,
        baseVersion,
        operations,
        timestamp: Date.now(),
      };

      for (const concurrentOp of concurrentOps) {
        const histComposite: CompositeOperation = {
          id: concurrentOp.id,
          userId: concurrentOp.user_id,
          documentId,
          baseVersion: concurrentOp.base_version,
          operations: concurrentOp.operation as TextOperation[],
          timestamp: concurrentOp.created_at.getTime(),
        };

        const transformedComposite = this.otService.transformComposite(compositeOp, histComposite);
        finalOperations = transformedComposite.operations;
        compositeOp.operations = finalOperations;
        transformed = true;
      }
    }

    // Apply operations to document content
    let newContent = document.content;
    if (typeof newContent === 'string') {
      for (const op of finalOperations) {
        newContent = this.otService.applyOperation(newContent, op);
      }
    }

    // Create operation record
    const operation = this.operationRepo.create({
      document_id: documentId,
      session_id: sessionId,
      user_id: userId,
      type: OperationType.INSERT, // Simplified - would determine from operations
      operation: { operations: finalOperations },
      base_operation: { operations: operations },
      version: currentVersion + 1,
      base_version: baseVersion,
      status: transformed ? OperationStatus.TRANSFORMED : OperationStatus.APPLIED,
      metadata,
    });

    const savedOp = await this.operationRepo.save(operation);

    // Update document
    document.content = newContent;
    document.version = currentVersion + 1;
    document.last_edited_at = new Date();
    document.last_edited_by = userId;
    this.documentVersions.set(documentId, document.version);

    await this.documentRepo.save(document);

    // Update session stats
    await this.sessionRepo.increment({ id: sessionId }, 'operations_sent', 1);

    this.eventEmitter.emit('collaborative.operation.applied', {
      operationId: savedOp.id,
      documentId,
      userId,
      version: document.version,
      transformed,
    });

    return { operation: savedOp, transformed };
  }

  async acknowledgeOperation(operationId: string): Promise<void> {
    await this.operationRepo.update(operationId, {
      status: OperationStatus.APPLIED,
      acknowledged_at: new Date(),
    });
  }

  async getOperations(documentId: string, fromVersion: number, toVersion?: number): Promise<DocumentOperationEntity[]> {
    const query = this.operationRepo.createQueryBuilder('o')
      .where('o.document_id = :docId', { docId: documentId })
      .andWhere('o.version > :fromVersion', { fromVersion })
      .orderBy('o.version', 'ASC');

    if (toVersion) {
      query.andWhere('o.version <= :toVersion', { toVersion });
    }

    return query.getMany();
  }

  async getDocumentHistory(documentId: string, limit = 100): Promise<DocumentOperationEntity[]> {
    return this.operationRepo.find({
      where: { document_id: documentId },
      order: { created_at: 'DESC' },
      take: limit,
    });
  }

  // Presence management
  async updatePresence(
    documentId: string,
    userId: string,
    presence: { type: PresenceType; data: Record<string, any>; expiresInMs?: number }
  ): Promise<PresenceEntity> {
    let existing = await this.presenceRepo.findOne({
      where: { document_id: documentId, user_id: userId, type: presence.type },
    });

    const expiresAt = presence.expiresInMs
      ? new Date(Date.now() + presence.expiresInMs)
      : new Date(Date.now() + 30000); // Default 30s TTL

    if (existing) {
      existing.data = presence.data;
      existing.expires_at = expiresAt;
      existing.is_active = true;
      return this.presenceRepo.save(existing);
    }

    const entity = this.presenceRepo.create({
      document_id: documentId,
      user_id: userId,
      user_name: '', // Would be populated from session
      user_color: this.generateUserColor(userId),
      type: presence.type,
      data: presence.data,
      expires_at: expiresAt,
      is_active: true,
    });

    return this.presenceRepo.save(entity);
  }

  async removePresence(documentId: string, userId: string): Promise<void> {
    await this.presenceRepo.update(
      { document_id: documentId, user_id: userId },
      { is_active: false }
    );
  }

  async getActivePresence(documentId: string): Promise<PresenceEntity[]> {
    return this.presenceRepo.find({
      where: {
        document_id: documentId,
        is_active: true,
      },
    });
  }

  async cleanupExpiredPresence(): Promise<number> {
    const result = await this.presenceRepo
      .createQueryBuilder()
      .update(PresenceEntity)
      .set({ is_active: false })
      .where('expires_at < :now', { now: new Date() })
      .andWhere('is_active = :active', { active: true })
      .execute();

    return result.affected || 0;
  }

  // Comments
  async addComment(params: {
    documentId: string;
    userId: string;
    userName: string;
    userAvatar?: string;
    content: string;
    type?: CommentType;
    anchor?: CommentEntity['anchor'];
    highlightedText?: string;
    parentCommentId?: string;
    mentions?: string[];
  }): Promise<CommentEntity> {
    const comment = this.commentRepo.create({
      document_id: params.documentId,
      user_id: params.userId,
      user_name: params.userName,
      user_avatar: params.userAvatar,
      type: params.type || CommentType.COMMENT,
      content: params.content,
      anchor: params.anchor,
      highlighted_text: params.highlightedText,
      parent_comment_id: params.parentCommentId,
      mentions: params.mentions,
      status: CommentStatus.OPEN,
    });

    const saved = await this.commentRepo.save(comment);

    this.eventEmitter.emit('collaborative.comment.added', {
      commentId: saved.id,
      documentId: params.documentId,
      userId: params.userId,
    });

    return saved;
  }

  async getComments(documentId: string, filters?: {
    status?: CommentStatus;
    parentCommentId?: string;
  }): Promise<CommentEntity[]> {
    const query = this.commentRepo.createQueryBuilder('c')
      .where('c.document_id = :docId', { docId: documentId });

    if (filters?.status) {
      query.andWhere('c.status = :status', { status: filters.status });
    }
    if (filters?.parentCommentId) {
      query.andWhere('c.parent_comment_id = :parentId', { parentId: filters.parentCommentId });
    } else {
      query.andWhere('c.parent_comment_id IS NULL');
    }

    return query.orderBy('c.created_at', 'ASC').getMany();
  }

  async updateComment(
    commentId: string,
    updates: Partial<Pick<CommentEntity, 'content' | 'rich_content' | 'status' | 'resolved_by'>>
  ): Promise<CommentEntity> {
    const comment = await this.commentRepo.findOne({ where: { id: commentId } });
    if (!comment) throw new Error(`Comment ${commentId} not found`);

    Object.assign(comment, updates);

    if (updates.status === CommentStatus.RESOLVED && !comment.resolved_at) {
      comment.resolved_at = new Date();
      comment.resolved_by = updates.resolved_by;
    }

    return this.commentRepo.save(comment);
  }

  async addReaction(commentId: string, userId: string, emoji: string): Promise<CommentEntity> {
    const comment = await this.commentRepo.findOne({ where: { id: commentId } });
    if (!comment) throw new Error(`Comment ${commentId} not found`);

    const reactions = comment.reactions || [];
    const existing = reactions.find(r => r.emoji === emoji);

    if (existing) {
      if (!existing.users.includes(userId)) {
        existing.users.push(userId);
        existing.count++;
      }
    } else {
      reactions.push({ emoji, users: [userId], count: 1 });
    }

    comment.reactions = reactions;
    return this.commentRepo.save(comment);
  }

  async removeReaction(commentId: string, userId: string, emoji: string): Promise<CommentEntity> {
    const comment = await this.commentRepo.findOne({ where: { id: commentId } });
    if (!comment) throw new Error(`Comment ${commentId} not found`);

    const reactions = comment.reactions || [];
    const existing = reactions.find(r => r.emoji === emoji);

    if (existing) {
      existing.users = existing.users.filter(u => u !== userId);
      existing.count = existing.users.length;
      if (existing.count === 0) {
        comment.reactions = reactions.filter(r => r.emoji !== emoji);
      }
    }

    return this.commentRepo.save(comment);
  }

  // Session management
  async getActiveSessions(documentId: string): Promise<DocumentSessionEntity[]> {
    return this.sessionRepo.find({
      where: { document_id: documentId, status: SessionStatus.ACTIVE },
    });
  }

  async getUserSessions(userId: string): Promise<DocumentSessionEntity[]> {
    return this.sessionRepo.find({
      where: { user_id: userId, status: SessionStatus.ACTIVE },
    });
  }

  async markIdleSessions(): Promise<number> {
    const idleThreshold = new Date(Date.now() - 5 * 60 * 1000); // 5 minutes

    const result = await this.sessionRepo
      .createQueryBuilder()
      .update(DocumentSessionEntity)
      .set({ status: SessionStatus.IDLE, idle_since: new Date() })
      .where('status = :active', { active: SessionStatus.ACTIVE })
      .andWhere('last_activity_at < :threshold', { threshold: idleThreshold })
      .execute();

    return result.affected || 0;
  }

  private generateUserColor(userId: string): string {
    const colors = [
      '#FF6B6B', '#4ECDC4', '#45B7D1', '#FFBE0B', '#FB5607',
      '#8338EC', '#3A86FF', '#06D6A0', '#118AB2', '#EF476F',
    ];
    let hash = 0;
    for (let i = 0; i < userId.length; i++) {
      hash = userId.charCodeAt(i) + ((hash << 5) - hash);
    }
    return colors[Math.abs(hash) % colors.length];
  }
}