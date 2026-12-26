import { Body, Controller, Delete, Get, Param, ParseUUIDPipe, Query, Req, UseGuards, Put, Post } from '@nestjs/common';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { ChatAccessGuard } from './chat-access.guard';
import { ChatDraftService } from './chat-draft.service';

@Controller('api/v1/private/chat/conversations')
@UseGuards(JwtAuthGuard, ChatAccessGuard)
export class ChatDraftController {
  constructor(private readonly drafts: ChatDraftService) {}
  @Get(':id/draft')
  get(@Param('id', ParseUUIDPipe) id: string, @Req() req: any) {
    return this.drafts.get(id, req.user.id);
  }
  @Put(':id/draft')
  save(@Param('id', ParseUUIDPipe) id: string, @Req() req: any, @Body() body: { content: string; revision: number; draft_id?: string; request_id?: string; attachments?: unknown }) {
    return this.drafts.save(id, req.user.id, body?.content, body?.revision, body?.draft_id, body?.request_id, body?.attachments);
  }
  @Post(':id/draft/send')
  send(@Param('id', ParseUUIDPipe) id: string, @Req() req: any, @Body() body: { draft_id: string; revision: number; request_id: string }) {
    return this.drafts.send(id, req.user.id, body?.draft_id, body?.revision, body?.request_id);
  }
  @Delete(':id/draft')
  remove(@Param('id', ParseUUIDPipe) id: string, @Req() req: any, @Query('revision') revision: string, @Query('draft_id') draftId: string) {
    return this.drafts.remove(id, req.user.id, Number(revision), draftId);
  }
}
