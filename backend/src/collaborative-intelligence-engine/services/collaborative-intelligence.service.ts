import {
  Injectable,
  Logger,
  NotFoundException,
  BadRequestException,
  ConflictException,
  ForbiddenException,
  InternalServerErrorException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, DataSource, In, IsNull, MoreThan, LessThan } from 'typeorm';
import { ConfigService } from '@nestjs/config';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { Cron, CronExpression } from '@nestjs/schedule';

import {
  CollaborativeSessionEntity,
  SessionType,
  SessionStatus,
  ParticipantRole,
  SessionParticipantEntity,
  SessionArtifactEntity,
  ArtifactType,
  ArtifactStatus,
  ArtifactVersionEntity,
  SessionVoteEntity,
  VotingMethod,
  SessionCommentEntity,
  SessionActivityEntity,
  AIInsightEntity,
} from '../entities/collaborative-intelligence.entity';

import {
  CreateSessionDto,
  UpdateSessionDto,
  SessionQueryDto,
  AddParticipantDto,
  UpdateParticipantDto,
  CreateArtifactDto,
  UpdateArtifactDto,
  VoteDto,
  CommentDto,
  ReactionDto,
  CursorPositionDto,
  PresenceUpdateDto,
  AIInsightRequestDto,
  ExportSessionDto,
} from '../dto/collaborative-intelligence.dto';

@Injectable()
export class CollaborativeIntelligenceService {
  private readonly logger = new Logger(CollaborativeIntelligenceService.name);

  constructor(
    @InjectRepository(CollaborativeSessionEntity)
    private readonly sessionRepository: Repository<CollaborativeSessionEntity>,
    @InjectRepository(SessionParticipantEntity)
    private readonly participantRepository: Repository<SessionParticipantEntity>,
    @InjectRepository(SessionArtifactEntity)
    private readonly artifactRepository: Repository<SessionArtifactEntity>,
    @InjectRepository(ArtifactVersionEntity)
    private readonly versionRepository: Repository<ArtifactVersionEntity>,
    @InjectRepository(SessionVoteEntity)
    private readonly voteRepository: Repository<SessionVoteEntity>,
    @InjectRepository(SessionCommentEntity)
    private readonly commentRepository: Repository<SessionCommentEntity>,
    @InjectRepository(SessionActivityEntity)
    private readonly activityRepository: Repository<SessionActivityEntity>,
    @InjectRepository(AIInsightEntity)
    private readonly insightRepository: Repository<AIInsightEntity>,
    private readonly dataSource: DataSource,
    private readonly configService: ConfigService,
    private readonly eventEmitter: EventEmitter2,
  ) {}

  // ==================== SESSION MANAGEMENT ====================

  async createSession(dto: CreateSessionDto, organizerId: string, organizerName: string): Promise<CollaborativeSessionEntity> {
    const existing = await this.sessionRepository.findOne({
      where: { name: dto.name },
    });

    if (existing) {
      throw new ConflictException(`Session with name '${dto.name}' already exists`);
    }

    const session = this.sessionRepository.create({
      ...dto,
      agenda: dto.agenda || [],
      configuration: dto.configuration || {},
      metadata: {
        ...dto.metadata,
        organizerId,
        organizerName,
      },
      statistics: {},
      status: dto.scheduledAt && dto.scheduledAt > new Date() ? SessionStatus.SCHEDULED : SessionStatus.ACTIVE,
      scheduledAt: dto.scheduledAt,
    });

    const saved = await this.sessionRepository.save(session);

    // Add organizer as facilitator
    await this.addParticipant(saved.id, {
      userId: organizerId,
      userName: organizerName,
      role: ParticipantRole.FACILITATOR,
      permissions: {
        canCreateArtifacts: true,
        canVote: true,
        canComment: true,
        canFacilitate: true,
        canManageParticipants: true,
        canEditAgenda: true,
        canExportData: true,
      },
    });

    this.eventEmitter.emit('session.created', {
      sessionId: saved.id,
      name: saved.name,
      type: saved.type,
      organizerId,
    });

    this.logger.log(`Created collaborative session: ${saved.name} (${saved.id})`);
    return saved;
  }

  async getSession(id: string): Promise<CollaborativeSessionEntity> {
    const session = await this.sessionRepository.findOne({
      where: { id, deletedAt: IsNull() },
      relations: ['participants', 'artifacts', 'votes', 'comments', 'activities'],
    });

    if (!session) {
      throw new NotFoundException(`Session with id '${id}' not found`);
    }

    return session;
  }

  async listSessions(query: SessionQueryDto): Promise<{ items: CollaborativeSessionEntity[]; total: number }> {
    const qb = this.sessionRepository.createQueryBuilder('s')
      .where('s.deletedAt IS NULL');

    if (query.search) {
      qb.andWhere('(s.name ILIKE :search OR s.description ILIKE :search)', {
        search: `%${query.search}%`,
      });
    }

    if (query.type) {
      qb.andWhere('s.type = :type', { type: query.type });
    }

    if (query.status) {
      qb.andWhere('s.status = :status', { status: query.status });
    }

    if (query.projectId) {
      qb.andWhere('s.metadata->>\'projectId\' = :projectId', { projectId: query.projectId });
    }

    if (query.organizerId) {
      qb.andWhere('s.metadata->>\'organizerId\' = :organizerId', { organizerId: query.organizerId });
    }

    if (query.scheduledFrom) {
      qb.andWhere('s.scheduledAt >= :scheduledFrom', { scheduledFrom: query.scheduledFrom });
    }

    if (query.scheduledTo) {
      qb.andWhere('s.scheduledAt <= :scheduledTo', { scheduledTo: query.scheduledTo });
    }

    const total = await qb.getCount();

    const items = await qb
      .orderBy('s.createdAt', 'DESC')
      .skip(query.offset || 0)
      .take(query.limit || 20)
      .getMany();

    return { items, total };
  }

