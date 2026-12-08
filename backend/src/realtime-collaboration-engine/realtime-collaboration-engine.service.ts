import {
  Injectable,
  NotFoundException,
  BadRequestException,
  ForbiddenException,
  Inject,
  forwardRef,
  Logger,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, DataSource, In, LessThan, Between, MoreThanOrEqual } from 'typeorm';
import { Cron, CronExpression } from '@nestjs/schedule';
import { EventEmitter2 } from '@nestjs/event-emitter';
import * as crypto from 'crypto';
import { v4 as uuidv4 } from 'uuid';

import {
  CollaborationSessionEntity,
  CollaborationSessionType,
  SessionStatus,
  CollaborationParticipantEntity,
  ParticipantRole,
  PresenceStatus,
  CollaborationOperationEntity,
  OperationType,
  CollaborationCommentEntity,
  CollaborationPresenceEntity,
  CollaborationSnapshotEntity,
  CollaborationInvitationEntity,
  ConflictResolutionStrategy,
} from './entities/realtime-collaboration.entity';
import { Organization } from '../iam/entities/organization.entity';
import { User } from '../iam/entities/user.entity';
import { AuditService } from '../audit/audit.service';
import { NotificationService } from '../notifications/services/notification.service';
import { ActivityService } from '../activity/activity.service';
import { ConfigService } from '@nestjs/config';

/**
 * In-flight shape of a collaboration operation. This is the plain-object view
 * used while transforming/buffering ops in memory; the persisted row is
 * `CollaborationOperationEntity`. Fields present on the entity but absent here
 * are optional so an entity can be held in an `Operation` slot (and vice versa
 * for `DeepPartial` writes).
 */
interface Operation {
  id: string;
  sessionId?: string;
  type: OperationType;
  path: (string | number)[];
  operation: Record<string, any>;
  userId: string;
  version: number;
  baseVersion: number;
  timestamp?: Date;
  createdAt?: Date;
  metadata?: Record<string, any>;
  transformed?: boolean;
  transformedOperations?: Record<string, any>[];
  isAcknowledged?: boolean;
  acknowledgedAt?: Date;
}

interface TransformedOperation {
  operation: Operation;
  transformedAgainst: Operation[];
}

interface CursorPosition {
  x: number;
  y: number;
  selectionStart?: number;
  selectionEnd?: number;
  elementId?: string;
}

interface Viewport {
  x: number;
  y: number;
  width: number;
  height: number;
  zoom: number;
}

interface SessionState {
  sessionId: string;
  version: number;
  content: Record<string, any>;
  participants: Map<string, CollaborationParticipantEntity>;
  pendingOperations: Operation[];
  acknowledgedOperations: Map<string, Operation>;
  operationHistory: Operation[];
}

@Injectable()
export class RealtimeCollaborationEngineService {
  private readonly logger = new Logger(RealtimeCollaborationEngineService.name);
  private sessionStates = new Map<string, SessionState>();
  private participantConnections = new Map<string, Map<string, string>>(); // sessionId -> userId -> connectionId

  constructor(
    @InjectRepository(CollaborationSessionEntity)
    private readonly sessionRepo: Repository<CollaborationSessionEntity>,
    @InjectRepository(CollaborationParticipantEntity)
    private readonly participantRepo: Repository<CollaborationParticipantEntity>,
    @InjectRepository(CollaborationOperationEntity)
    private readonly operationRepo: Repository<CollaborationOperationEntity>,
    @InjectRepository(CollaborationCommentEntity)
    private readonly commentRepo: Repository<CollaborationCommentEntity>,
    @InjectRepository(CollaborationPresenceEntity)
    private readonly presenceRepo: Repository<CollaborationPresenceEntity>,
    @InjectRepository(CollaborationSnapshotEntity)
    private readonly snapshotRepo: Repository<CollaborationSnapshotEntity>,
    @InjectRepository(CollaborationInvitationEntity)
    private readonly invitationRepo: Repository<CollaborationInvitationEntity>,
    @InjectRepository(Organization)
    private readonly orgRepo: Repository<Organization>,
    @InjectRepository(User)
    private readonly userRepo: Repository<User>,
    private readonly dataSource: DataSource,
    private readonly eventEmitter: EventEmitter2,
    private readonly auditService: AuditService,
    private readonly notificationService: NotificationService,
    private readonly activityService: ActivityService,
    private readonly configService: ConfigService,
  ) {}

  // ==================== SESSION MANAGEMENT ====================

