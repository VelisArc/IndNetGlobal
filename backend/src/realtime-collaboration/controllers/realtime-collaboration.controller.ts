import { Controller, Get, Post, Body, Query } from '@nestjs/common';
import { RealtimeCollaborationService } from '../services/realtime-collaboration.service';

@Controller('api/v1/private/realtime-collaboration')
export class RealtimeCollaborationController {
  constructor(private readonly service: RealtimeCollaborationService) {}

  @Get('sessions')
  async listSessions(@Query('orgId') orgId: string) {
    return this.service.getSessions({}, orgId);
  }

  @Post('sessions')
  async createSession(@Query('orgId') orgId: string, @Body() body: any) {
    return this.service.createSession(body, orgId, body?.userId ?? 'system');
  }

  @Post('presence')
  async updatePresence(
    @Body()
    body: {
      userId: string;
      sessionId?: string;
      participantId?: string;
      organizationId?: string;
      status?: string;
      presence?: any;
    },
  ) {
    return this.service.updatePresence(
      body.sessionId ?? '',
      body.participantId ?? body.userId,
      body.presence ?? {},
      body.organizationId ?? '',
      body.userId,
    );
  }
}