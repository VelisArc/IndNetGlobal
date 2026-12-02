import { Controller, Get, Post, Body, Query } from '@nestjs/common';
import { RealtimeCollaborationService } from '../services/realtime-collaboration.service';

@Controller('api/v1/private/realtime-collaboration')
export class RealtimeCollaborationController {
  constructor(private readonly service: RealtimeCollaborationService) {}

  @Get('sessions')
  async listSessions(@Query('orgId') orgId: string) {
    return this.service.listSessions(orgId);
  }

  @Post('sessions')
  async createSession(@Query('orgId') orgId: string, @Body() body: any) {
    return this.service.createSession(orgId, body);
  }

  @Post('presence')
  async updatePresence(@Body() body: { userId: string; sessionId?: string; status?: string }) {
    return this.service.updatePresence(body.userId, {
      sessionId: body.sessionId ?? '',
      status: (body.status as any) ?? 'online',
    });
  }
}