  async createSession(
    organizationId: string,
    userId: string,
    data: {
      name: string;
      description?: string;
      type: CollaborationSessionType;
      resourceId?: string;
      resourceType?: string;
      initialContent?: Record<string, any>;
      conflictResolution?: ConflictResolutionStrategy;
      settings?: CollaborationSessionEntity['settings'];
      permissions?: Record<string, string[]>;
    },
  ): Promise<CollaborationSessionEntity> {
    const org = await this.orgRepo.findOneByOrFail({ id: organizationId });
    const user = await this.userRepo.findOneByOrFail({ id: userId });

    const session = this.sessionRepo.create({
      organizationId,
      name: data.name,
      description: data.description,
      type: data.type,
      resourceId: data.resourceId,
      resourceType: data.resourceType,
      initialContent: data.initialContent || {},
      conflictResolution: data.conflictResolution || ConflictResolutionStrategy.OPERATIONAL_TRANSFORM,
      settings: data.settings || {
        maxParticipants: 50,
        allowAnonymous: false,
        requireApproval: false,
        autoSaveIntervalMs: 30000,
        historyRetentionDays: 90,
        enableCursors: true,
        enableSelection: true,
        enableComments: true,
        enableReactions: true,
        readOnly: false,
      },
      permissions: data.permissions || {},
      createdBy: userId,
    });

    const saved = await this.sessionRepo.save(session);

    // Add creator as owner
    await this.addParticipant(saved.id, userId, userId, {
      name: [user.first_name, user.last_name].filter(Boolean).join(' ') || user.email,
      role: ParticipantRole.OWNER,
      color: this.generateColor(),
    });

    // Initialize session state
    this.initializeSessionState(saved.id, saved.initialContent);

    await this.auditService.log({
      organizationId,
      userId,
      action: 'collaboration_session.create',
      entityType: 'collaboration_session',
      entityId: saved.id,
      metadata: { name: data.name, type: data.type },
    });

    return saved;
  }

  private initializeSessionState(sessionId: string, initialContent: Record<string, any>): void {
    this.sessionStates.set(sessionId, {
      sessionId,
      version: 0,
      content: { ...initialContent },
      participants: new Map(),
      pendingOperations: [],
      acknowledgedOperations: new Map(),
      operationHistory: [],
    });
  }

  private generateColor(): string {
    const colors = [
      '#FF6B6B', '#4ECDC4', '#45B7D1', '#FFBE0B', '#FB5607',
      '#8338EC', '#3A86FF', '#06D6A0', '#118AB2', '#EF476F',
    ];
    return colors[Math.floor(Math.random() * colors.length)];
  }

  async getSession(organizationId: string, sessionId: string): Promise<CollaborationSessionEntity> {
    const session = await this.sessionRepo.findOne({
      where: { id: sessionId, organizationId },
      relations: ['organization', 'creator'],
    });
    if (!session) {
      throw new NotFoundException('Session not found');
    }
    return session;
  }

  async listSessions(
    organizationId: string,
    filters?: {
      type?: CollaborationSessionType;
      status?: SessionStatus;
      resourceId?: string;
      createdBy?: string;
    },
  ): Promise<CollaborationSessionEntity[]> {
    const query = this.sessionRepo.createQueryBuilder('session')
      .where('session.organizationId = :organizationId', { organizationId });

    if (filters?.type) {
      query.andWhere('session.type = :type', { type: filters.type });
    }
    if (filters?.status) {
      query.andWhere('session.status = :status', { status: filters.status });
    }
    if (filters?.resourceId) {
      query.andWhere('session.resourceId = :resourceId', { resourceId: filters.resourceId });
    }
    if (filters?.createdBy) {
      query.andWhere('session.createdBy = :createdBy', { createdBy: filters.createdBy });
    }

    return query.orderBy('session.updatedAt', 'DESC').limit(100).getMany();
  }

  async updateSession(
    organizationId: string,
    sessionId: string,
    userId: string,
    data: Partial<CollaborationSessionEntity>,
  ): Promise<CollaborationSessionEntity> {
    const session = await this.getSession(organizationId, sessionId);

    // Check permissions
    const participant = await this.participantRepo.findOne({
      where: { sessionId, userId },
    });
    if (!participant || ![ParticipantRole.OWNER, ParticipantRole.EDITOR].includes(participant.role)) {
      throw new ForbiddenException('Insufficient permissions to update session');
    }

    Object.assign(session, data);
    const saved = await this.sessionRepo.save(session);

    await this.auditService.log({
      organizationId,
      userId,
      action: 'collaboration_session.update',
      entityType: 'collaboration_session',
      entityId: sessionId,
      metadata: data,
    });

    return saved;
  }

  async endSession(organizationId: string, sessionId: string, userId: string): Promise<CollaborationSessionEntity> {
    const session = await this.getSession(organizationId, sessionId);

    const participant = await this.participantRepo.findOne({
      where: { sessionId, userId },
    });
    if (!participant || participant.role !== ParticipantRole.OWNER) {
      throw new ForbiddenException('Only the owner can end the session');
    }

    session.status = SessionStatus.ENDED;
    session.endedAt = new Date();
    const saved = await this.sessionRepo.save(session);

    // Create final snapshot
    await this.createSnapshot(sessionId, userId);

    // Notify all participants
    this.eventEmitter.emit('collaboration.session.ended', {
      sessionId,
      organizationId,
      endedBy: userId,
    });

    // Clean up session state
    this.sessionStates.delete(sessionId);
    this.participantConnections.delete(sessionId);

    await this.auditService.log({
      organizationId,
      userId,
      action: 'collaboration_session.end',
      entityType: 'collaboration_session',
      entityId: sessionId,
    });

    return saved;
  }

  async archiveSession(organizationId: string, sessionId: string, userId: string): Promise<CollaborationSessionEntity> {
    const session = await this.getSession(organizationId, sessionId);

    const participant = await this.participantRepo.findOne({
      where: { sessionId, userId },
    });
    if (!participant || participant.role !== ParticipantRole.OWNER) {
      throw new ForbiddenException('Only the owner can archive the session');
    }

    session.status = SessionStatus.ARCHIVED;
    session.archivedAt = new Date();
    const saved = await this.sessionRepo.save(session);

    // Clean up session state
    this.sessionStates.delete(sessionId);
    this.participantConnections.delete(sessionId);

    await this.auditService.log({
      organizationId,
      userId,
      action: 'collaboration_session.archive',
      entityType: 'collaboration_session',
      entityId: sessionId,
    });

    return saved;
  }

