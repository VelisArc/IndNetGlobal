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
} from '@nestjs/common';
import { ApiTags, ApiOperation, ApiResponse, ApiQuery } from '@nestjs/swagger';
import { CollaborativeEditingService } from './collaborative-editing.service';
import { DocumentSessionService } from './services/document-session.service';
import { ConflictResolutionService } from './services/conflict-resolution.service';
import { CollaborativeDocumentEntity, DocumentType, DocumentStatus } from './entities/collaborative-document.entity';
import { DocumentSessionEntity, SessionStatus, UserRole } from './entities/document-session.entity';
import { DocumentOperationEntity, OperationType, OperationStatus } from './entities/document-operation.entity';
import { PresenceEntity, PresenceType } from './entities/presence.entity';
import { CommentEntity, CommentStatus, CommentType } from './entities/comment.entity';
import { OperationalTransformService, TextOperation } from './services/operational-transform.service';

@ApiTags('collaborative-editing')
@Controller('api/v1/private/collaborative-editing')
export class CollaborativeEditingController {
  constructor(
    private readonly collaborativeService: CollaborativeEditingService,
    private readonly documentSessionService: DocumentSessionService,
    private readonly otService: OperationalTransformService,
    private readonly conflictResolutionService: ConflictResolutionService,
  ) {}

  // Documents
  @Post('documents')
  @ApiOperation({ summary: 'Create a new collaborative document' })
  async createDocument(@Body() body: {
    organizationId: string;
    ownerId: string;
    title: string;
    description?: string;
    type?: DocumentType;
    content?: any;
    permissions?: CollaborativeDocumentEntity['permissions'];
    settings?: CollaborativeDocumentEntity['settings'];
  }) {
    const document = await this.documentSessionService.createDocument(body);
    return { document };
  }

  @Get('documents')
  @ApiOperation({ summary: 'List collaborative documents' })
  @ApiQuery({ name: 'status', required: false, enum: DocumentStatus })
  @ApiQuery({ name: 'type', required: false, enum: DocumentType })
  @ApiQuery({ name: 'ownerId', required: false })
  async getDocuments(
    @Query('organizationId') organizationId: string,
    @Query('status') status?: DocumentStatus,
    @Query('type') type?: DocumentType,
    @Query('ownerId') ownerId?: string,
  ) {
    const documents = await this.documentSessionService.getDocuments(organizationId, { status, type, ownerId });
    return { documents };
  }

  @Get('documents/:id')
  @ApiOperation({ summary: 'Get document details' })
  async getDocument(@Param('id') id: string) {
    const document = await this.documentSessionService.getDocument(id);
    if (!document) return { document: null };
    return { document };
  }

  @Put('documents/:id')
  @ApiOperation({ summary: 'Update document' })
  async updateDocument(
    @Param('id') id: string,
    @Body() body: Partial<Pick<CollaborativeDocumentEntity, 'title' | 'description' | 'content' | 'status' | 'permissions' | 'settings' | 'metadata'>>,
  ) {
    const document = await this.documentSessionService.updateDocument(id, body);
    return { document };
  }

  @Delete('documents/:id')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Delete document' })
  async deleteDocument(@Param('id') id: string) {
    await this.documentSessionService.updateDocument(id, { status: DocumentStatus.ARCHIVED });
  }

  // Sessions
  @Post('sessions/join')
  @ApiOperation({ summary: 'Join a document session' })
  async joinSession(@Body() body: {
    documentId: string;
    userId: string;
    userName: string;
    userEmail?: string;
    userAvatar?: string;
    role: UserRole;
    connectionId?: string;
    deviceId?: string;
    clientInfo?: string;
  }) {
    const session = await this.documentSessionService.joinSession(body);
    return { session };
  }

  @Post('sessions/:id/leave')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Leave a document session' })
  async leaveSession(@Param('id') sessionId: string) {
    await this.documentSessionService.leaveSession(sessionId);
    return { success: true };
  }

  @Put('sessions/:id/activity')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Update session activity (cursor, viewport, selection)' })
  async updateSessionActivity(
    @Param('id') sessionId: string,
    @Body() body: {
      cursor?: DocumentSessionEntity['cursor'];
      viewport?: DocumentSessionEntity['viewport'];
      selection?: DocumentSessionEntity['selection'];
    },
  ) {
    await this.documentSessionService.updateSessionActivity(sessionId, body);
    return { success: true };
  }

  @Get('documents/:documentId/sessions')
  @ApiOperation({ summary: 'Get active sessions for a document' })
  async getActiveSessions(@Param('documentId') documentId: string) {
    const sessions = await this.documentSessionService.getActiveSessions(documentId);
    return { sessions };
  }

