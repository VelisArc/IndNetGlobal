import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Post,
  Put,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import { CollaborationService } from './collaboration.service';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { Roles } from '../auth/decorators/roles.decorator';
import { Role } from '../auth/dto/login.dto';

@Controller('api/v1/private/collaboration')
@UseGuards(JwtAuthGuard, RolesGuard)
export class CollaborationController {
  constructor(private readonly service: CollaborationService) {}

  // ==================== WORKSPACES ====================
  @Post('workspaces')
  createWorkspace(@Req() req: any, @Body() body: any) {
    return this.service.createWorkspace(req.user.organization_id, req.user.id, body);
  }

  @Get('workspaces')
  getWorkspaces(@Req() req: any) {
    return this.service.getWorkspaces(req.user.organization_id, req.user.id);
  }

  @Get('workspaces/:id')
  getWorkspace(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.service.getWorkspace(req.user.organization_id, id, req.user.id);
  }

  @Post('workspaces/:id/members')
  addMember(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: { user_id: string },
  ) {
    return this.service.addMember(
      req.user.organization_id,
      id,
      req.user.id,
      body.user_id,
    );
  }

  // ==================== THREADS ====================
  @Post('workspaces/:workspaceId/threads')
  createThread(
    @Req() req: any,
    @Param('workspaceId', ParseUUIDPipe) workspaceId: string,
    @Body() body: any,
  ) {
    return this.service.createThread(
      req.user.organization_id,
      req.user.id,
      workspaceId,
      body,
    );
  }

  @Get('workspaces/:workspaceId/threads')
  getThreads(
    @Req() req: any,
    @Param('workspaceId', ParseUUIDPipe) workspaceId: string,
  ) {
    return this.service.getThreads(
      req.user.organization_id,
      workspaceId,
      req.user.id,
    );
  }

  @Get('threads')
  listThreads(@Req() req: any, @Query('limit') limit?: string) {
    return this.service.listThreads(
      req.user.organization_id,
      req.user.id,
      limit ? Number(limit) : 50,
    );
  }

  @Get('threads/:id')
  getThread(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.service.getThread(req.user.organization_id, id, req.user.id);
  }

  // ==================== MESSAGES ====================
  @Post('threads/:threadId/messages')
  sendMessage(
    @Req() req: any,
    @Param('threadId', ParseUUIDPipe) threadId: string,
    @Body() body: any,
  ) {
    return this.service.sendMessage(
      req.user.organization_id,
      threadId,
      req.user.id,
      body,
    );
  }

  @Get('threads/:threadId/messages')
  getMessages(
    @Req() req: any,
    @Param('threadId', ParseUUIDPipe) threadId: string,
  ) {
    return this.service.getMessages(
      req.user.organization_id,
      threadId,
      req.user.id,
    );
  }

  // ==================== ANALYTICS ====================
  @Get('analytics')
  getAnalytics(@Req() req: any) {
    return this.service.getCollaborationAnalytics(req.user.organization_id);
  }
}