  // ==================== PARTICIPANT MANAGEMENT ====================

  async addParticipant(
    sessionId: string,
    invitedBy: string,
    userId: string,
    data: {
      name: string;
      role?: ParticipantRole;
      color?: string;
      avatarUrl?: string;
      anonymousId?: string;
      permissions?: string[];
    },
  ): Promise<CollaborationParticipantEntity> {
    const session = await this.sessionRepo.findOneByOrFail({ id: sessionId });

    if (session.status !== SessionStatus.ACTIVE && session.status !== SessionStatus.PAUSED) {
      throw new BadRequestException('Cannot join inactive session');
    }

    // Check max participants
    const currentCount = await this.participantRepo.count({ where: { sessionId, leftAt: null } });
    if (currentCount >= (session.settings?.maxParticipants || 50)) {
      throw new BadRequestException('Session has reached maximum participants');
    }

    // Check if user already in session
    let participant = await this.participantRepo.findOne({
      where: { sessionId, userId },
    });

    if (participant) {
      // Rejoin
      participant.leftAt = null;
      participant.status = PresenceStatus.ONLINE;
      participant.joinedAt = new Date();
      participant.role = data.role || participant.role;
      participant.name = data.name;
      if (data.color) participant.color = data.color;
      if (data.avatarUrl) participant.avatarUrl = data.avatarUrl;
      participant = await this.participantRepo.save(participant);
    } else {
      participant = this.participantRepo.create({
        sessionId,
        userId,
        anonymousId: data.anonymousId,
        name: data.name,
        color: data.color || this.generateColor(),
        avatarUrl: data.avatarUrl,
        role: data.role || ParticipantRole.VIEWER,
        status: PresenceStatus.ONLINE,
        permissions: data.permissions || [],
      });
      participant = await this.participantRepo.save(participant);
    }

    // Update session state
    const state = this.sessionStates.get(sessionId);
    if (state) {
      state.participants.set(participant.id, participant);
    }

    // Notify others
    this.eventEmitter.emit('collaboration.participant.joined', {
      sessionId,
      participant,
      invitedBy,
    });

    await this.auditService.log({
      organizationId: session.organizationId,
      userId: invitedBy,
      action: 'collaboration_participant.add',
      entityType: 'collaboration_participant',
      entityId: participant.id,
      metadata: { userId, role: data.role },
    });

    return participant;
  }

  async removeParticipant(
    sessionId: string,
    userId: string,
    removedBy: string,
  ): Promise<void> {
    const participant = await this.participantRepo.findOne({
      where: { sessionId, userId },
    });

    if (!participant) {
      throw new NotFoundException('Participant not found');
    }

    const session = await this.getSession(participant.session.organizationId, sessionId);
    
    const remover = await this.participantRepo.findOne({
      where: { sessionId, userId: removedBy },
    });

    if (!remover || (remover.role !== ParticipantRole.OWNER && remover.userId !== userId)) {
      throw new ForbiddenException('Insufficient permissions to remove participant');
    }

    participant.leftAt = new Date();
    participant.status = PresenceStatus.OFFLINE;
    await this.participantRepo.save(participant);

    // Update session state
    const state = this.sessionStates.get(sessionId);
    if (state) {
      state.participants.delete(participant.id);
    }

    // Clean up connection
    const connections = this.participantConnections.get(sessionId);
    if (connections) {
      connections.delete(userId);
    }

    // Notify others
    this.eventEmitter.emit('collaboration.participant.left', {
      sessionId,
      participantId: participant.id,
      userId,
      removedBy,
    });

    await this.auditService.log({
      organizationId: session.organizationId,
      userId: removedBy,
      action: 'collaboration_participant.remove',
      entityType: 'collaboration_participant',
      entityId: participant.id,
      metadata: { userId },
    });
  }

  async updateParticipantRole(
    sessionId: string,
    userId: string,
    newRole: ParticipantRole,
    updatedBy: string,
  ): Promise<CollaborationParticipantEntity> {
    const participant = await this.participantRepo.findOne({
      where: { sessionId, userId },
    });

    if (!participant) {
      throw new NotFoundException('Participant not found');
    }

    const session = await this.getSession(participant.session.organizationId, sessionId);
    
    const updater = await this.participantRepo.findOne({
      where: { sessionId, userId: updatedBy },
    });

    if (!updater || updater.role !== ParticipantRole.OWNER) {
      throw new ForbiddenException('Only the owner can change roles');
    }

    if (participant.role === ParticipantRole.OWNER) {
      throw new BadRequestException('Cannot change owner role');
    }

    participant.role = newRole;
    const saved = await this.participantRepo.save(participant);

    // Notify
    this.eventEmitter.emit('collaboration.participant.role_changed', {
      sessionId,
      participantId: participant.id,
      userId,
      oldRole: participant.role,
      newRole,
      updatedBy,
    });

    return saved;
  }