  @Get('users/:userId/sessions')
  @ApiOperation({ summary: 'Get active sessions for a user' })
  async getUserSessions(@Param('userId') userId: string) {
    const sessions = await this.documentSessionService.getUserSessions(userId);
    return { sessions };
  }

  // Operations
  @Post('documents/:documentId/operations')
  @ApiOperation({ summary: 'Submit document operations' })
  async submitOperation(
    @Param('documentId') documentId: string,
    @Body() body: {
      sessionId: string;
      userId: string;
      operations: TextOperation[];
      baseVersion: number;
      metadata?: DocumentOperationEntity['metadata'];
    },
  ) {
    const result = await this.documentSessionService.submitOperation(
      documentId,
      body.sessionId,
      body.userId,
      body.operations,
      body.baseVersion,
      body.metadata,
    );
    return { result };
  }

  @Post('operations/:id/acknowledge')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Acknowledge operation' })
  async acknowledgeOperation(@Param('id') operationId: string) {
    await this.documentSessionService.acknowledgeOperation(operationId);
    return { success: true };
  }

  @Get('documents/:documentId/operations')
  @ApiOperation({ summary: 'Get document operations' })
  @ApiQuery({ name: 'fromVersion', required: true, type: Number })
  @ApiQuery({ name: 'toVersion', required: false, type: Number })
  async getOperations(
    @Param('documentId') documentId: string,
    @Query('fromVersion') fromVersion: number,
    @Query('toVersion') toVersion?: number,
  ) {
    const operations = await this.documentSessionService.getOperations(documentId, fromVersion, toVersion);
    return { operations };
  }

  @Get('documents/:documentId/history')
  @ApiOperation({ summary: 'Get document history' })
  @ApiQuery({ name: 'limit', required: false, type: Number })
  async getHistory(
    @Param('documentId') documentId: string,
    @Query('limit') limit?: number,
  ) {
    const history = await this.documentSessionService.getDocumentHistory(documentId, limit);
    return { history };
  }

  // Presence
  @Post('documents/:documentId/presence')
  @ApiOperation({ summary: 'Broadcast presence update' })
  async broadcastPresence(
    @Param('documentId') documentId: string,
    @Body() body: {
      userId: string;
      userName: string;
      userColor: string;
      type: PresenceType;
      data: Record<string, any>;
      userAvatar?: string;
    },
  ) {
    await this.collaborativeService.getPresenceService().broadcastPresence(
      documentId,
      body.userId,
      body.userName,
      body.userColor,
      body.type,
      body.data,
      body.userAvatar,
    );
    return { success: true };
  }

  @Delete('documents/:documentId/presence/:userId')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Remove presence' })
  async removePresence(
    @Param('documentId') documentId: string,
    @Param('userId') userId: string,
    @Query('type') type?: PresenceType,
  ) {
    await this.collaborativeService.getPresenceService().removePresence(documentId, userId, type);
    return { success: true };
  }

  @Get('documents/:documentId/presence')
  @ApiOperation({ summary: 'Get active presence for document' })
  async getPresence(@Param('documentId') documentId: string) {
    const presence = await this.collaborativeService.getPresenceService().getDocumentPresence(documentId);
    return { presence };
  }

  @Get('documents/:documentId/presence/stats')
  @ApiOperation({ summary: 'Get presence statistics' })
  async getPresenceStats(@Param('documentId') documentId: string) {
    const stats = await this.collaborativeService.getPresenceService().getPresenceStats(documentId);
    return { stats };
  }

  // Comments
  @Post('documents/:documentId/comments')
  @ApiOperation({ summary: 'Add a comment' })
  async addComment(
    @Param('documentId') documentId: string,
    @Body() body: {
      userId: string;
      userName: string;
      userAvatar?: string;
      content: string;
      type?: CommentType;
      anchor?: CommentEntity['anchor'];
      highlightedText?: string;
      parentCommentId?: string;
      mentions?: string[];
    },
  ) {
    const comment = await this.documentSessionService.addComment({ documentId, ...body });
    return { comment };
  }

  @Get('documents/:documentId/comments')
  @ApiOperation({ summary: 'Get comments for document' })
  @ApiQuery({ name: 'status', required: false, enum: CommentStatus })
  @ApiQuery({ name: 'parentCommentId', required: false })
  async getComments(
    @Param('documentId') documentId: string,
    @Query('status') status?: CommentStatus,
    @Query('parentCommentId') parentCommentId?: string,
  ) {
    const comments = await this.documentSessionService.getComments(documentId, { status, parentCommentId });
    return { comments };
  }

