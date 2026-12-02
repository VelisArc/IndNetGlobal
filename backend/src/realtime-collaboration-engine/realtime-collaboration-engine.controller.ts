import {
  Controller,
  Get,
  Post,
  Put,
  Delete,
  Body,
  Param,
  Query,
  HttpCode,
  HttpStatus,
  UseGuards,
} from '@nestjs/common';
import { ApiTags, ApiOperation, ApiResponse, ApiBearerAuth, ApiQuery } from '@nestjs/swagger';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { Roles } from '../auth/decorators/roles.decorator';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { User } from '../iam/entities/user.entity';
import { RealtimeCollaborationEngineService } from './realtime-collaboration-engine.service';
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

@ApiTags('Realtime Collaboration Engine')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard)
@Controller('api/v1/private/realtime-collaboration')
export class RealtimeCollaborationEngineController {
  constructor(private readonly service: RealtimeCollaborationEngineService) {}

  // ==================== SESSION ENDPOINTS ====================

  @Post('sessions')
  @Roles('admin', 'manager', 'editor', 'collaborator')
  @ApiOperation({ summary: 'Create a new collaboration session' })
  @ApiResponse({ status: 201, type: CollaborationSessionEntity })
  async createSession(
    @CurrentUser() user: User,
    @Body() data: {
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
    return this.service.createSession(user.organizationId, user.id, data);
  }

  @Get('sessions')
  @Roles('admin', 'manager', 'editor', 'collaborator', 'viewer')
  @ApiOperation({ summary: 'List collaboration sessions' })
  @ApiQuery({ name: 'type', required: false, enum: CollaborationSessionType })
  @ApiQuery({ name: 'status', required: false, enum: SessionStatus })
  @ApiQuery({ name: 'resourceId', required: false })
  @ApiQuery({ name: 'createdBy', required: false })
  @ApiResponse({ status: 200, type: [CollaborationSessionEntity] })
  async listSessions(
    @CurrentUser() user: User,
    @Query('type') type?: CollaborationSessionType,
    @Query('status') status?: SessionStatus,
    @Query('resourceId') resourceId?: string,
    @Query('createdBy') createdBy?: string,
  ): Promise<CollaborationSessionEntity[]> {
    return this.service.listSessions(user.organizationId, { type, status, resourceId, createdBy });
  }

  @Get('sessions/:sessionId')
  @Roles('admin', 'manager', 'editor', 'collaborator', 'viewer')
  @ApiOperation({ summary: 'Get a collaboration session by ID' })
  @ApiResponse({ status: 200, type: CollaborationSessionEntity })
  async getSession(
    @CurrentUser() user: User,
    @Param('sessionId') sessionId: string,
  ): Promise<CollaborationSessionEntity> {
    return this.service.getSession(user.organizationId, sessionId);
  }

  @Put('sessions/:sessionId')
  @Roles('admin', 'manager', 'editor')
  @ApiOperation({ summary: 'Update a collaboration session' })
  @ApiResponse({ status: 200, type: CollaborationSessionEntity })
  async updateSession(
    @CurrentUser() user: User,
    @Param('sessionId') sessionId: string,
    @Body() data: Partial<CollaborationSessionEntity>,
  ): Promise<CollaborationSessionEntity> {
    return this.service.updateSession(user.organizationId, sessionId, user.id, data);
  }

  @Post('sessions/:sessionId/end')
  @Roles('admin', 'manager')
  @ApiOperation({ summary: 'End a collaboration session' })
  @ApiResponse({ status: 200, type: CollaborationSessionEntity })
  async endSession(
    @CurrentUser() user: User,
    @Param('sessionId') sessionId: string,
  ): Promise<CollaborationSessionEntity> {
    return this.service.endSession(user.organizationId, sessionId, user.id);
  }

  @Post('sessions/:sessionId/archive')
  @Roles('admin', 'manager')
  @ApiOperation({ summary: 'Archive a collaboration session' })
  @ApiResponse({ status: 200, type: CollaborationSessionEntity })
  async archiveSession(
    @CurrentUser() user: User,
    @Param('sessionId') sessionId: string,
  ): Promise<CollaborationSessionEntity> {
    return this.service.archiveSession(user.organizationId, sessionId, user.id);
  }

  // ==================== PARTICIPANT ENDPOINTS ====================

  @Post('sessions/:sessionId/participants')
  @Roles('admin', 'manager', 'editor')
  @ApiOperation({ summary: 'Add a participant to a session' })
  @ApiResponse({ status: 201, type: CollaborationParticipantEntity })
  async addParticipant(
    @CurrentUser() user: User,
    @Param('sessionId') sessionId: string,
    @Body() data: {
      userId: string;
      name: string;
      role?: ParticipantRole;
      color?: string;
      avatarUrl?: string;
      anonymousId?: string;
      permissions?: string[];
    },
  ): Promise<CollaborationParticipantEntity> {
    return this.service.addParticipant(sessionId, user.id, data.userId, data);
  }

  @Delete('sessions/:sessionId/participants/:userId')
  @Roles('admin', 'manager')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Remove a participant from a session' })
  async removeParticipant(
    @CurrentUser() user: User,
    @Param('sessionId') sessionId: string,
    @Param('userId') userId: string,
  ): Promise<void> {
    return this.service.removeParticipant(sessionId, userId, user.id);
  }

  @Put('sessions/:sessionId/participants/:userId/role')
  @Roles('admin', 'manager')
  @ApiOperation({ summary: 'Update a participant\'s role' })
  @ApiResponse({ status: 200, type: CollaborationParticipantEntity })
  async updateParticipantRole(
    @CurrentUser() user: User,
    @Param('sessionId') sessionId: string,
    @Param('userId') userId: string,
    @Body() data: { role: ParticipantRole },
  ): Promise<CollaborationParticipantEntity> {
    return this.service.updateParticipantRole(sessionId, userId, data.role, user.id);
  }

  @Get('sessions/:sessionId/participants')
  @Roles('admin', 'manager', 'editor', 'collaborator', 'viewer')
  @ApiOperation({ summary: 'Get session participants' })
  @ApiResponse({ status: 200, type: [CollaborationParticipantEntity] })
  async getParticipants(
    @CurrentUser() user: User,
    @Param('sessionId') sessionId: string,
  ): Promise<CollaborationParticipantEntity[]> {
    return this.service.getParticipants(sessionId);
  }

  // ==================== OPERATION ENDPOINTS ====================

  @Post('sessions/:sessionId/operations')
  @Roles('admin', 'manager', 'editor', 'collaborator')
  @ApiOperation({ summary: 'Apply an operation to the session' })
  @ApiResponse({ status: 200 })
  async applyOperation(
    @CurrentUser() user: User,
    @Param('sessionId') sessionId: string,
    @Body() operation: Omit<CollaborationOperationEntity, 'id' | 'userId' | 'version' | 'baseVersion' | 'timestamp'>,
  ): Promise<{ operation: CollaborationOperationEntity; transformed: boolean }> {
    return this.service.applyOperation(sessionId, user.id, operation);
  }

  @Get('sessions/:sessionId/operations')
  @Roles('admin', 'manager', 'editor', 'collaborator', 'viewer')
  @ApiOperation({ summary: 'Get operations since a version' })
  @ApiQuery({ name: 'fromVersion', required: true, type: Number })
  @ApiQuery({ name: 'toVersion', required: false, type: Number })
  @ApiResponse({ status: 200, type: [CollaborationOperationEntity] })
  async getOperations(
    @CurrentUser() user: User,
    @Param('sessionId') sessionId: string,
    @Query('fromVersion') fromVersion: number,
    @Query('toVersion') toVersion?: number,
  ): Promise<CollaborationOperationEntity[]> {
    return this.service.getOperations(sessionId, fromVersion, toVersion);
  }

  @Post('sessions/:sessionId/operations/:operationId/acknowledge')
  @Roles('admin', 'manager', 'editor', 'collaborator')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Acknowledge an operation' })
  async acknowledgeOperation(
    @CurrentUser() user: User,
    @Param('sessionId') sessionId: string,
    @Param('operationId') operationId: string,
  ): Promise<void> {
    return this.service.acknowledgeOperation(sessionId, user.id, operationId);
  }

  // ==================== SNAPSHOT ENDPOINTS ====================

  @Post('sessions/:sessionId/snapshots')
  @Roles('admin', 'manager', 'editor')
  @ApiOperation({ summary: 'Create a snapshot of the session' })
  @ApiResponse({ status: 201, type: CollaborationSnapshotEntity })
  async createSnapshot(
    @CurrentUser() user: User,
    @Param('sessionId') sessionId: string,
  ): Promise<CollaborationSnapshotEntity> {
    return this.service.createSnapshot(sessionId, user.id);
  }

  @Get('sessions/:sessionId/snapshots')
  @Roles('admin', 'manager', 'editor', 'collaborator', 'viewer')
  @ApiOperation({ summary: 'Get session snapshots' })
  @ApiQuery({ name: 'limit', required: false, type: Number })
  @ApiResponse({ status: 200, type: [CollaborationSnapshotEntity] })
  async getSnapshots(
    @CurrentUser() user: User,
    @Param('sessionId') sessionId: string,
    @Query('limit') limit?: number,
  ): Promise<CollaborationSnapshotEntity[]> {
    return this.service.getSnapshots(sessionId, limit || 10);
  }

  @Post('sessions/:sessionId/snapshots/:snapshotId/restore')
  @Roles('admin', 'manager', 'editor')
  @ApiOperation({ summary: 'Restore a session from a snapshot' })
  @ApiResponse({ status: 200, type: CollaborationSessionEntity })
  async restoreSnapshot(
    @CurrentUser() user: User,
    @Param('sessionId') sessionId: string,
    @Param('snapshotId') snapshotId: string,
  ): Promise<CollaborationSessionEntity> {
    return this.service.restoreSnapshot(sessionId, snapshotId, user.id);
  }

  // ==================== COMMENT ENDPOINTS ====================

  @Post('sessions/:sessionId/comments')
  @Roles('admin', 'manager', 'editor', 'collaborator', 'viewer')
  @ApiOperation({ summary: 'Add a comment to the session' })
  @ApiResponse({ status: 201, type: CollaborationCommentEntity })
  async addComment(
    @CurrentUser() user: User,
    @Param('sessionId') sessionId: string,
    @Body() data: {
      content: string;
      anchor?: CollaborationCommentEntity['anchor'];
      parentId?: string;
      mentions?: string[];
    },
  ): Promise<CollaborationCommentEntity> {
    return this.service.addComment(sessionId, user.id, data);
  }

  @Get('sessions/:sessionId/comments')
  @Roles('admin', 'manager', 'editor', 'collaborator', 'viewer')
  @ApiOperation({ summary: 'Get session comments' })
  @ApiQuery({ name: 'parentId', required: false })
  @ApiQuery({ name: 'status', required: false })
  @ApiQuery({ name: 'anchor', required: false, type: Boolean })
  @ApiResponse({ status: 200, type: [CollaborationCommentEntity] })
  async getComments(
    @CurrentUser() user: User,
    @Param('sessionId') sessionId: string,
    @Query('parentId') parentId?: string,
    @Query('status') status?: string,
    @Query('anchor') anchor?: boolean,
  ): Promise<CollaborationCommentEntity[]> {
    return this.service.getComments(sessionId, { parentId, status, anchor });
  }

  @Post('sessions/:sessionId/comments/:commentId/resolve')
  @Roles('admin', 'manager', 'editor')
  @ApiOperation({ summary: 'Resolve a comment' })
  @ApiResponse({ status: 200, type: CollaborationCommentEntity })
  async resolveComment(
    @CurrentUser() user: User,
    @Param('sessionId') sessionId: string,
    @Param('commentId') commentId: string,
  ): Promise<CollaborationCommentEntity> {
    return this.service.resolveComment(sessionId, commentId, user.id);
  }

  @Post('sessions/:sessionId/comments/:commentId/reactions')
  @Roles('admin', 'manager', 'editor', 'collaborator', 'viewer')
  @ApiOperation({ summary: 'Add a reaction to a comment' })
  @ApiResponse({ status: 200, type: CollaborationCommentEntity })
  async addReaction(
    @CurrentUser() user: User,
    @Param('sessionId') sessionId: string,
    @Param('commentId') commentId: string,
    @Body() data: { reaction: string },
  ): Promise<CollaborationCommentEntity> {
    return this.service.addReaction(sessionId, commentId, user.id, data.reaction);
  }

  @Delete('sessions/:sessionId/comments/:commentId/reactions/:reaction')
  @Roles('admin', 'manager', 'editor', 'collaborator', 'viewer')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Remove a reaction from a comment' })
  async removeReaction(
    @CurrentUser() user: User,
    @Param('sessionId') sessionId: string,
    @Param('commentId') commentId: string,
    @Param('reaction') reaction: string,
  ): Promise<void> {
    return this.service.removeReaction(sessionId, commentId, user.id, reaction);
  }

  // ==================== PRESENCE ENDPOINTS ====================

  @Put('sessions/:sessionId/presence')
  @Roles('admin', 'manager', 'editor', 'collaborator', 'viewer')
  @ApiOperation({ summary: 'Update user presence' })
  @ApiResponse({ status: 200, type: CollaborationPresenceEntity })
  async updatePresence(
    @CurrentUser() user: User,
    @Param('sessionId') sessionId: string,
    @Body() data: {
      status?: PresenceStatus;
      customStatus?: string;
      cursor?: CollaborationPresenceEntity['cursor'];
      viewport?: CollaborationPresenceEntity['viewport'];
      activeTool?: string;
    },
  ): Promise<CollaborationPresenceEntity> {
    return this.service.updatePresence(sessionId, user.id, data);
  }

  @Get('sessions/:sessionId/presence')
  @Roles('admin', 'manager', 'editor', 'collaborator', 'viewer')
  @ApiOperation({ summary: 'Get all participant presence' })
  @ApiResponse({ status: 200, type: [CollaborationPresenceEntity] })
  async getPresence(
    @CurrentUser() user: User,
    @Param('sessionId') sessionId: string,
  ): Promise<CollaborationPresenceEntity[]> {
    return this.service.getPresence(sessionId);
  }

  @Post('sessions/:sessionId/heartbeat')
  @Roles('admin', 'manager', 'editor', 'collaborator', 'viewer')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Send heartbeat' })
  async heartbeat(
    @CurrentUser() user: User,
    @Param('sessionId') sessionId: string,
  ): Promise<void> {
    return this.service.heartbeat(sessionId, user.id);
  }

  // ==================== INVITATION ENDPOINTS ====================

  @Post('sessions/:sessionId/invitations')
  @Roles('admin', 'manager', 'editor')
  @ApiOperation({ summary: 'Create an invitation' })
  @ApiResponse({ status: 201, type: CollaborationInvitationEntity })
  async createInvitation(
    @CurrentUser() user: User,
    @Param('sessionId') sessionId: string,
    @Body() data: {
      email: string;
      name?: string;
      role?: ParticipantRole;
      expiresInHours?: number;
      metadata?: Record<string, any>;
    },
  ): Promise<CollaborationInvitationEntity> {
    return this.service.createInvitation(sessionId, user.id, data);
  }

  @Post('invitations/:token/accept')
  @Roles('admin', 'manager', 'editor', 'collaborator', 'viewer')
  @ApiOperation({ summary: 'Accept an invitation' })
  @ApiResponse({ status: 200, type: CollaborationParticipantEntity })
  async acceptInvitation(
    @CurrentUser() user: User,
    @Param('token') token: string,
  ): Promise<CollaborationParticipantEntity> {
    return this.service.acceptInvitation(token, user.id);
  }

  @Get('sessions/:sessionId/invitations')
  @Roles('admin', 'manager', 'editor')
  @ApiOperation({ summary: 'Get session invitations' })
  @ApiResponse({ status: 200, type: [CollaborationInvitationEntity] })
  async getInvitations(
    @CurrentUser() user: User,
    @Param('sessionId') sessionId: string,
  ): Promise<CollaborationInvitationEntity[]> {
    return this.service.getInvitations(sessionId);
  }
}