  async getParticipants(sessionId: string): Promise<CollaborationParticipantEntity[]> {
    return this.participantRepo.find({
      where: { sessionId },
      relations: ['user'],
      order: { joinedAt: 'ASC' },
    });
  }

  // ==================== OPERATIONAL TRANSFORMATION ====================

  async applyOperation(
    sessionId: string,
    userId: string,
    operation: Pick<Operation, 'type' | 'path' | 'operation'> & Partial<Pick<Operation, 'baseVersion' | 'metadata'>>,
  ): Promise<{ operation: CollaborationOperationEntity; transformed: boolean }> {
    const session = await this.sessionRepo.findOneByOrFail({ id: sessionId });
    
    if (session.status !== SessionStatus.ACTIVE) {
      throw new BadRequestException('Session is not active');
    }

    const participant = await this.participantRepo.findOne({
      where: { sessionId, userId },
    });

    if (!participant || participant.leftAt) {
      throw new ForbiddenException('Not a participant in this session');
    }

    if (session.settings?.readOnly && participant.role === ParticipantRole.VIEWER) {
      throw new ForbiddenException('Session is read-only');
    }

    const state = await this.getOrCreateSessionState(sessionId);
    const currentVersion = state.version;

    // Create operation entity
    const opEntity = this.operationRepo.create({
      sessionId,
      userId,
      version: currentVersion + 1,
      baseVersion: operation.baseVersion || currentVersion,
      type: operation.type,
      path: operation.path,
      operation: operation.operation,
      metadata: operation.metadata,
    });

    // Transform operation if needed
    let transformedOps: Operation[] = [];
    let finalOperation = opEntity;

    if (session.conflictResolution === ConflictResolutionStrategy.OPERATIONAL_TRANSFORM) {
      const result = await this.transformOperation(state, opEntity);
      finalOperation = result.operation;
      transformedOps = result.transformedAgainst;
      finalOperation.transformed = transformedOps.length > 0;
      finalOperation.transformedOperations = transformedOps.map(op => ({
        id: op.id,
        type: op.type,
        path: op.path,
        operation: op.operation,
      }));
    } else if (session.conflictResolution === ConflictResolutionStrategy.CRDT) {
      // CRDT-based conflict resolution
      finalOperation = await this.applyCRDTOperation(state, opEntity);
    } else if (session.conflictResolution === ConflictResolutionStrategy.LAST_WRITE_WINS) {
      // Last write wins - just apply at current version
      finalOperation.version = currentVersion + 1;
      finalOperation.baseVersion = currentVersion;
    }

    // Apply operation to content
    this.applyOperationToContent(state, finalOperation);

    // Save operation
    finalOperation = await this.operationRepo.save(finalOperation);

    // Update session version
    state.version = finalOperation.version;
    state.operationHistory.push(finalOperation);
    state.acknowledgedOperations.set(finalOperation.id, finalOperation);

    // Trim history if too large
    if (state.operationHistory.length > 10000) {
      state.operationHistory = state.operationHistory.slice(-5000);
    }

    // Update session in database periodically
    if (state.version % 100 === 0) {
      await this.sessionRepo.update(sessionId, { currentVersion: state.version });
    }

    // Emit to other participants
    this.eventEmitter.emit('collaboration.operation', {
      sessionId,
      operation: finalOperation,
      userId,
    });

    return { operation: finalOperation, transformed: finalOperation.transformed };
  }

  private async getOrCreateSessionState(sessionId: string): Promise<SessionState> {
    let state = this.sessionStates.get(sessionId);
    if (!state) {
      const session = await this.sessionRepo.findOneByOrFail({ id: sessionId });
      state = {
        sessionId,
        version: session.currentVersion,
        content: session.initialContent || {},
        participants: new Map(),
        pendingOperations: [],
        acknowledgedOperations: new Map(),
        operationHistory: [],
      };
      this.sessionStates.set(sessionId, state);
    }
    return state;
  }

  private async transformOperation(
    state: SessionState,
    operation: CollaborationOperationEntity,
  ): Promise<{ operation: CollaborationOperationEntity; transformedAgainst: Operation[] }> {
    const concurrentOps = state.operationHistory.filter(
      op => op.version > operation.baseVersion && op.userId !== operation.userId
    );

    let transformedOp = { ...operation };
    const transformedAgainst: Operation[] = [];

    for (const concurrentOp of concurrentOps) {
      transformedOp = this.transformAgainst(transformedOp, concurrentOp);
      transformedAgainst.push(concurrentOp);
    }

    transformedOp.version = state.version + 1;
    transformedOp.baseVersion = state.version;

    return { operation: transformedOp, transformedAgainst };
  }