  async updateSession(id: string, dto: UpdateSessionDto, userId: string): Promise<CollaborativeSessionEntity> {
    const session = await this.getSession(id);

    // Check permissions
    const participant = await this.getParticipant(session.id, userId);
    if (!participant || !participant.permissions?.canEditAgenda) {
      throw new ForbiddenException('You do not have permission to update this session');
    }

    Object.assign(session, dto);

    if (dto.agenda) {
      session.agenda = dto.agenda;
    }

    if (dto.configuration) {
      session.configuration = { ...session.configuration, ...dto.configuration };
    }

    if (dto.metadata) {
      session.metadata = { ...session.metadata, ...dto.metadata };
    }

    const saved = await this.sessionRepository.save(session);

    await this.logActivity(session.id, userId, 'agenda_updated', { changes: dto });

    this.eventEmitter.emit('session.updated', {
      sessionId: saved.id,
      changes: dto,
    });

    this.logger.log(`Updated session: ${saved.name} (${saved.id})`);
    return saved;
  }

  async startSession(id: string, userId: string): Promise<CollaborativeSessionEntity> {
    const session = await this.getSession(id);

    const participant = await this.getParticipant(session.id, userId);
    if (!participant || !participant.permissions?.canFacilitate) {
      throw new ForbiddenException('Only facilitators can start the session');
    }

    if (session.status === SessionStatus.ACTIVE) {
      throw new BadRequestException('Session is already active');
    }

    session.status = SessionStatus.ACTIVE;
    session.startedAt = new Date();

    const saved = await this.sessionRepository.save(session);

    await this.logActivity(session.id, userId, 'joined', { action: 'session_started' });

    this.eventEmitter.emit('session.started', {
      sessionId: saved.id,
      startedBy: userId,
    });

    return saved;
  }

  async endSession(id: string, userId: string): Promise<CollaborativeSessionEntity> {
    const session = await this.getSession(id);

    const participant = await this.getParticipant(session.id, userId);
    if (!participant || !participant.permissions?.canFacilitate) {
      throw new ForbiddenException('Only facilitators can end the session');
    }

    session.status = SessionStatus.COMPLETED;
    session.endedAt = new Date();

    if (session.startedAt) {
      session.actualDurationMinutes = Math.round(
        (session.endedAt.getTime() - session.startedAt.getTime()) / (1000 * 60)
      );
    }

    await this.updateSessionStatistics(session.id);

    const saved = await this.sessionRepository.save(session);

    await this.logActivity(session.id, userId, 'joined', { action: 'session_ended' });

    this.eventEmitter.emit('session.ended', {
      sessionId: saved.id,
      endedBy: userId,
      durationMinutes: saved.actualDurationMinutes,
    });

    return saved;
  }

  async deleteSession(id: string, userId: string, hardDelete = false): Promise<void> {
    const session = await this.getSession(id);

    const participant = await this.getParticipant(session.id, userId);
    if (!participant || participant.role !== ParticipantRole.FACILITATOR) {
      throw new ForbiddenException('Only the facilitator can delete the session');
    }

    if (hardDelete) {
      await this.sessionRepository.remove(session);
    } else {
      session.deletedAt = new Date();
      session.status = SessionStatus.ARCHIVED;
      await this.sessionRepository.save(session);
    }

    this.eventEmitter.emit('session.deleted', {
      sessionId: id,
      hardDelete,
    });

    this.logger.log(`Deleted session: ${session.name} (${id})`);
  }

  private async updateSessionStatistics(sessionId: string): Promise<void> {
    const session = await this.getSession(sessionId);

    const [
      totalParticipants,
      totalArtifacts,
      totalVotes,
      totalComments,
      decisions,
      actionItems,
    ] = await Promise.all([
      this.participantRepository.count({ where: { sessionId, isActive: true } }),
      this.artifactRepository.count({ where: { sessionId, deletedAt: IsNull() } }),
      this.voteRepository.count({ where: { sessionId } }),
      this.commentRepository.count({ where: { sessionId, deletedAt: IsNull() } }),
      this.artifactRepository.count({ where: { sessionId, type: ArtifactType.DECISION, deletedAt: IsNull() } }),
      this.artifactRepository.count({ where: { sessionId, type: ArtifactType.ACTION_ITEM, deletedAt: IsNull() } }),
    ]);

    session.statistics = {
      totalParticipants,
      totalArtifacts,
      totalVotes,
      totalComments,
      decisionCount: decisions,
      actionItemCount: actionItems,
      durationMinutes: session.actualDurationMinutes,
      engagementScore: this.calculateEngagementScore(totalParticipants, totalArtifacts, totalVotes, totalComments),
    };

    await this.sessionRepository.save(session);
  }

