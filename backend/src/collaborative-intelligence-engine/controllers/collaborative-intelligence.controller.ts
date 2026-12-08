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
  ParseUUIDPipe,
  DefaultValuePipe,
  ParseIntPipe,
  UseGuards,
  Req,
} from '@nestjs/common';
import { ApiTags, ApiOperation, ApiResponse, ApiBearerAuth, ApiParam, ApiQuery } from '@nestjs/swagger';

import { CollaborativeIntelligenceService } from '../services/collaborative-intelligence.service';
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

@ApiTags('Collaborative Intelligence Engine')
@ApiBearerAuth()
@Controller('collaborative-intelligence')
export class CollaborativeIntelligenceController {
  constructor(private readonly ciService: CollaborativeIntelligenceService) {}

  // Helper to get user from request (in real implementation, use auth guard)
  private getUser(req: any): { userId: string; userName: string } {
    return {
      userId: req.user?.sub || req.headers['x-user-id'] || 'anonymous',
      userName: req.user?.name || req.headers['x-user-name'] || 'Anonymous User',
    };
  }

  // ==================== SESSION ENDPOINTS ====================

  @Post('sessions')
  @ApiOperation({ summary: 'Create a new collaborative session' })
  @ApiResponse({ status: 201, description: 'Session created successfully' })
  @ApiResponse({ status: 409, description: 'Session with this name already exists' })
  async createSession(@Body() dto: CreateSessionDto, @Req() req: any) {
    const user = this.getUser(req);
    return this.ciService.createSession(dto, user.userId, user.userName);
  }

  @Get('sessions')
  @ApiOperation({ summary: 'List collaborative sessions with filtering and pagination' })
  @ApiResponse({ status: 200, description: 'List of sessions' })
  async listSessions(@Query() query: SessionQueryDto) {
    return this.ciService.listSessions(query);
  }

  @Get('sessions/:id')
  @ApiOperation({ summary: 'Get a session by ID' })
  @ApiParam({ name: 'id', description: 'Session ID' })
  @ApiResponse({ status: 200, description: 'Session details with participants, artifacts, votes, comments' })
  @ApiResponse({ status: 404, description: 'Session not found' })
  async getSession(@Param('id', ParseUUIDPipe) id: string) {
    return this.ciService.getSession(id);
  }

  @Put('sessions/:id')
  @ApiOperation({ summary: 'Update a session' })
  @ApiParam({ name: 'id', description: 'Session ID' })
  @ApiResponse({ status: 200, description: 'Session updated successfully' })
  @ApiResponse({ status: 403, description: 'Insufficient permissions' })
  @ApiResponse({ status: 404, description: 'Session not found' })
  async updateSession(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateSessionDto,
    @Req() req: any
  ) {
    const user = this.getUser(req);
    return this.ciService.updateSession(id, dto, user.userId);
  }

  @Post('sessions/:id/start')
  @ApiOperation({ summary: 'Start a session' })
  @ApiParam({ name: 'id', description: 'Session ID' })
  @ApiResponse({ status: 200, description: 'Session started successfully' })
  @ApiResponse({ status: 403, description: 'Only facilitators can start sessions' })
  async startSession(@Param('id', ParseUUIDPipe) id: string, @Req() req: any) {
    const user = this.getUser(req);
    return this.ciService.startSession(id, user.userId);
  }

  @Post('sessions/:id/end')
  @ApiOperation({ summary: 'End a session' })
  @ApiParam({ name: 'id', description: 'Session ID' })
  @ApiResponse({ status: 200, description: 'Session ended successfully' })
  @ApiResponse({ status: 403, description: 'Only facilitators can end sessions' })
  async endSession(@Param('id', ParseUUIDPipe) id: string, @Req() req: any) {
    const user = this.getUser(req);
    return this.ciService.endSession(id, user.userId);
  }

  @Delete('sessions/:id')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Delete a session (soft delete by default)' })
  @ApiParam({ name: 'id', description: 'Session ID' })
  @ApiQuery({ name: 'hardDelete', required: false, type: Boolean })
  @ApiResponse({ status: 204, description: 'Session deleted successfully' })
  @ApiResponse({ status: 403, description: 'Only facilitator can delete session' })
  async deleteSession(
    @Param('id', ParseUUIDPipe) id: string,
    @Query('hardDelete', new DefaultValuePipe(false), ParseIntPipe) hardDelete: boolean,
    @Req() req: any
  ) {
    const user = this.getUser(req);
    return this.ciService.deleteSession(id, user.userId, hardDelete);
  }

  // ==================== PARTICIPANT ENDPOINTS ====================