  private transformAgainst(
    op1: CollaborationOperationEntity,
    op2: Operation,
  ): CollaborationOperationEntity {
    // Simplified operational transformation
    // In production, use a proper OT library like ShareDB or Yjs
    const transformed = { ...op1 };

    // For text operations, adjust positions based on concurrent operations
    if (op1.type === OperationType.INSERT && op2.type === OperationType.INSERT) {
      if (this.pathsEqual(op1.path, op2.path)) {
        const op1Pos = op1.operation.position || 0;
        const op2Pos = op2.operation.position || 0;
        const op2Length = (op2.operation.text || '').length;

        if (op1Pos >= op2Pos) {
          transformed.operation = {
            ...op1.operation,
            position: op1Pos + op2Length,
          };
        }
      }
    } else if (op1.type === OperationType.INSERT && op2.type === OperationType.DELETE) {
      if (this.pathsEqual(op1.path, op2.path)) {
        const op1Pos = op1.operation.position || 0;
        const op2Pos = op2.operation.position || 0;
        const op2Length = op2.operation.length || 0;

        if (op1Pos > op2Pos) {
          transformed.operation = {
            ...op1.operation,
            position: Math.max(op2Pos, op1Pos - op2Length),
          };
        }
      }
    } else if (op1.type === OperationType.DELETE && op2.type === OperationType.INSERT) {
      if (this.pathsEqual(op1.path, op2.path)) {
        const op1Pos = op1.operation.position || 0;
        const op1Length = op1.operation.length || 0;
        const op2Pos = op2.operation.position || 0;
        const op2Length = (op2.operation.text || '').length;

        if (op1Pos >= op2Pos) {
          transformed.operation = {
            ...op1.operation,
            position: op1Pos + op2Length,
          };
        } else if (op1Pos + op1Length > op2Pos) {
          transformed.operation = {
            ...op1.operation,
            length: op1Length + op2Length,
          };
        }
      }
    } else if (op1.type === OperationType.DELETE && op2.type === OperationType.DELETE) {
      if (this.pathsEqual(op1.path, op2.path)) {
        const op1Pos = op1.operation.position || 0;
        const op1Length = op1.operation.length || 0;
        const op2Pos = op2.operation.position || 0;
        const op2Length = op2.operation.length || 0;

        if (op1Pos >= op2Pos + op2Length) {
          transformed.operation = {
            ...op1.operation,
            position: op1Pos - op2Length,
          };
        } else if (op1Pos + op1Length <= op2Pos) {
          // No change needed
        } else {
          // Overlapping deletes - complex case
          const overlapStart = Math.max(op1Pos, op2Pos);
          const overlapEnd = Math.min(op1Pos + op1Length, op2Pos + op2Length);
          const overlap = Math.max(0, overlapEnd - overlapStart);

          if (op1Pos < op2Pos) {
            transformed.operation = {
              ...op1.operation,
              length: op1Length - overlap,
            };
          } else {
            transformed.operation = {
              ...op1.operation,
              position: op2Pos,
              length: op1Length - overlap,
            };
          }
        }
      }
    }

    return transformed;
  }

  private pathsEqual(path1: (string | number)[], path2: (string | number)[]): boolean {
    if (path1.length !== path2.length) return false;
    return path1.every((v, i) => v === path2[i]);
  }

  private applyOperationToContent(state: SessionState, operation: CollaborationOperationEntity): void {
    const path = operation.path;
    let target: any = state.content;

    // Navigate to parent of target
    for (let i = 0; i < path.length - 1; i++) {
      const key = path[i];
      if (target[key] === undefined) {
        target[key] = typeof path[i + 1] === 'number' ? [] : {};
      }
      target = target[key];
    }

    const finalKey = path[path.length - 1];

    switch (operation.type) {
      case OperationType.INSERT:
        if (Array.isArray(target)) {
          target.splice(operation.operation.position || 0, 0, operation.operation.value);
        } else if (typeof target === 'object') {
          target[finalKey] = operation.operation.value;
        }
        break;

      case OperationType.DELETE:
        if (Array.isArray(target)) {
          target.splice(operation.operation.position || 0, operation.operation.length || 1);
        } else if (typeof target === 'object') {
          delete target[finalKey];
        }
        break;

      case OperationType.REPLACE:
        if (Array.isArray(target)) {
          target[operation.operation.position || 0] = operation.operation.value;
        } else if (typeof target === 'object') {
          target[finalKey] = operation.operation.value;
        }
        break;

      case OperationType.MOVE:
        // Move operation: remove from source, insert at destination
        break;

      case OperationType.FORMAT:
        // Format operation
        if (typeof target === 'object' && target[finalKey]) {
          target[finalKey] = { ...target[finalKey], ...operation.operation };
        }
        break;

      case OperationType.ANNOTATE:
        // Annotation operation
        break;
    }
  }

  private async applyCRDTOperation(
    state: SessionState,
    operation: CollaborationOperationEntity,
  ): Promise<CollaborationOperationEntity> {
    // CRDT-based conflict resolution
    // For now, use last-write-wins with vector clocks
    operation.version = state.version + 1;
    operation.baseVersion = state.version;
    return operation;
  }

  async getOperations(
    sessionId: string,
    fromVersion: number,
    toVersion?: number,
  ): Promise<CollaborationOperationEntity[]> {
    const query = this.operationRepo.createQueryBuilder('op')
      .where('op.sessionId = :sessionId', { sessionId })
      .andWhere('op.version > :fromVersion', { fromVersion });

    if (toVersion) {
      query.andWhere('op.version <= :toVersion', { toVersion });
    }

    return query.orderBy('op.version', 'ASC').getMany();
  }

  async acknowledgeOperation(
    sessionId: string,
    userId: string,
    operationId: string,
  ): Promise<void> {
    const operation = await this.operationRepo.findOneByOrFail({ id: operationId, sessionId });
    
    if (operation.userId !== userId) {
      // Can only acknowledge own operations
      return;
    }

    operation.isAcknowledged = true;
    operation.acknowledgedAt = new Date();
    await this.operationRepo.save(operation);

    const state = this.sessionStates.get(sessionId);
    if (state) {
      state.acknowledgedOperations.set(operationId, operation);
    }
  }

