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
import { ApiTags, ApiOperation, ApiBearerAuth, ApiParam, ApiQuery } from '@nestjs/swagger';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { OrgScopeGuard } from '../guards/org-scope.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { Roles } from '../auth/decorators/roles.decorator';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { User } from '../iam/entities/user.entity';
import { DocumentService } from './document.service';
import { CollaborationSessionScopeGuard } from './collaboration-session-scope.guard';
import { PresenceService } from './presence.service';
import {
  CollaborationSession,
  SessionType,
  SessionStatus,
  SyncStrategy,
} from './entities/collaboration-session.entity';
import { CollaborationParticipant, ParticipantRole, ParticipantStatus } from './entities/collaboration-participant.entity';
import { DocumentOperation, OperationType, OperationStatus } from './entities/document-operation.entity';
import { DocumentSnapshot, SnapshotType } from './entities/document-snapshot.entity';
import { Comment, CommentType, CommentStatus } from './entities/comment.entity';
import { CommentThread, ThreadStatus, ThreadPriority } from './entities/comment-thread.entity';
import { DocumentPermission, PermissionType, PermissionLevel } from './entities/document-permission.entity';

interface Actor {
  id: string;
  organization_id: string;
  role: string;
  first_name?: string;
  last_name?: string;
}

@ApiTags('collaboration')
@ApiBearerAuth()
@Controller('api/v1/private/collaboration')
@UseGuards(JwtAuthGuard, OrgScopeGuard, RolesGuard, CollaborationSessionScopeGuard)
export class CollaborationController {
  constructor(
    private readonly documentService: DocumentService,
    private readonly presenceService: PresenceService,
  ) {}

  private getActor(user: User): Actor {
    return {
      id: user.id,
      organization_id: user.organization_id,
      role: user.role,
      first_name: user.first_name,
      last_name: user.last_name,
    };
  }

  // ============ SESSIONS ============