  @Post('sessions/:sessionId/participants')
  @ApiOperation({ summary: 'Add a participant to a session' })
  @ApiParam({ name: 'sessionId', description: 'Session ID' })
  @ApiResponse({ status: 201, description: 'Participant added successfully' })
  @ApiResponse({ status: 409, description: 'User already a participant' })
  async addParticipant(
    @Param('sessionId', ParseUUIDPipe) sessionId: string,
    @Body() dto: AddParticipantDto
  ) {
    return this.ciService.addParticipant(sessionId, dto);
  }

  @Get('sessions/:sessionId/participants')
  @ApiOperation({ summary: 'List participants in a session' })
  @ApiParam({ name: 'sessionId', description: 'Session ID' })
  @ApiResponse({ status: 200, description: 'List of participants' })
  async listParticipants(@Param('sessionId', ParseUUIDPipe) sessionId: string) {
    return this.ciService.listParticipants(sessionId);
  }

  @Put('sessions/:sessionId/participants/:userId')
  @ApiOperation({ summary: 'Update a participant' })
  @ApiParam({ name: 'sessionId', description: 'Session ID' })
  @ApiParam({ name: 'userId', description: 'User ID' })
  @ApiResponse({ status: 200, description: 'Participant updated successfully' })
  @ApiResponse({ status: 403, description: 'Insufficient permissions' })
  async updateParticipant(
    @Param('sessionId', ParseUUIDPipe) sessionId: string,
    @Param('userId') userId: string,
    @Body() dto: UpdateParticipantDto,
    @Req() req: any
  ) {
    const user = this.getUser(req);
    return this.ciService.updateParticipant(sessionId, userId, dto, user.userId);
  }

  @Delete('sessions/:sessionId/participants/:userId')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Remove a participant from a session' })
  @ApiParam({ name: 'sessionId', description: 'Session ID' })
  @ApiParam({ name: 'userId', description: 'User ID' })
  @ApiResponse({ status: 204, description: 'Participant removed successfully' })
  @ApiResponse({ status: 403, description: 'Insufficient permissions' })
  async removeParticipant(
    @Param('sessionId', ParseUUIDPipe) sessionId: string,
    @Param('userId') userId: string,
    @Req() req: any
  ) {
    const user = this.getUser(req);
    return this.ciService.removeParticipant(sessionId, userId, user.userId);
  }

  @Post('presence')
  @ApiOperation({ summary: 'Update participant presence' })
  @ApiResponse({ status: 200, description: 'Presence updated' })
  async updatePresence(@Body() dto: PresenceUpdateDto) {
    return this.ciService.updatePresence(dto.sessionId, dto);
  }

  @Post('cursor')
  @ApiOperation({ summary: 'Update cursor position' })
  @ApiResponse({ status: 200, description: 'Cursor position updated' })
  async updateCursor(@Body() dto: CursorPositionDto) {
    return this.ciService.updateCursorPosition(dto.sessionId, dto);
  }

  // ==================== ARTIFACT ENDPOINTS ====================

  @Post('sessions/:sessionId/artifacts')
  @ApiOperation({ summary: 'Create a new artifact' })
  @ApiParam({ name: 'sessionId', description: 'Session ID' })
  @ApiResponse({ status: 201, description: 'Artifact created successfully' })
  @ApiResponse({ status: 403, description: 'Insufficient permissions' })
  async createArtifact(
    @Param('sessionId', ParseUUIDPipe) sessionId: string,
    @Body() dto: CreateArtifactDto,
    @Req() req: any
  ) {
    const user = this.getUser(req);
    return this.ciService.createArtifact(sessionId, dto, user.userId, user.userName);
  }

  @Get('sessions/:sessionId/artifacts')
  @ApiOperation({ summary: 'List artifacts in a session' })
  @ApiParam({ name: 'sessionId', description: 'Session ID' })
  @ApiQuery({ name: 'type', required: false, enum: ['note', 'idea', 'decision', 'action_item', 'risk', 'assumption', 'question', 'vote', 'document', 'diagram', 'whiteboard', 'poll', 'survey'] })
  @ApiQuery({ name: 'status', required: false, enum: ['draft', 'active', 'resolved', 'archived'] })
  @ApiQuery({ name: 'createdBy', required: false })
  @ApiResponse({ status: 200, description: 'List of artifacts' })
  async listArtifacts(
    @Param('sessionId', ParseUUIDPipe) sessionId: string,
    @Query('type') type?: string,
    @Query('status') status?: string,
    @Query('createdBy') createdBy?: string,
  ) {
    return this.ciService.listArtifacts(sessionId, {
      type: type as any,
      status: status as any,
      createdBy,
    });
  }