  // ==================== SNAPSHOTS ====================

  async createSnapshot(
    sessionId: string,
    userId: string,
  ): Promise<CollaborationSnapshotEntity> {
    const session = await this.sessionRepo.findOneByOrFail({ id: sessionId });
    const state = this.sessionStates.get(sessionId);

    const content = state?.content || session.initialContent || {};
    const contentStr = JSON.stringify(content);
    const checksum = crypto.createHash('sha256').update(contentStr).digest('hex');
    const sizeBytes = Buffer.byteLength(contentStr, 'utf8');

    const snapshot = this.snapshotRepo.create({
      sessionId,
      version: session.currentVersion,
      content,
      createdBy: userId,
      sizeBytes,
      checksum,
    });

    const saved = await this.snapshotRepo.save(snapshot);

    await this.auditService.log({
      organizationId: session.organizationId,
      userId,
      action: 'collaboration_snapshot.create',
      entityType: 'collaboration_snapshot',
      entityId: saved.id,
      metadata: { version: session.currentVersion, sizeBytes },
    });

    return saved;
  }

  async getSnapshots(
    sessionId: string,
    limit: number = 10,
  ): Promise<CollaborationSnapshotEntity[]> {
    return this.snapshotRepo.find({
      where: { sessionId },
      order: { version: 'DESC' },
      take: limit,
    });
  }

  async restoreSnapshot(
    sessionId: string,
    snapshotId: string,
    userId: string,
  ): Promise<CollaborationSessionEntity> {
    const snapshot = await this.snapshotRepo.findOneByOrFail({ id: snapshotId, sessionId });
    const session = await this.getSession(snapshot.session.organizationId, sessionId);

    const participant = await this.participantRepo.findOne({
      where: { sessionId, userId },
    });

    if (!participant || ![ParticipantRole.OWNER, ParticipantRole.EDITOR].includes(participant.role)) {
      throw new ForbiddenException('Insufficient permissions to restore snapshot');
    }

    // Create operation to restore content
    const restoreOp = this.operationRepo.create({
      sessionId,
      userId,
      version: session.currentVersion + 1,
      baseVersion: session.currentVersion,
      type: OperationType.REPLACE,
      path: [],
      operation: { content: snapshot.content },
      metadata: { restoredFromSnapshot: snapshotId },
    });

    const state = await this.getOrCreateSessionState(sessionId);
    this.applyOperationToContent(state, restoreOp);
    state.version = restoreOp.version;

    await this.operationRepo.save(restoreOp);
    await this.sessionRepo.update(sessionId, {
      currentVersion: restoreOp.version,
      initialContent: snapshot.content,
    });

    await this.auditService.log({
      organizationId: session.organizationId,
      userId,
      action: 'collaboration_session.restore_snapshot',
      entityType: 'collaboration_session',
      entityId: sessionId,
      metadata: { snapshotId, snapshotVersion: snapshot.version },
    });

    this.eventEmitter.emit('collaboration.session.restored', {
      sessionId,
      snapshotId,
      restoredBy: userId,
      content: snapshot.content,
    });

    return this.getSession(session.organizationId, sessionId);
  }

  // ==================== COMMENTS ====================

  async addComment(
    sessionId: string,
    userId: string,
    data: {
      content: string;
      anchor?: CollaborationCommentEntity['anchor'];
      parentId?: string;
      mentions?: string[];
    },
  ): Promise<CollaborationCommentEntity> {
    const session = await this.sessionRepo.findOneByOrFail({ id: sessionId });
    const participant = await this.participantRepo.findOne({
      where: { sessionId, userId },
    });

    if (!participant || participant.leftAt) {
      throw new ForbiddenException('Not a participant in this session');
    }

    if (!session.settings?.enableComments) {
      throw new BadRequestException('Comments are disabled for this session');
    }

    const comment = this.commentRepo.create({
      sessionId,
      userId,
      parentId: data.parentId,
      content: data.content,
      anchor: data.anchor,
      mentions: data.mentions || [],
    });

    const saved = await this.commentRepo.save(comment);

    // Notify mentioned users
    if (data.mentions?.length) {
      for (const mentionedId of data.mentions) {
        this.eventEmitter.emit('collaboration.comment.mention', {
          sessionId,
          commentId: saved.id,
          mentionedUserId: mentionedId,
          mentionedBy: userId,
        });
      }
    }

    // Notify parent comment author if reply
    if (data.parentId) {
      const parentComment = await this.commentRepo.findOneBy({ id: data.parentId });
      if (parentComment && parentComment.userId !== userId) {
        this.eventEmitter.emit('collaboration.comment.reply', {
          sessionId,
          commentId: saved.id,
          parentCommentId: data.parentId,
          repliedTo: parentComment.userId,
          repliedBy: userId,
        });
      }
    }

    this.eventEmitter.emit('collaboration.comment.added', {
      sessionId,
      comment: saved,
    });

    return saved;
  }