  private calculateEngagementScore(participants: number, artifacts: number, votes: number, comments: number): number {
    if (participants === 0) return 0;
    const artifactScore = Math.min(artifacts / participants * 10, 30);
    const voteScore = Math.min(votes / participants * 10, 30);
    const commentScore = Math.min(comments / participants * 10, 40);
    return Math.round(artifactScore + voteScore + commentScore);
  }

  // ==================== PARTICIPANT MANAGEMENT ====================

  async addParticipant(sessionId: string, dto: AddParticipantDto): Promise<SessionParticipantEntity> {
    const session = await this.getSession(sessionId);

    const existing = await this.participantRepository.findOne({
      where: { sessionId, userId: dto.userId },
    });

    if (existing) {
      if (existing.deletedAt) {
        // Reactivate
        existing.deletedAt = null;
        existing.isActive = true;
        existing.joinedAt = new Date();
        existing.role = dto.role;
        return this.participantRepository.save(existing);
      }
      throw new ConflictException('User is already a participant in this session');
    }

    const maxParticipants = session.configuration?.maxParticipants || 50;
    const currentCount = await this.participantRepository.count({
      where: { sessionId, isActive: true },
    });

    if (currentCount >= maxParticipants) {
      throw new BadRequestException(`Session has reached maximum participants (${maxParticipants})`);
    }

    const participant = this.participantRepository.create({
      sessionId,
      userId: dto.userId,
      userName: dto.userName,
      userEmail: dto.userEmail,
      userAvatar: dto.userAvatar,
      role: dto.role,
      isAnonymous: dto.role === ParticipantRole.OBSERVER && session.configuration?.allowAnonymous,
      permissions: dto.permissions || {
        canCreateArtifacts: true,
        canVote: true,
        canComment: true,
        canFacilitate: dto.role === ParticipantRole.FACILITATOR,
        canManageParticipants: dto.role === ParticipantRole.FACILITATOR,
        canEditAgenda: dto.role === ParticipantRole.FACILITATOR,
        canExportData: false,
      },
      metadata: dto.metadata || {},
      joinedAt: new Date(),
      presence: {
        status: 'online',
        lastActiveAt: new Date(),
      },
    });

    const saved = await this.participantRepository.save(participant);

    await this.logActivity(sessionId, dto.userId, 'joined', { role: dto.role });

    this.eventEmitter.emit('participant.added', {
      sessionId,
      participantId: saved.id,
      userId: dto.userId,
      role: dto.role,
    });

    return saved;
  }

  async getParticipant(sessionId: string, userId: string): Promise<SessionParticipantEntity | null> {
    return this.participantRepository.findOne({
      where: { sessionId, userId, deletedAt: IsNull() },
    });
  }

  async listParticipants(sessionId: string): Promise<SessionParticipantEntity[]> {
    return this.participantRepository.find({
      where: { sessionId, isActive: true, deletedAt: IsNull() },
      order: { joinedAt: 'ASC' },
    });
  }

  async updateParticipant(sessionId: string, userId: string, dto: UpdateParticipantDto, actorId: string): Promise<SessionParticipantEntity> {
    const actor = await this.getParticipant(sessionId, actorId);
    if (!actor || !actor.permissions?.canManageParticipants) {
      throw new ForbiddenException('You do not have permission to manage participants');
    }

    const participant = await this.getParticipant(sessionId, userId);
    if (!participant) {
      throw new NotFoundException('Participant not found');
    }

    Object.assign(participant, dto);

    if (dto.permissions) {
      participant.permissions = { ...participant.permissions, ...dto.permissions };
    }

    if (dto.metadata) {
      participant.metadata = { ...participant.metadata, ...dto.metadata };
    }

    const saved = await this.participantRepository.save(participant);

    await this.logActivity(sessionId, actorId, 'role_changed', {
      targetUserId: userId,
      newRole: dto.role,
    });

    this.eventEmitter.emit('participant.updated', {
      sessionId,
      participantId: saved.id,
      userId,
      changes: dto,
    });

    return saved;
  }

  async removeParticipant(sessionId: string, userId: string, actorId: string): Promise<void> {
    const actor = await this.getParticipant(sessionId, actorId);
    if (!actor || !actor.permissions?.canManageParticipants) {
      throw new ForbiddenException('You do not have permission to remove participants');
    }

    const participant = await this.getParticipant(sessionId, userId);
    if (!participant) {
      throw new NotFoundException('Participant not found');
    }

    participant.isActive = false;
    participant.leftAt = new Date();
    participant.deletedAt = new Date();
    await this.participantRepository.save(participant);

    await this.logActivity(sessionId, actorId, 'left', { targetUserId: userId });

    this.eventEmitter.emit('participant.removed', {
      sessionId,
      userId,
    });
  }

  async updatePresence(sessionId: string, dto: PresenceUpdateDto): Promise<SessionParticipantEntity> {
    const participant = await this.getParticipant(sessionId, dto.userId);
    if (!participant) {
      throw new NotFoundException('Participant not found');
    }

    participant.presence = {
      status: dto.status,
      lastActiveAt: new Date(),
      cursorPosition: dto.x !== undefined && dto.y !== undefined ? { x: dto.x, y: dto.y } : undefined,
      currentArtifactId: dto.artifactId,
    };

    const saved = await this.participantRepository.save(participant);

    // Broadcast presence update
    this.eventEmitter.emit('presence.updated', {
      sessionId,
      userId: dto.userId,
      userName: participant.userName,
      presence: saved.presence,
    });

    return saved;
  }