  @Get('artifacts/:id')
  @ApiOperation({ summary: 'Get an artifact by ID' })
  @ApiParam({ name: 'id', description: 'Artifact ID' })
  @ApiResponse({ status: 200, description: 'Artifact details with versions, votes, comments' })
  @ApiResponse({ status: 404, description: 'Artifact not found' })
  async getArtifact(@Param('id', ParseUUIDPipe) id: string) {
    return this.ciService.getArtifact(id);
  }

  @Put('artifacts/:id')
  @ApiOperation({ summary: 'Update an artifact' })
  @ApiParam({ name: 'id', description: 'Artifact ID' })
  @ApiResponse({ status: 200, description: 'Artifact updated successfully' })
  @ApiResponse({ status: 409, description: 'Artifact locked by another user' })
  async updateArtifact(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateArtifactDto,
    @Req() req: any
  ) {
    const user = this.getUser(req);
    return this.ciService.updateArtifact(id, dto, user.userId, user.userName);
  }

  @Post('artifacts/:id/lock')
  @ApiOperation({ summary: 'Lock an artifact for editing' })
  @ApiParam({ name: 'id', description: 'Artifact ID' })
  @ApiResponse({ status: 200, description: 'Artifact locked successfully' })
  @ApiResponse({ status: 409, description: 'Artifact already locked' })
  async lockArtifact(@Param('id', ParseUUIDPipe) id: string, @Req() req: any) {
    const user = this.getUser(req);
    return this.ciService.lockArtifact(id, user.userId, user.userName);
  }

  @Post('artifacts/:id/unlock')
  @ApiOperation({ summary: 'Unlock an artifact' })
  @ApiParam({ name: 'id', description: 'Artifact ID' })
  @ApiResponse({ status: 200, description: 'Artifact unlocked successfully' })
  @ApiResponse({ status: 403, description: 'Only the locker can unlock' })
  async unlockArtifact(@Param('id', ParseUUIDPipe) id: string, @Req() req: any) {
    const user = this.getUser(req);
    return this.ciService.unlockArtifact(id, user.userId);
  }

  @Post('artifacts/:id/resolve')
  @ApiOperation({ summary: 'Resolve an artifact' })
  @ApiParam({ name: 'id', description: 'Artifact ID' })
  @ApiResponse({ status: 200, description: 'Artifact resolved successfully' })
  async resolveArtifact(@Param('id', ParseUUIDPipe) id: string, @Req() req: any) {
    const user = this.getUser(req);
    return this.ciService.resolveArtifact(id, user.userId, user.userName);
  }

  @Delete('artifacts/:id')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Delete an artifact' })
  @ApiParam({ name: 'id', description: 'Artifact ID' })
  @ApiResponse({ status: 204, description: 'Artifact deleted successfully' })
  @ApiResponse({ status: 403, description: 'Insufficient permissions' })
  async deleteArtifact(@Param('id', ParseUUIDPipe) id: string, @Req() req: any) {
    const user = this.getUser(req);
    return this.ciService.deleteArtifact(id, user.userId);
  }

  @Get('artifacts/:id/versions')
  @ApiOperation({ summary: 'Get artifact version history' })
  @ApiParam({ name: 'id', description: 'Artifact ID' })
  @ApiResponse({ status: 200, description: 'List of versions' })
  async getArtifactVersions(@Param('id', ParseUUIDPipe) id: string) {
    return this.ciService.getArtifactVersions(id);
  }

  @Post('artifacts/:id/restore/:version')
  @ApiOperation({ summary: 'Restore artifact to a previous version' })
  @ApiParam({ name: 'id', description: 'Artifact ID' })
  @ApiParam({ name: 'version', description: 'Version number' })
  @ApiResponse({ status: 200, description: 'Artifact restored successfully' })
  async restoreArtifactVersion(
    @Param('id', ParseUUIDPipe) id: string,
    @Param('version', ParseIntPipe) version: number,
    @Req() req: any
  ) {
    const user = this.getUser(req);
    return this.ciService.restoreArtifactVersion(id, version, user.userId, user.userName);
  }

  // ==================== VOTING ENDPOINTS ====================

  @Post('votes')
  @ApiOperation({ summary: 'Cast a vote' })
  @ApiResponse({ status: 201, description: 'Vote cast successfully' })
  @ApiResponse({ status: 403, description: 'Insufficient permissions' })
  async castVote(@Body() dto: VoteDto, @Req() req: any) {
    const user = this.getUser(req);
    return this.ciService.castVote(dto, user.userId, user.userName);
  }

  @Get('sessions/:sessionId/votes')
  @ApiOperation({ summary: 'Get votes for a session' })
  @ApiParam({ name: 'sessionId', description: 'Session ID' })
  @ApiQuery({ name: 'artifactId', required: false })
  @ApiResponse({ status: 200, description: 'List of votes' })
  async getVotes(
    @Param('sessionId', ParseUUIDPipe) sessionId: string,
    @Query('artifactId') artifactId?: string,
  ) {
    return this.ciService.getVotes(sessionId, artifactId);
  }