  async getComments(
    sessionId: string,
    filters?: {
      parentId?: string;
      status?: string;
      anchor?: boolean;
    },
  ): Promise<CollaborationCommentEntity[]> {
    const query = this.commentRepo.createQueryBuilder('comment')
      .where('comment.sessionId = :sessionId', { sessionId })
      .leftJoinAndSelect('comment.user', 'user')
      .leftJoinAndSelect('comment.replies', 'replies')
      .leftJoinAndSelect('replies.user', 'replyUser');

    if (filters?.parentId) {
      query.andWhere('comment.parentId = :parentId', { parentId: filters.parentId });
    } else {
      query.andWhere('comment.parentId IS NULL');
    }

    if (filters?.status) {
      query.andWhere('comment.status = :status', { status: filters.status });
    }

    if (filters?.anchor === false) {
      query.andWhere('comment.anchor IS NULL');
    }

    return query.orderBy('comment.createdAt', 'ASC').getMany();
  }

  async resolveComment(
    sessionId: string,
    commentId: string,
    userId: string,
  ): Promise<CollaborationCommentEntity> {
    const comment = await this.commentRepo.findOneByOrFail({ id: commentId, sessionId });

    const participant = await this.participantRepo.findOne({
      where: { sessionId, userId },
    });

    if (!participant || ![ParticipantRole.OWNER, ParticipantRole.EDITOR].includes(participant.role)) {
      throw new ForbiddenException('Insufficient permissions to resolve comment');
    }

    comment.status = 'resolved';
    comment.resolvedBy = userId;
    comment.resolvedAt = new Date();
    const saved = await this.commentRepo.save(comment);

    this.eventEmitter.emit('collaboration.comment.resolved', {
      sessionId,
      commentId,
      resolvedBy: userId,
    });

    return saved;
  }

  async addReaction(
    sessionId: string,
    commentId: string,
    userId: string,
    reaction: string,
  ): Promise<CollaborationCommentEntity> {
    const comment = await this.commentRepo.findOneByOrFail({ id: commentId, sessionId });

    const reactions = comment.reactions || {};
    if (!reactions[reaction]) {
      reactions[reaction] = [];
    }

    if (!reactions[reaction].includes(userId)) {
      reactions[reaction].push(userId);
    }

    comment.reactions = reactions;
    return this.commentRepo.save(comment);
  }

  async removeReaction(
    sessionId: string,
    commentId: string,
    userId: string,
    reaction: string,
  ): Promise<CollaborationCommentEntity> {
    const comment = await this.commentRepo.findOneByOrFail({ id: commentId, sessionId });

    const reactions = comment.reactions || {};
    if (reactions[reaction]) {
      reactions[reaction] = reactions[reaction].filter(id => id !== userId);
      if (reactions[reaction].length === 0) {
        delete reactions[reaction];
      }
    }

    comment.reactions = reactions;
    return this.commentRepo.save(comment);
  }

  // ==================== PRESENCE ====================

  async updatePresence(
    sessionId: string,
    userId: string,
    data: {
      status?: PresenceStatus;
      customStatus?: string;
      cursor?: CursorPosition;
      viewport?: Viewport;
      activeTool?: string;
    },
  ): Promise<CollaborationPresenceEntity> {
    let presence = await this.presenceRepo.findOne({
      where: { sessionId, userId },
    });

    if (!presence) {
      presence = this.presenceRepo.create({ sessionId, userId });
    }

    if (data.status) presence.status = data.status;
    if (data.customStatus !== undefined) presence.customStatus = data.customStatus;
    if (data.cursor) presence.cursor = data.cursor;
    if (data.viewport) presence.viewport = data.viewport;
    if (data.activeTool !== undefined) presence.activeTool = data.activeTool;

    presence.lastHeartbeat = new Date();
    if (data.status === PresenceStatus.AWAY || data.status === PresenceStatus.BUSY) {
      presence.idleSince = new Date();
    } else {
      presence.idleSince = null;
    }

    const saved = await this.presenceRepo.save(presence);

    // Update participant last activity
    await this.participantRepo.update(
      { sessionId, userId },
      { lastActivityAt: new Date(), cursorPosition: data.cursor },
    );

    this.eventEmitter.emit('collaboration.presence.updated', {
      sessionId,
      presence: saved,
    });

    return saved;
  }

  async getPresence(sessionId: string): Promise<CollaborationPresenceEntity[]> {
    return this.presenceRepo.find({
      where: { sessionId },
      relations: ['user'],
    });
  }

  async heartbeat(sessionId: string, userId: string): Promise<void> {
    await this.presenceRepo.update(
      { sessionId, userId },
      { lastHeartbeat: new Date(), status: PresenceStatus.ONLINE },
    );
  }

  // ==================== INVITATIONS ====================

  async createInvitation(
    sessionId: string,
    invitedBy: string,
    data: {
      email: string;
      name?: string;
      role?: ParticipantRole;
      expiresInHours?: number;
      metadata?: Record<string, any>;
    },
  ): Promise<CollaborationInvitationEntity> {
    const session = await this.sessionRepo.findOneByOrFail({ id: sessionId });

    const inviter = await this.participantRepo.findOne({
      where: { sessionId, userId: invitedBy },
    });

    if (!inviter || ![ParticipantRole.OWNER, ParticipantRole.EDITOR].includes(inviter.role)) {
      throw new ForbiddenException('Insufficient permissions to invite');
    }

    const token = crypto.randomBytes(32).toString('hex');
    const expiresAt = new Date(Date.now() + (data.expiresInHours || 72) * 60 * 60 * 1000);

    const invitation = this.invitationRepo.create({
      sessionId,
      email: data.email,
      name: data.name,
      role: data.role || ParticipantRole.VIEWER,
      token,
      invitedBy,
      expiresAt,
      metadata: data.metadata,
    });

    const saved = await this.invitationRepo.save(invitation);

    // Send invitation email/notification
    this.eventEmitter.emit('collaboration.invitation.created', {
      sessionId,
      invitation: saved,
      inviteUrl: `${this.configService.get('FRONTEND_URL')}/collaboration/join/${token}`,
    });

    return saved;
  }