  @Post('sessions')
  @Roles('owner', 'super_admin', 'workspace_owner', 'org_admin', 'collaboration_admin', 'document_owner')
  @ApiOperation({ summary: 'Create collaboration session' })
  async createSession(
    @CurrentUser() user: User,
    @Body() dto: {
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
  ) {
    return this.documentService.createSession({
      ...dto,
      organizationId: this.getActor(user).organization_id,
      ownerId: this.getActor(user).id,
    });
  }

  @Get('sessions')
  @Roles('owner', 'super_admin', 'workspace_owner', 'org_admin', 'collaboration_admin', 'collaboration_viewer')
  @ApiOperation({ summary: 'List collaboration sessions' })
  @ApiQuery({ name: 'status', required: false, enum: SessionStatus })
  @ApiQuery({ name: 'type', required: false, enum: SessionType })
  @ApiQuery({ name: 'ownerId', required: false })
  @ApiQuery({ name: 'documentId', required: false })
  @ApiQuery({ name: 'limit', required: false, type: Number })
  @ApiQuery({ name: 'offset', required: false, type: Number })
  async listSessions(
    @CurrentUser() user: User,
    @Query() query: {
      status?: SessionStatus;
      type?: SessionType;
      ownerId?: string;
      documentId?: string;
      limit?: number;
      offset?: number;
    }
  ) {
    return this.documentService.getSessions(this.getActor(user).organization_id, query);
  }

  @Get('sessions/:id')
  @Roles('owner', 'super_admin', 'workspace_owner', 'org_admin', 'collaboration_admin', 'collaboration_viewer', 'document_viewer')
  @ApiOperation({ summary: 'Get session details' })
  @ApiParam({ name: 'id', description: 'Session ID' })
  async getSession(@Param('id') id: string) {
    return this.documentService.getSession(id);
  }

  @Put('sessions/:id')
  @Roles('owner', 'super_admin', 'workspace_owner', 'org_admin', 'collaboration_admin', 'document_owner')
  @ApiOperation({ summary: 'Update session' })
  @ApiParam({ name: 'id', description: 'Session ID' })
  async updateSession(
    @CurrentUser() user: User,
    @Param('id') id: string,
    @Body() dto: Partial<CollaborationSession>
  ) {
    return this.documentService.updateSession(id, dto);
  }

  @Post('sessions/:id/end')
  @Roles('owner', 'super_admin', 'workspace_owner', 'org_admin', 'collaboration_admin', 'document_owner')
  @ApiOperation({ summary: 'End session' })
  @ApiParam({ name: 'id', description: 'Session ID' })
  @HttpCode(HttpStatus.OK)
  async endSession(@CurrentUser() user: User, @Param('id') id: string) {
    return this.documentService.endSession(id);
  }

  @Delete('sessions/:id')
  @Roles('owner', 'super_admin', 'workspace_owner', 'org_admin', 'collaboration_admin')
  @ApiOperation({ summary: 'Delete session' })
  @ApiParam({ name: 'id', description: 'Session ID' })
  @HttpCode(HttpStatus.OK)
  async deleteSession(@Param('id') id: string) {
    return this.documentService.deleteSession(id);
  }

  @Post('sessions/:id/invite')
  @Roles('owner', 'super_admin', 'workspace_owner', 'org_admin', 'collaboration_admin', 'document_owner')
  @ApiOperation({ summary: 'Invite participants to session' })
  @ApiParam({ name: 'id', description: 'Session ID' })
  async inviteParticipants(
    @CurrentUser() user: User,
    @Param('id') sessionId: string,
    @Body() dto: {
      inviteeIds: string[];
      role: 'editor' | 'commenter' | 'viewer';
      message?: string;
      expiresInHours?: number;
    }
  ) {
    return this.documentService.inviteParticipants({
      sessionId,
      inviteeIds: dto.inviteeIds,
      role: dto.role,
      message: dto.message,
      expiresInHours: dto.expiresInHours,
    });
  }

  @Delete('sessions/:id/participants/:participantId')
  @Roles('owner', 'super_admin', 'workspace_owner', 'org_admin', 'collaboration_admin', 'document_owner')
  @ApiOperation({ summary: 'Remove participant from session' })
  @ApiParam({ name: 'id', description: 'Session ID' })
  @ApiParam({ name: 'participantId', description: 'Participant ID' })
  @HttpCode(HttpStatus.OK)
  async removeParticipant(
    @CurrentUser() user: User,
    @Param('id') sessionId: string,
    @Param('participantId') participantId: string,
  ) {
    return this.documentService.removeParticipant(sessionId, participantId, this.getActor(user).id);
  }

  @Put('sessions/:id/participants/:participantId/role')
  @Roles('owner', 'super_admin', 'workspace_owner', 'org_admin', 'collaboration_admin', 'document_owner')
  @ApiOperation({ summary: 'Change participant role' })
  @ApiParam({ name: 'id', description: 'Session ID' })
  @ApiParam({ name: 'participantId', description: 'Participant ID' })
  async changeParticipantRole(
    @CurrentUser() user: User,
    @Param('id') sessionId: string,
    @Param('participantId') participantId: string,
    @Body() dto: { role: ParticipantRole },
  ) {
    return this.documentService.changeParticipantRole(sessionId, participantId, dto.role, this.getActor(user).id);
  }

  // ============ OPERATIONS ============

  @Post('sessions/:id/operations')
  @Roles('owner', 'super_admin', 'workspace_owner', 'org_admin', 'collaboration_admin', 'document_editor')
  @ApiOperation({ summary: 'Apply document operation' })
  @ApiParam({ name: 'id', description: 'Session ID' })
  async applyOperation(
    @CurrentUser() user: User,
    @Param('id') sessionId: string,
    @Body() dto: {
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
  ) {
    return this.documentService.applyOperation({
      ...dto,
      sessionId,
    });
  }

  @Get('sessions/:id/operations')
  @Roles('owner', 'super_admin', 'workspace_owner', 'org_admin', 'collaboration_admin', 'collaboration_viewer', 'document_viewer')
  @ApiOperation({ summary: 'Get operations since version' })
  @ApiParam({ name: 'id', description: 'Session ID' })
  @ApiQuery({ name: 'fromVersion', required: true, type: Number })
  @ApiQuery({ name: 'toVersion', required: false, type: Number })
  async getOperations(
    @Param('id') sessionId: string,
    @Query('fromVersion') fromVersion: number,
    @Query('toVersion') toVersion?: number,
  ) {
    return this.documentService.getOperations(sessionId, fromVersion, toVersion);
  }

  @Get('sessions/:id/operations/history')
  @Roles('owner', 'super_admin', 'workspace_owner', 'org_admin', 'collaboration_admin', 'collaboration_viewer', 'document_viewer')
  @ApiOperation({ summary: 'Get operation history' })
  @ApiParam({ name: 'id', description: 'Session ID' })
  @ApiQuery({ name: 'limit', required: false, type: Number })
  async getOperationHistory(
    @Param('id') sessionId: string,
    @Query('limit') limit?: number,
  ) {
    return this.documentService.getOperationHistory(sessionId, limit);
  }

  // ============ SNAPSHOTS ============

  @Post('sessions/:id/snapshots')
  @Roles('owner', 'super_admin', 'workspace_owner', 'org_admin', 'collaboration_admin', 'document_owner')
  @ApiOperation({ summary: 'Create session snapshot' })
  @ApiParam({ name: 'id', description: 'Session ID' })
  async createSnapshot(
    @Param('id') sessionId: string,
    @Body() dto: { type?: SnapshotType }
  ) {
    return this.documentService.createSnapshot(sessionId, dto.type);
  }

  @Get('sessions/:id/snapshots')
  @Roles('owner', 'super_admin', 'workspace_owner', 'org_admin', 'collaboration_admin', 'collaboration_viewer', 'document_viewer')
  @ApiOperation({ summary: 'List session snapshots' })
  @ApiParam({ name: 'id', description: 'Session ID' })
  @ApiQuery({ name: 'limit', required: false, type: Number })
  async getSnapshots(@Param('id') sessionId: string, @Query('limit') limit?: number) {
    return this.documentService.getSnapshots(sessionId, limit);
  }

  @Post('sessions/:id/snapshots/:snapshotId/restore')
  @Roles('owner', 'super_admin', 'workspace_owner', 'org_admin', 'collaboration_admin', 'document_owner')
  @ApiOperation({ summary: 'Restore session from snapshot' })
  @ApiParam({ name: 'id', description: 'Session ID' })
  @ApiParam({ name: 'snapshotId', description: 'Snapshot ID' })
  async restoreSnapshot(
    @CurrentUser() user: User,
    @Param('id') sessionId: string,
    @Param('snapshotId') snapshotId: string,
  ) {
    return this.documentService.restoreSnapshot(sessionId, snapshotId);
  }

  @Post('sessions/:id/export')
  @Roles('owner', 'super_admin', 'workspace_owner', 'org_admin', 'collaboration_admin', 'document_owner')
  @ApiOperation({ summary: 'Export session' })
  @ApiParam({ name: 'id', description: 'Session ID' })
  async exportSession(
    @CurrentUser() user: User,
    @Param('id') sessionId: string,
    @Body() dto: { format?: 'json' | 'markdown' | 'html' | 'pdf' | 'docx' }
  ) {
    return this.documentService.exportSession(sessionId, dto.format);
  }

  @Post('sessions/:id/anchor')
  @Roles('owner', 'super_admin', 'workspace_owner', 'org_admin', 'collaboration_admin', 'blockchain_admin')
  @ApiOperation({ summary: 'Anchor session to blockchain' })
  @ApiParam({ name: 'id', description: 'Session ID' })
  async anchorSession(@Param('id') sessionId: string) {
    return this.documentService.anchorSessionToBlockchain(sessionId);
  }

  // ============ COMMENTS & THREADS ============

  @Post('sessions/:id/comments')
  @Roles('owner', 'super_admin', 'workspace_owner', 'org_admin', 'collaboration_admin', 'document_editor', 'document_commenter')
  @ApiOperation({ summary: 'Create comment' })
  @ApiParam({ name: 'id', description: 'Session ID' })
  async createComment(
    @CurrentUser() user: User,
    @Param('id') sessionId: string,
    @Body() dto: {
      threadId?: string;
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
  ) {
    return this.documentService.createComment({
      ...dto,
      sessionId,
      authorId: this.getActor(user).id,
      authorName: `${this.getActor(user).first_name} ${this.getActor(user).last_name}`,
      authorEmail: user.email,
      authorAvatar: '',
    });
  }

  @Post('sessions/:id/threads')
  @Roles('owner', 'super_admin', 'workspace_owner', 'org_admin', 'collaboration_admin', 'document_editor', 'document_commenter')
  @ApiOperation({ summary: 'Create comment thread' })
  @ApiParam({ name: 'id', description: 'Session ID' })
  async createThread(
    @CurrentUser() user: User,
    @Param('id') sessionId: string,
    @Body() dto: {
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
  ) {
    return this.documentService.createThread({
      ...dto,
      sessionId,
    });
  }

  @Get('sessions/:id/threads')
  @Roles('owner', 'super_admin', 'workspace_owner', 'org_admin', 'collaboration_admin', 'collaboration_viewer', 'document_viewer', 'document_commenter')
  @ApiOperation({ summary: 'Get session threads' })
  @ApiParam({ name: 'id', description: 'Session ID' })
  async getThreads(@Param('id') sessionId: string) {
    return this.documentService.getSessionThreads(sessionId);
  }

  @Get('threads/:threadId')
  @Roles('owner', 'super_admin', 'workspace_owner', 'org_admin', 'collaboration_admin', 'collaboration_viewer', 'document_viewer', 'document_commenter')
  @ApiOperation({ summary: 'Get thread details' })
  @ApiParam({ name: 'threadId', description: 'Thread ID' })
  async getThread(@Param('threadId') threadId: string) {
    return this.documentService.getThread(threadId);
  }

  @Get('threads/:threadId/comments')
  @Roles('owner', 'super_admin', 'workspace_owner', 'org_admin', 'collaboration_admin', 'collaboration_viewer', 'document_viewer', 'document_commenter')
  @ApiOperation({ summary: 'Get thread comments' })
  @ApiParam({ name: 'threadId', description: 'Thread ID' })
  async getThreadComments(@Param('threadId') threadId: string) {
    return this.documentService.getThreadComments(threadId);
  }

  @Put('threads/:threadId/resolve')
  @Roles('owner', 'super_admin', 'workspace_owner', 'org_admin', 'collaboration_admin', 'document_owner', 'document_editor')
  @ApiOperation({ summary: 'Resolve comment thread' })
  @ApiParam({ name: 'threadId', description: 'Thread ID' })
  async resolveThread(
    @CurrentUser() user: User,
    @Param('threadId') threadId: string,
    @Body() dto: { note?: string }
  ) {
    return this.documentService.resolveThread(threadId, this.getActor(user).id, dto.note);
  }

  @Put('comments/:commentId')
  @Roles('owner', 'super_admin', 'workspace_owner', 'org_admin', 'collaboration_admin', 'document_owner', 'document_editor')
  @ApiOperation({ summary: 'Update comment' })
  @ApiParam({ name: 'commentId', description: 'Comment ID' })
  async updateComment(
    @CurrentUser() user: User,
    @Param('commentId') commentId: string,
    @Body() dto: { content?: string; richContent?: any; status?: CommentStatus }
  ) {
    return this.documentService.updateComment(commentId, dto, this.getActor(user).id);
  }

  @Delete('comments/:commentId')
  @Roles('owner', 'super_admin', 'workspace_owner', 'org_admin', 'collaboration_admin', 'document_owner')
  @ApiOperation({ summary: 'Delete comment' })
  @ApiParam({ name: 'commentId', description: 'Comment ID' })
  @HttpCode(HttpStatus.OK)
  async deleteComment(
    @CurrentUser() user: User,
    @Param('commentId') commentId: string,
  ) {
    return this.documentService.deleteComment(commentId, this.getActor(user).id);
  }

  // ============ PERMISSIONS ============

  @Post('permissions')
  @Roles('owner', 'super_admin', 'workspace_owner', 'org_admin', 'collaboration_admin', 'document_owner')
  @ApiOperation({ summary: 'Set document permission' })
  async setPermission(
    @CurrentUser() user: User,
    @Body() dto: {
      documentId: string;
      sessionId?: string;
      entityType: PermissionType;
      entityId?: string;
      entityName?: string;
      permissionLevel: PermissionLevel;
      specificPermissions?: any;
      conditions?: any[];
      expiresAt?: Date;
    }
  ) {
    return this.documentService.setPermission({
      ...dto,
      grantedBy: this.getActor(user).id,
    });
  }

  @Get('permissions/:documentId')
  @Roles('owner', 'super_admin', 'workspace_owner', 'org_admin', 'collaboration_admin', 'collaboration_viewer', 'document_viewer')
  @ApiOperation({ summary: 'Get document permissions' })
  @ApiParam({ name: 'documentId', description: 'Document ID' })
  async getPermissions(@Param('documentId') documentId: string) {
    return this.documentService.getPermissions(documentId);
  }

  // ============ PRESENCE ============

  @Get('sessions/:id/presence')
  @Roles('owner', 'super_admin', 'workspace_owner', 'org_admin', 'collaboration_admin', 'collaboration_viewer', 'document_viewer')
  @ApiOperation({ summary: 'Get session presence' })
  @ApiParam({ name: 'id', description: 'Session ID' })
  async getSessionPresence(@Param('id') sessionId: string) {
    return this.presenceService.getSessionPresence(sessionId);
  }

  @Get('sessions/:id/presence/counts')
  @Roles('owner', 'super_admin', 'workspace_owner', 'org_admin', 'collaboration_admin', 'collaboration_viewer', 'document_viewer')
  @ApiOperation({ summary: 'Get participant counts' })
  @ApiParam({ name: 'id', description: 'Session ID' })
  async getParticipantCounts(@Param('id') sessionId: string) {
    return this.presenceService.getParticipantCount(sessionId);
  }

  @Get('sessions/:id/participants/online')
  @Roles('owner', 'super_admin', 'workspace_owner', 'org_admin', 'collaboration_admin', 'collaboration_viewer', 'document_viewer')
  @ApiOperation({ summary: 'Get online participants' })
  @ApiParam({ name: 'id', description: 'Session ID' })
  async getOnlineParticipants(@Param('id') sessionId: string) {
    return this.presenceService.getOnlineParticipants(sessionId);
  }

  @Get('users/:userId/sessions')
  @Roles('owner', 'super_admin', 'workspace_owner', 'org_admin', 'collaboration_admin', 'collaboration_viewer')
  @ApiOperation({ summary: 'Get user sessions' })
  @ApiParam({ name: 'userId', description: 'User ID' })
  async getUserSessions(@Param('userId') userId: string) {
    return this.presenceService.getUserSessions(userId);
  }
}