  async updateCursorPosition(sessionId: string, dto: CursorPositionDto): Promise<void> {
    const participant = await this.getParticipant(sessionId, dto.userId);
    if (!participant) return;

    participant.presence = {
      ...participant.presence,
      cursorPosition: { x: dto.x, y: dto.y },
      currentArtifactId: dto.artifactId,
      lastActiveAt: new Date(),
    };

    await this.participantRepository.save(participant);

    this.eventEmitter.emit('cursor.moved', {
      sessionId,
      userId: dto.userId,
      userName: dto.userName,
      position: { x: dto.x, y: dto.y },
      artifactId: dto.artifactId,
    });
  }

  // ==================== ARTIFACT MANAGEMENT ====================

  async createArtifact(sessionId: string, dto: CreateArtifactDto, userId: string, userName: string): Promise<SessionArtifactEntity> {
    const session = await this.getSession(sessionId);
    const participant = await this.getParticipant(sessionId, userId);

    if (!participant || !participant.permissions?.canCreateArtifacts) {
      throw new ForbiddenException('You do not have permission to create artifacts');
    }

    if (session.status !== SessionStatus.ACTIVE && session.status !== SessionStatus.PAUSED) {
      throw new BadRequestException('Can only create artifacts in active or paused sessions');
    }

    const artifact = this.artifactRepository.create({
      sessionId,
      type: dto.type,
      title: dto.title,
      content: dto.content || JSON.stringify(dto.data || {}),
      data: dto.data || {},
      positioning: dto.positioning || { x: 0, y: 0 },
      styling: dto.styling || {},
      metadata: dto.metadata || {},
      createdBy: userId,
      createdByName: userName,
      collaboration: {
        version: 1,
        lastEditedBy: userId,
        lastEditedAt: new Date(),
        commentCount: 0,
        reactionCounts: {},
      },
      status: ArtifactStatus.ACTIVE,
    });

    const saved = await this.artifactRepository.save(artifact);

    // Create initial version
    await this.versionRepository.save(this.versionRepository.create({
      artifactId: saved.id,
      version: 1,
      content: artifact.content,
      data: artifact.data,
      createdBy: userId,
      createdByName: userName,
      changeDescription: 'Initial version',
    }));

    await this.logActivity(sessionId, userId, 'artifact_created', {
      artifactId: saved.id,
      type: dto.type,
    });

    this.eventEmitter.emit('artifact.created', {
      sessionId,
      artifactId: saved.id,
      type: dto.type,
      createdBy: userId,
    });

    return saved;
  }

  async getArtifact(id: string): Promise<SessionArtifactEntity> {
    const artifact = await this.artifactRepository.findOne({
      where: { id, deletedAt: IsNull() },
      relations: ['session', 'versions', 'votes', 'comments'],
    });

    if (!artifact) {
      throw new NotFoundException(`Artifact with id '${id}' not found`);
    }

    return artifact;
  }

  async listArtifacts(sessionId: string, filters?: {
    type?: ArtifactType;
    status?: ArtifactStatus;
    createdBy?: string;
  }): Promise<SessionArtifactEntity[]> {
    const qb = this.artifactRepository.createQueryBuilder('a')
      .where('a.sessionId = :sessionId', { sessionId })
      .andWhere('a.deletedAt IS NULL');

    if (filters?.type) {
      qb.andWhere('a.type = :type', { type: filters.type });
    }

    if (filters?.status) {
      qb.andWhere('a.status = :status', { status: filters.status });
    }

    if (filters?.createdBy) {
      qb.andWhere('a.createdBy = :createdBy', { createdBy: filters.createdBy });
    }

    return qb.orderBy('a.createdAt', 'DESC').getMany();
  }

  async updateArtifact(id: string, dto: UpdateArtifactDto, userId: string, userName: string): Promise<SessionArtifactEntity> {
    const artifact = await this.getArtifact(id);

    // Check if locked by another user
    if (artifact.collaboration?.lockedBy && artifact.collaboration.lockedBy !== userId) {
      throw new ConflictException('Artifact is locked by another user');
    }

    // Create new version
    const newVersion = artifact.collaboration?.version + 1 || 2;

    await this.versionRepository.save(this.versionRepository.create({
      artifactId: artifact.id,
      version: newVersion,
      content: dto.content || artifact.content,
      data: dto.data || artifact.data,
      createdBy: userId,
      createdByName: userName,
      changeDescription: dto.metadata?.tags?.join(', ') || 'Updated',
    }));

    // Update artifact
    Object.assign(artifact, dto);

    if (dto.content !== undefined) {
      artifact.content = dto.content;
    }

    if (dto.data !== undefined) {
      artifact.data = dto.data;
    }

    if (dto.metadata) {
      artifact.metadata = { ...artifact.metadata, ...dto.metadata };
    }

    artifact.collaboration = {
      ...artifact.collaboration,
      version: newVersion,
      lastEditedBy: userId,
      lastEditedAt: new Date(),
    };

    const saved = await this.artifactRepository.save(artifact);

    await this.logActivity(artifact.sessionId, userId, 'artifact_updated', {
      artifactId: artifact.id,
      version: newVersion,
    });

    this.eventEmitter.emit('artifact.updated', {
      sessionId: artifact.sessionId,
      artifactId: artifact.id,
      version: newVersion,
      updatedBy: userId,
    });

    return saved;
  }