  async acceptInvitation(
    token: string,
    userId: string,
  ): Promise<CollaborationParticipantEntity> {
    const invitation = await this.invitationRepo.findOneByOrFail({ token });

    if (invitation.status !== 'pending') {
      throw new BadRequestException('Invitation already used or expired');
    }

    if (invitation.expiresAt < new Date()) {
      throw new BadRequestException('Invitation has expired');
    }

    const session = await this.sessionRepo.findOneByOrFail({ id: invitation.sessionId });

    // Check if user already in session
    let participant = await this.participantRepo.findOne({
      where: { sessionId: invitation.sessionId, userId },
    });

    if (participant) {
      // Update role if needed
      if (participant.role !== invitation.role) {
        participant.role = invitation.role;
        participant = await this.participantRepo.save(participant);
      }
    } else {
      participant = await this.addParticipant(invitation.sessionId, invitation.invitedBy, userId, {
        name: invitation.name || 'User',
        role: invitation.role,
      });
    }

    invitation.status = 'accepted';
    invitation.acceptedBy = userId;
    invitation.acceptedAt = new Date();
    await this.invitationRepo.save(invitation);

    return participant;
  }

  async getInvitations(sessionId: string): Promise<CollaborationInvitationEntity[]> {
    return this.invitationRepo.find({
      where: { sessionId },
      relations: ['inviter', 'acceptor'],
      order: { createdAt: 'DESC' },
    });
  }

  // ==================== CONNECTION MANAGEMENT ====================

  registerConnection(sessionId: string, userId: string, connectionId: string): void {
    let connections = this.participantConnections.get(sessionId);
    if (!connections) {
      connections = new Map();
      this.participantConnections.set(sessionId, connections);
    }
    connections.set(userId, connectionId);

    // Update participant connection
    this.participantRepo.update(
      { sessionId, userId },
      { connectionId, status: PresenceStatus.ONLINE },
    );
  }

  unregisterConnection(sessionId: string, userId: string): void {
    const connections = this.participantConnections.get(sessionId);
    if (connections) {
      connections.delete(userId);
    }

    this.participantRepo.update(
      { sessionId, userId },
      { connectionId: null, status: PresenceStatus.OFFLINE, leftAt: new Date() },
    );
  }

  getConnectionId(sessionId: string, userId: string): string | undefined {
    const connections = this.participantConnections.get(sessionId);
    return connections?.get(userId);
  }

  // ==================== CLEANUP ====================

  @Cron(CronExpression.EVERY_5_MINUTES)
  async cleanupStalePresence(): Promise<void> {
    const staleThreshold = new Date(Date.now() - 5 * 60 * 1000);
    
    const stalePresences = await this.presenceRepo.find({
      where: {
        status: In([PresenceStatus.ONLINE, PresenceStatus.AWAY]),
        lastHeartbeat: LessThan(staleThreshold),
      },
    });

    for (const presence of stalePresences) {
      presence.status = PresenceStatus.OFFLINE;
      await this.presenceRepo.save(presence);

      this.eventEmitter.emit('collaboration.presence.stale', {
        sessionId: presence.sessionId,
        userId: presence.userId,
      });
    }
  }

  @Cron(CronExpression.EVERY_DAY_AT_3AM)
  async cleanupOldData(): Promise<void> {
    const sessions = await this.sessionRepo.find({
      where: {
        status: In([SessionStatus.ENDED, SessionStatus.ARCHIVED]),
        updatedAt: LessThan(new Date(Date.now() - 90 * 24 * 60 * 60 * 1000)),
      },
    });

    for (const session of sessions) {
      // Delete old operations
      await this.operationRepo
        .createQueryBuilder()
        .delete()
        .where('sessionId = :sessionId', { sessionId: session.id })
        .andWhere('createdAt < :date', { date: new Date(Date.now() - 90 * 24 * 60 * 60 * 1000) })
        .execute();

      // Delete old snapshots (keep latest 10)
      const snapshots = await this.snapshotRepo.find({
        where: { sessionId: session.id },
        order: { version: 'DESC' },
      });

      if (snapshots.length > 10) {
        const toDelete = snapshots.slice(10);
        await this.snapshotRepo.remove(toDelete);
      }
    }
  }

  @Cron(CronExpression.EVERY_HOUR)
  async autoSaveSessions(): Promise<void> {
    const activeSessions = await this.sessionRepo.find({
      where: { status: SessionStatus.ACTIVE },
    });

    for (const session of activeSessions) {
      const state = this.sessionStates.get(session.id);
      if (state && state.version > session.currentVersion) {
        await this.sessionRepo.update(session.id, { currentVersion: state.version });
      }
    }
  }
}