  @Put('comments/:id')
  @ApiOperation({ summary: 'Update comment' })
  async updateComment(
    @Param('id') commentId: string,
    @Body() body: Partial<Pick<CommentEntity, 'content' | 'rich_content' | 'status' | 'resolved_by'>>,
  ) {
    const comment = await this.documentSessionService.updateComment(commentId, body);
    return { comment };
  }

  @Post('comments/:id/reactions')
  @ApiOperation({ summary: 'Add reaction to comment' })
  async addReaction(
    @Param('id') commentId: string,
    @Body() body: { userId: string; emoji: string },
  ) {
    const comment = await this.documentSessionService.addReaction(commentId, body.userId, body.emoji);
    return { comment };
  }

  @Delete('comments/:id/reactions')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Remove reaction from comment' })
  async removeReaction(
    @Param('id') commentId: string,
    @Body() body: { userId: string; emoji: string },
  ) {
    const comment = await this.documentSessionService.removeReaction(commentId, body.userId, body.emoji);
    return { comment };
  }

  // Conflicts
  @Get('documents/:documentId/conflicts')
  @ApiOperation({ summary: 'Get unresolved conflicts' })
  async getConflicts(@Param('documentId') documentId: string) {
    const conflicts = await this.conflictResolutionService.getUnresolvedConflicts(documentId);
    return { conflicts };
  }

  @Get('conflicts/:id')
  @ApiOperation({ summary: 'Get conflict details' })
  async getConflict(@Param('id') conflictId: string) {
    const conflict = await this.conflictResolutionService.getConflict(conflictId);
    if (!conflict) return { conflict: null };
    return { conflict };
  }

  @Post('conflicts/:id/resolve')
  @ApiOperation({ summary: 'Resolve a conflict' })
  async resolveConflict(
    @Param('id') conflictId: string,
    @Body() body: {
      resolution: 'auto' | 'manual' | 'server_wins' | 'client_wins' | 'merge';
      mergedOperations?: TextOperation[];
      resolvedBy: string;
    },
  ) {
    const resolved = await this.conflictResolutionService.resolveConflict({
      conflictId,
      resolution: body.resolution,
      mergedOperations: body.mergedOperations,
      resolvedBy: body.resolvedBy,
      resolvedAt: new Date(),
    });
    return { resolved };
  }

  // Suggestions
  @Post('documents/:documentId/suggestions')
  @ApiOperation({ summary: 'Create a suggestion' })
  async createSuggestion(
    @Param('documentId') documentId: string,
    @Body() body: {
      userId: string;
      operations: TextOperation[];
      description: string;
    },
  ) {
    const suggestion = await this.conflictResolutionService.createSuggestion(
      documentId,
      body.userId,
      body.operations,
      body.description,
    );
    return { suggestion };
  }

  @Post('suggestions/:id/accept')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Accept a suggestion' })
  async acceptSuggestion(
    @Param('id') suggestionId: string,
    @Body() body: { userId: string },
  ) {
    const result = await this.conflictResolutionService.acceptSuggestion(suggestionId, body.userId);
    return { result };
  }

  @Post('suggestions/:id/reject')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Reject a suggestion' })
  async rejectSuggestion(
    @Param('id') suggestionId: string,
    @Body() body: { userId: string },
  ) {
    const result = await this.conflictResolutionService.rejectSuggestion(suggestionId, body.userId);
    return { result };
  }

  // OT Utilities
  @Post('ot/transform')
  @ApiOperation({ summary: 'Transform operation against another' })
  async transformOperation(
    @Body() body: {
      operationA: TextOperation;
      operationB: TextOperation;
    },
  ) {
    const transformed = this.otService.transform(body.operationA, body.operationB);
    return { transformed };
  }

  @Post('ot/compose')
  @ApiOperation({ summary: 'Compose multiple operations' })
  async composeOperations(
    @Body() body: { operations: TextOperation[] },
  ) {
    const composed = this.otService.compose(body.operations);
    return { composed };
  }

  @Post('ot/apply')
  @ApiOperation({ summary: 'Apply operation to content' })
  async applyOperation(
    @Body() body: { content: string; operation: TextOperation },
  ) {
    const result = this.otService.applyOperation(body.content, body.operation);
    return { result };
  }

  @Post('ot/invert')
  @ApiOperation({ summary: 'Invert operation for undo' })
  async invertOperation(
    @Body() body: { operation: TextOperation; originalContent: string },
  ) {
    const inverted = this.otService.invert(body.operation, body.originalContent);
    return { inverted };
  }
}