  async lockArtifact(id: string, userId: string, userName: string): Promise<SessionArtifactEntity> {
    const artifact = await this.getArtifact(id);

    if (artifact.collaboration?.lockedBy && artifact.collaboration.lockedBy !== userId) {
      throw new ConflictException('Artifact is already locked by another user');
    }

    artifact.collaboration = {
      ...artifact.collaboration,
      lockedBy: userId,
      lockedAt: new Date(),
    };

    const saved = await this.artifactRepository.save(artifact);

    this.eventEmitter.emit('artifact.locked', {
      artifactId: id,
      userId,
      userName,
    });

    return saved;
  }

  async unlockArtifact(id: string, userId: string): Promise<SessionArtifactEntity> {
    const artifact = await this.getArtifact(id);

    if (artifact.collaboration?.lockedBy !== userId) {
      throw new ForbiddenException('You can only unlock artifacts you have locked');
    }

    artifact.collaboration = {
      ...artifact.collaboration,
      lockedBy: undefined,
      lockedAt: undefined,
    };

    return this.artifactRepository.save(artifact);
  }

  async resolveArtifact(id: string, userId: string, userName: string): Promise<SessionArtifactEntity> {
    const artifact = await this.getArtifact(id);

    artifact.status = ArtifactStatus.RESOLVED;
    artifact.resolvedAt = new Date();
    artifact.resolvedBy = userId;

    const saved = await this.artifactRepository.save(artifact);

    await this.logActivity(artifact.sessionId, userId, 'artifact_resolved', {
      artifactId: artifact.id,
    });

    this.eventEmitter.emit('artifact.resolved', {
      sessionId: artifact.sessionId,
      artifactId: artifact.id,
      resolvedBy: userId,
    });

    return saved;
  }

  async deleteArtifact(id: string, userId: string): Promise<void> {
    const artifact = await this.getArtifact(id);

    // Check permissions
    const participant = await this.getParticipant(artifact.sessionId, userId);
    if (!participant || (artifact.createdBy !== userId && !participant.permissions?.canFacilitate)) {
      throw new ForbiddenException('You do not have permission to delete this artifact');
    }

    artifact.deletedAt = new Date();
    await this.artifactRepository.save(artifact);

    await this.logActivity(artifact.sessionId, userId, 'artifact_deleted', {
      artifactId: artifact.id,
    });

    this.eventEmitter.emit('artifact.deleted', {
      sessionId: artifact.sessionId,
      artifactId: id,
    });
  }

  async getArtifactVersions(artifactId: string): Promise<ArtifactVersionEntity[]> {
    return this.versionRepository.find({
      where: { artifactId },
      order: { version: 'DESC' },
    });
  }

  async restoreArtifactVersion(artifactId: string, version: number, userId: string, userName: string): Promise<SessionArtifactEntity> {
    const artifact = await this.getArtifact(artifactId);
    const targetVersion = await this.versionRepository.findOne({
      where: { artifactId, version },
    });

    if (!targetVersion) {
      throw new NotFoundException(`Version ${version} not found`);
    }

    // Create new version with restored content
    const newVersion = artifact.collaboration?.version + 1 || 2;

    await this.versionRepository.save(this.versionRepository.create({
      artifactId,
      version: newVersion,
      content: targetVersion.content,
      data: targetVersion.data,
      createdBy: userId,
      createdByName: userName,
      changeDescription: `Restored from version ${version}`,
    }));

    artifact.content = targetVersion.content;
    artifact.data = targetVersion.data;
    artifact.collaboration = {
      ...artifact.collaboration,
      version: newVersion,
      lastEditedBy: userId,
      lastEditedAt: new Date(),
    };

    const saved = await this.artifactRepository.save(artifact);

    await this.logActivity(artifact.sessionId, userId, 'artifact_updated', {
      artifactId,
      version: newVersion,
      restoredFrom: version,
    });

    return saved;
  }

  // ==================== VOTING ====================

  async castVote(dto: VoteDto, userId: string, userName: string): Promise<SessionVoteEntity> {
    const session = await this.getSession(dto.sessionId);
    const participant = await this.getParticipant(session.id, userId);

    if (!participant || !participant.permissions?.canVote) {
      throw new ForbiddenException('You do not have permission to vote');
    }

    if (dto.artifactId) {
      const artifact = await this.getArtifact(dto.artifactId);
      if (!artifact.metadata?.votingEnabled) {
        throw new BadRequestException('Voting is not enabled for this artifact');
      }
    }

    // Check for existing vote
    const existingVote = await this.voteRepository.findOne({
      where: { sessionId: dto.sessionId, artifactId: dto.artifactId, userId },
    });

    if (existingVote) {
      // Update existing vote
      existingVote.vote = dto.vote;
      existingVote.weight = dto.weight || 1;
      existingVote.comment = dto.comment;
      await this.voteRepository.save(existingVote);

      await this.logActivity(session.id, userId, 'vote_changed', {
        artifactId: dto.artifactId,
        vote: dto.vote,
      });

      this.eventEmitter.emit('vote.changed', {
        sessionId: dto.sessionId,
        artifactId: dto.artifactId,
        userId,
        vote: dto.vote,
      });

      return existingVote;
    }

    const vote = this.voteRepository.create({
      sessionId: dto.sessionId,
      artifactId: dto.artifactId,
      userId,
      userName,
      vote: dto.vote,
      weight: dto.weight || 1,
      comment: dto.comment,
    });

    const saved = await this.voteRepository.save(vote);

    // Update artifact vote count
    if (dto.artifactId) {
      const artifact = await this.getArtifact(dto.artifactId);
      artifact.collaboration = {
        ...artifact.collaboration,
        commentCount: (artifact.collaboration?.commentCount || 0) + 1,
      };
      await this.artifactRepository.save(artifact);
    }

    await this.logActivity(session.id, userId, 'vote_cast', {
      artifactId: dto.artifactId,
      vote: dto.vote,
    });

    this.eventEmitter.emit('vote.cast', {
      sessionId: dto.sessionId,
      artifactId: dto.artifactId,
      userId,
      vote: dto.vote,
    });

    return saved;
  }