  @Get('sessions/:sessionId/votes/results')
  @ApiOperation({ summary: 'Get aggregated vote results' })
  @ApiParam({ name: 'sessionId', description: 'Session ID' })
  @ApiQuery({ name: 'artifactId', required: false })
  @ApiResponse({ status: 200, description: 'Vote results with counts and weights' })
  async getVoteResults(
    @Param('sessionId', ParseUUIDPipe) sessionId: string,
    @Query('artifactId') artifactId?: string,
  ) {
    return this.ciService.getVoteResults(sessionId, artifactId);
  }

  // ==================== COMMENTS ENDPOINTS ====================

  @Post('comments')
  @ApiOperation({ summary: 'Add a comment' })
  @ApiResponse({ status: 201, description: 'Comment added successfully' })
  @ApiResponse({ status: 403, description: 'Insufficient permissions' })
  async addComment(@Body() dto: CommentDto, @Req() req: any) {
    const user = this.getUser(req);
    return this.ciService.addComment(dto, user.userId, user.userName);
  }

  @Get('sessions/:sessionId/comments')
  @ApiOperation({ summary: 'Get comments for a session' })
  @ApiParam({ name: 'sessionId', description: 'Session ID' })
  @ApiQuery({ name: 'artifactId', required: false })
  @ApiResponse({ status: 200, description: 'List of comments' })
  async getComments(
    @Param('sessionId', ParseUUIDPipe) sessionId: string,
    @Query('artifactId') artifactId?: string,
  ) {
    return this.ciService.getComments(sessionId, artifactId);
  }

  @Post('comments/:commentId/reactions')
  @ApiOperation({ summary: 'Add a reaction to a comment' })
  @ApiParam({ name: 'commentId', description: 'Comment ID' })
  @ApiResponse({ status: 200, description: 'Reaction added' })
  async addReaction(
    @Param('commentId', ParseUUIDPipe) commentId: string,
    @Body() dto: Omit<ReactionDto, 'commentId'>,
    @Req() req: any
  ) {
    const user = this.getUser(req);
    return this.ciService.addReaction({ ...dto, commentId, userId: user.userId, userName: user.userName });
  }

  @Delete('comments/:commentId/reactions/:emoji')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Remove a reaction from a comment' })
  @ApiParam({ name: 'commentId', description: 'Comment ID' })
  @ApiParam({ name: 'emoji', description: 'Emoji to remove' })
  @ApiResponse({ status: 204, description: 'Reaction removed' })
  async removeReaction(
    @Param('commentId', ParseUUIDPipe) commentId: string,
    @Param('emoji') emoji: string,
    @Req() req: any
  ) {
    const user = this.getUser(req);
    return this.ciService.removeReaction(commentId, emoji, user.userId);
  }

  // ==================== AI INSIGHTS ENDPOINTS ====================

  @Post('ai-insights')
  @ApiOperation({ summary: 'Generate an AI insight' })
  @ApiResponse({ status: 201, description: 'AI insight generated' })
  async generateAIInsight(@Body() dto: AIInsightRequestDto) {
    return this.ciService.generateAIInsight(dto);
  }

  @Get('sessions/:sessionId/ai-insights')
  @ApiOperation({ summary: 'Get AI insights for a session' })
  @ApiParam({ name: 'sessionId', description: 'Session ID' })
  @ApiQuery({ name: 'type', required: false })
  @ApiResponse({ status: 200, description: 'List of AI insights' })
  async getAIInsights(
    @Param('sessionId', ParseUUIDPipe) sessionId: string,
    @Query('type') type?: string,
  ) {
    return this.ciService.getAIInsights(sessionId, type);
  }

  @Post('ai-insights/:insightId/acknowledge')
  @ApiOperation({ summary: 'Acknowledge an AI insight' })
  @ApiParam({ name: 'insightId', description: 'Insight ID' })
  @ApiResponse({ status: 200, description: 'Insight acknowledged' })
  async acknowledgeInsight(@Param('insightId', ParseUUIDPipe) insightId: string, @Req() req: any) {
    const user = this.getUser(req);
    return this.ciService.acknowledgeInsight(insightId, user.userId);
  }

  // ==================== EXPORT ENDPOINTS ====================

  @Post('sessions/:sessionId/export')
  @ApiOperation({ summary: 'Export session data' })
  @ApiParam({ name: 'sessionId', description: 'Session ID' })
  @ApiResponse({ status: 200, description: 'Export file content' })
  async exportSession(
    @Param('sessionId', ParseUUIDPipe) sessionId: string,
    @Body() dto: ExportSessionDto
  ) {
    return this.ciService.exportSession({ ...dto, sessionId });
  }
}