  async getVotes(sessionId: string, artifactId?: string): Promise<SessionVoteEntity[]> {
    const where: any = { sessionId };
    if (artifactId) {
      where.artifactId = artifactId;
    }
    return this.voteRepository.find({ where, order: { createdAt: 'DESC' } });
  }

  async getVoteResults(sessionId: string, artifactId?: string): Promise<any> {
    const votes = await this.getVotes(sessionId, artifactId);

    // Aggregate results based on voting method
    const results: Record<string, any> = {
      totalVotes: votes.length,
      totalWeight: votes.reduce((sum, v) => sum + v.weight, 0),
      byOption: {},
    };

    for (const vote of votes) {
      const voteData = vote.vote;
      // Handle different vote structures
      if (voteData.option) {
        // Single choice
        const option = voteData.option;
        if (!results.byOption[option]) {
          results.byOption[option] = { votes: 0, weight: 0, voters: [] };
        }
        results.byOption[option].votes++;
        results.byOption[option].weight += vote.weight;
        results.byOption[option].voters.push({ userId: vote.userId, userName: vote.userName, weight: vote.weight });
      } else if (voteData.ranking) {
        // Ranked choice
        // Implementation for ranked choice voting
      } else if (voteData.approvals) {
        // Approval voting
        for (const option of voteData.approvals) {
          if (!results.byOption[option]) {
            results.byOption[option] = { votes: 0, weight: 0, voters: [] };
          }
          results.byOption[option].votes++;
          results.byOption[option].weight += vote.weight;
          results.byOption[option].voters.push({ userId: vote.userId, userName: vote.userName, weight: vote.weight });
        }
      }
    }

    return results;
  }

  // ==================== COMMENTS ====================

  async addComment(dto: CommentDto, userId: string, userName: string): Promise<SessionCommentEntity> {
    const session = await this.getSession(dto.sessionId);
    const participant = await this.getParticipant(session.id, userId);

    if (!participant || !participant.permissions?.canComment) {
      throw new ForbiddenException('You do not have permission to comment');
    }

    if (dto.artifactId) {
      const artifact = await this.getArtifact(dto.artifactId);
      artifact.collaboration = {
        ...artifact.collaboration,
        commentCount: (artifact.collaboration?.commentCount || 0) + 1,
      };
      await this.artifactRepository.save(artifact);
    }

    const comment = this.commentRepository.create({
      sessionId: dto.sessionId,
      artifactId: dto.artifactId,
      parentCommentId: dto.parentCommentId,
      createdBy: userId,
      createdByName: userName,
      content: dto.content,
      mentions: dto.mentions || [],
      reactions: {},
    });

    const saved = await this.commentRepository.save(comment);

    await this.logActivity(session.id, userId, 'comment_added', {
      commentId: saved.id,
      artifactId: dto.artifactId,
    });

    this.eventEmitter.emit('comment.added', {
      sessionId: dto.sessionId,
      commentId: saved.id,
      artifactId: dto.artifactId,
      createdBy: userId,
    });

    // Notify mentioned users
    if (dto.mentions?.length) {
      for (const mentionedUserId of dto.mentions) {
        this.eventEmitter.emit('user.mentioned', {
          sessionId: dto.sessionId,
          commentId: saved.id,
          mentionedUserId,
          mentionedBy: userId,
        });
      }
    }

    return saved;
  }

  async getComments(sessionId: string, artifactId?: string): Promise<SessionCommentEntity[]> {
    const where: any = { sessionId, deletedAt: IsNull() };
    if (artifactId) {
      where.artifactId = artifactId;
    }
    return this.commentRepository.find({ where, order: { createdAt: 'ASC' } });
  }

  async addReaction(dto: ReactionDto): Promise<SessionCommentEntity> {
    const comment = await this.commentRepository.findOne({
      where: { id: dto.commentId, deletedAt: IsNull() },
    });

    if (!comment) {
      throw new NotFoundException('Comment not found');
    }

    const reactions = comment.reactions || {};
    if (!reactions[dto.emoji]) {
      reactions[dto.emoji] = [];
    }

    if (!reactions[dto.emoji].includes(dto.userId)) {
      reactions[dto.emoji].push(dto.userId);
      comment.reactions = reactions;
      await this.commentRepository.save(comment);

      this.eventEmitter.emit('reaction.added', {
        commentId: dto.commentId,
        emoji: dto.emoji,
        userId: dto.userId,
        userName: dto.userName,
      });
    }

    return comment;
  }

  async removeReaction(commentId: string, emoji: string, userId: string): Promise<void> {
    const comment = await this.commentRepository.findOne({
      where: { id: commentId, deletedAt: IsNull() },
    });

    if (!comment) return;

    if (comment.reactions?.[emoji]) {
      comment.reactions[emoji] = comment.reactions[emoji].filter(id => id !== userId);
      if (comment.reactions[emoji].length === 0) {
        delete comment.reactions[emoji];
      }
      await this.commentRepository.save(comment);
    }
  }

  // ==================== AI INSIGHTS ====================

  async generateAIInsight(dto: AIInsightRequestDto): Promise<AIInsightEntity> {
    const session = await this.getSession(dto.sessionId);

    // This would integrate with an AI service
    // For now, generate mock insights based on type
    let content = '';
    let title = '';
    let confidence = 0.8;

    switch (dto.type) {
      case 'summary':
        title = 'Session Summary';
        content = 'AI-generated summary of the session...';
        break;
      case 'action_items':
        title = 'Extracted Action Items';
        content = 'AI-identified action items from the discussion...';
        break;
      case 'decisions':
        title = 'Key Decisions Made';
        content = 'AI-summarized decisions from the session...';
        break;
      case 'risks':
        title = 'Identified Risks';
        content = 'AI-detected risks and concerns...';
        break;
      case 'sentiment':
        title = 'Sentiment Analysis';
        content = 'Overall sentiment: Positive (72%)...';
        break;
      case 'participation':
        title = 'Participation Analysis';
        content = 'Participation metrics and engagement scores...';
        break;
      default:
        title = 'AI Insight';
        content = 'AI-generated insight...';
    }

    const insight = this.insightRepository.create({
      sessionId: dto.sessionId,
      type: dto.type,
      title,
      content,
      data: dto.context || {},
      sourceArtifacts: dto.artifactIds || [],
      confidence,
    });

    const saved = await this.insightRepository.save(insight);

    this.eventEmitter.emit('ai_insight.generated', {
      sessionId: dto.sessionId,
      insightId: saved.id,
      type: dto.type,
    });

    return saved;
  }

  async getAIInsights(sessionId: string, type?: string): Promise<AIInsightEntity[]> {
    const where: any = { sessionId };
    if (type) {
      where.type = type;
    }
    return this.insightRepository.find({ where, order: { createdAt: 'DESC' } });
  }

  async acknowledgeInsight(insightId: string, userId: string): Promise<AIInsightEntity> {
    const insight = await this.insightRepository.findOne({ where: { id: insightId } });
    if (!insight) {
      throw new NotFoundException('Insight not found');
    }

    insight.acknowledged = true;
    insight.acknowledgedBy = userId;
    insight.acknowledgedAt = new Date();
    return this.insightRepository.save(insight);
  }

  // ==================== EXPORT ====================

  async exportSession(dto: ExportSessionDto): Promise<{ content: string; filename: string; mimeType: string }> {
    const session = await this.getSession(dto.sessionId);

    const include = dto.include || ['agenda', 'artifacts', 'votes', 'comments', 'activities', 'participants', 'ai_insights'];
    const includeResolved = dto.includeResolved !== false;

    let content = '';
    let filename = '';
    let mimeType = '';

    switch (dto.format) {
      case 'json':
        content = JSON.stringify(this.prepareExportData(session, include, includeResolved), null, 2);
        filename = `${session.name.replace(/\s+/g, '_')}_${new Date().toISOString().split('T')[0]}.json`;
        mimeType = 'application/json';
        break;
      case 'markdown':
        content = this.generateMarkdownExport(session, include, includeResolved);
        filename = `${session.name.replace(/\s+/g, '_')}_${new Date().toISOString().split('T')[0]}.md`;
        mimeType = 'text/markdown';
        break;
      case 'csv':
        content = this.generateCSVExport(session, include);
        filename = `${session.name.replace(/\s+/g, '_')}_${new Date().toISOString().split('T')[0]}.csv`;
        mimeType = 'text/csv';
        break;
      default:
        throw new BadRequestException(`Export format ${dto.format} not implemented`);
    }

    await this.logActivity(session.id, 'system', 'export', { format: dto.format });

    return { content, filename, mimeType };
  }

  private prepareExportData(session: CollaborativeSessionEntity, include: string[], includeResolved: boolean): any {
    const data: any = {
      session: {
        id: session.id,
        name: session.name,
        description: session.description,
        type: session.type,
        status: session.status,
        scheduledAt: session.scheduledAt,
        startedAt: session.startedAt,
        endedAt: session.endedAt,
        durationMinutes: session.actualDurationMinutes,
        statistics: session.statistics,
        metadata: session.metadata,
      },
    };

    if (include.includes('agenda')) {
      data.agenda = session.agenda;
    }

    if (include.includes('participants')) {
      data.participants = session.participants?.map(p => ({
        userId: p.userId,
        userName: p.userName,
        userEmail: p.userEmail,
        role: p.role,
        joinedAt: p.joinedAt,
        leftAt: p.leftAt,
      }));
    }

    if (include.includes('artifacts')) {
      data.artifacts = session.artifacts
        ?.filter(a => includeResolved || a.status !== ArtifactStatus.RESOLVED)
        ?.map(a => ({
          id: a.id,
          type: a.type,
          title: a.title,
          content: a.content,
          data: a.data,
          status: a.status,
          createdBy: a.createdBy,
          createdByName: a.createdByName,
          createdAt: a.createdAt,
          metadata: a.metadata,
        }));
    }

    if (include.includes('votes')) {
      data.votes = session.votes?.map(v => ({
        artifactId: v.artifactId,
        userId: v.userId,
        userName: v.userName,
        vote: v.vote,
        weight: v.weight,
        createdAt: v.createdAt,
      }));
    }

    if (include.includes('comments')) {
      data.comments = session.comments
        ?.filter(c => !c.isSystem)
        ?.map(c => ({
          id: c.id,
          artifactId: c.artifactId,
          parentCommentId: c.parentCommentId,
          createdBy: c.createdBy,
          createdByName: c.createdByName,
          content: c.content,
          mentions: c.mentions,
          reactions: c.reactions,
          createdAt: c.createdAt,
        }));
    }

    if (include.includes('activities')) {
      data.activities = session.activities?.map(a => ({
        userId: a.userId,
        userName: a.userName,
        type: a.type,
        details: a.details,
        timestamp: a.timestamp,
      }));
    }

    return data;
  }

  private generateMarkdownExport(session: CollaborativeSessionEntity, include: string[], includeResolved: boolean): string {
    let md = `# ${session.name}\n\n`;
    md += `**Type:** ${session.type}  \n`;
    md += `**Status:** ${session.status}  \n`;
    md += `**Scheduled:** ${session.scheduledAt?.toISOString() || 'N/A'}  \n`;
    md += `**Started:** ${session.startedAt?.toISOString() || 'N/A'}  \n`;
    md += `**Ended:** ${session.endedAt?.toISOString() || 'N/A'}  \n`;
    md += `**Duration:** ${session.actualDurationMinutes} minutes  \n\n`;

    if (include.includes('agenda') && session.agenda?.length) {
      md += `## Agenda\n\n`;
      for (const item of session.agenda) {
        md += `- **${item.title}** (${item.durationMinutes || 'N/A'} min) - ${item.status}\n`;
        if (item.description) md += `  ${item.description}\n`;
      }
      md += `\n`;
    }

    if (include.includes('participants')) {
      md += `## Participants\n\n`;
      for (const p of session.participants || []) {
        md += `- **${p.userName}** (${p.role}) - Joined: ${p.joinedAt?.toISOString() || 'N/A'}\n`;
      }
      md += `\n`;
    }

    if (include.includes('artifacts')) {
      md += `## Artifacts\n\n`;
      for (const a of session.artifacts || []) {
        if (!includeResolved && a.status === ArtifactStatus.RESOLVED) continue;
        md += `### ${a.title} (${a.type})\n`;
        md += `**Status:** ${a.status}  \n`;
        md += `**Created by:** ${a.createdByName}  \n`;
        md += `**Created at:** ${a.createdAt?.toISOString()}  \n`;
        if (a.content) md += `\n${a.content}\n`;
        md += `\n`;
      }
    }

    return md;
  }

  private generateCSVExport(session: CollaborativeSessionEntity, include: string[]): string {
    // Simplified CSV export - artifacts only
    const artifacts = session.artifacts || [];
    const headers = ['ID', 'Type', 'Title', 'Status', 'Created By', 'Created At'];
    const rows = artifacts.map(a => [
      a.id,
      a.type,
      a.title,
      a.status,
      a.createdByName,
      a.createdAt?.toISOString() || '',
    ]);

    return [headers.join(','), ...rows.map(r => r.join(','))].join('\n');
  }

  // ==================== ACTIVITY LOGGING ====================

  private async logActivity(
    sessionId: string,
    userId: string,
    type: string,
    details: Record<string, any>
  ): Promise<void> {
    const participant = await this.getParticipant(sessionId, userId);
    const userName = participant?.userName || 'System';

    const activity = this.activityRepository.create({
      sessionId,
      userId,
      userName,
      type,
      details,
    });

    await this.activityRepository.save(activity);
  }

  // ==================== SCHEDULED JOBS ====================

  @Cron(CronExpression.EVERY_HOUR)
  async cleanupInactiveSessions(): Promise<void> {
    this.logger.debug('Checking for inactive sessions');

    const inactiveThreshold = new Date(Date.now() - 24 * 60 * 60 * 1000); // 24 hours

    const sessions = await this.sessionRepository.find({
      where: {
        status: In([SessionStatus.ACTIVE, SessionStatus.PAUSED]),
        deletedAt: IsNull(),
        updatedAt: LessThan(inactiveThreshold),
      },
    });

    for (const session of sessions) {
      session.status = SessionStatus.PAUSED;
      await this.sessionRepository.save(session);

      this.eventEmitter.emit('session.autoPaused', {
        sessionId: session.id,
        reason: 'inactive_for_24_hours',
      });
    }

    if (sessions.length > 0) {
      this.logger.log(`Auto-paused ${sessions.length} inactive sessions`);
    }
  }

  @Cron(CronExpression.EVERY_DAY_AT_MIDNIGHT)
  async archiveOldSessions(): Promise<void> {
    this.logger.debug('Archiving old completed sessions');

    const archiveThreshold = new Date(Date.now() - 90 * 24 * 60 * 60 * 1000); // 90 days

    const result = await this.sessionRepository
      .createQueryBuilder()
      .update()
      .set({ status: SessionStatus.ARCHIVED })
      .where('status = :status', { status: SessionStatus.COMPLETED })
      .andWhere('endedAt < :threshold', { threshold: archiveThreshold })
      .execute();

    this.logger.log(`Archived ${result.affected || 0} old sessions`);
  }
}