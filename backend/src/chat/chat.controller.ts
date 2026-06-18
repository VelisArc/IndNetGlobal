import {
  Controller,
  Get,
  Post,
  Put,
  Delete,
  Param,
  Query,
  Body,
  Req,
  UseGuards,
  ParseUUIDPipe,
} from '@nestjs/common';
import { ChatService } from './chat.service';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';

@Controller('api/v1/private/chat')
@UseGuards(JwtAuthGuard)
export class ChatController {
  constructor(private readonly chatService: ChatService) {}

  // ============================================================
  // Conversation Endpoints
  // ============================================================

  @Get('conversations')
  async getConversations(@Req() req: any, @Query('type') type?: string) {
    return this.chatService.getUserConversations(req.user.id, type);
  }

  @Get('conversations/:id')
  async getConversation(@Param('id', ParseUUIDPipe) id: string) {
    return this.chatService.getConversation(id);
  }

  @Post('conversations')
  async createConversation(@Body() body: any, @Req() req: any) {
    return this.chatService.createConversation({
      ...body,
      createdBy: req.user.id,
    });
  }

  @Post('conversations/:id/participants')
  async addParticipants(
    @Param('id', ParseUUIDPipe) conversationId: string,
    @Body() body: { userIds: string[] },
  ) {
    await this.chatService.addParticipants(conversationId, body.userIds);
    return { message: 'Participants added successfully' };
  }

  @Delete('conversations/:id/participants/:userId')
  async removeParticipant(
    @Param('id', ParseUUIDPipe) conversationId: string,
    @Param('userId', ParseUUIDPipe) userId: string,
  ) {
    await this.chatService.removeParticipant(conversationId, userId);
    return { message: 'Participant removed successfully' };
  }

  // ============================================================
  // Message Endpoints
  // ============================================================

  @Get('conversations/:id/messages')
  async getMessages(
    @Param('id', ParseUUIDPipe) id: string,
    @Query('page') page = '1',
    @Query('limit') limit = '50',
  ) {
    return this.chatService.getMessages(
      id,
      parseInt(page, 10),
      parseInt(limit, 10),
    );
  }

  @Post('conversations/:id/messages')
  async sendMessage(
    @Param('id', ParseUUIDPipe) conversationId: string,
    @Body() body: any,
    @Req() req: any,
  ) {
    return this.chatService.sendMessage({
      conversationId,
      senderId: req.user.id,
      content: body.content,
      messageType: body.message_type,
      attachments: body.attachments,
    });
  }

  @Put('messages/:id')
  async editMessage(
    @Param('id', ParseUUIDPipe) messageId: string,
    @Body() body: any,
  ) {
    return this.chatService.editMessage(messageId, body.content);
  }

  @Delete('messages/:id')
  async deleteMessage(@Param('id', ParseUUIDPipe) messageId: string) {
    await this.chatService.deleteMessage(messageId);
    return { message: 'Message deleted' };
  }

  @Post('conversations/:id/messages/read')
  async markMessagesAsRead(
    @Param('id', ParseUUIDPipe) conversationId: string,
    @Req() req: any,
  ) {
    await this.chatService.markMessagesAsRead(conversationId, req.user.id);
    return { message: 'Messages marked as read' };
  }

  // ============================================================
  // Unread Count
  // ============================================================

  @Get('unread')
  async getUnreadCount(@Req() req: any) {
    return this.chatService.getUnreadCount(req.user.id);
  }

  // ============================================================
  // Notification Endpoints
  // ============================================================

  @Get('notifications')
  async getNotifications(@Req() req: any, @Query('unread') unreadOnly = false) {
    return this.chatService.getUserNotifications(req.user.id, unreadOnly);
  }

  @Post('notifications/:id/read')
  async markNotificationRead(@Param('id', ParseUUIDPipe) id: string) {
    await this.chatService.markAsRead(id);
    return { message: 'Notification marked as read' };
  }

  @Post('notifications/read-all')
  async markAllRead(@Req() req: any) {
    await this.chatService.markAllAsRead(req.user.id);
    return { message: 'All notifications marked as read' };
  }

  // ============================================================
  // Direct Messages
  // ============================================================

  @Post('dm/:userId')
  async getOrCreateDM(
    @Param('userId', ParseUUIDPipe) userId: string,
    @Req() req: any,
  ) {
    return this.chatService.getOrCreateDM(req.user.id, userId);
  }

  // ============================================================
  // Reactions
  // ============================================================

  @Post('messages/:id/reactions')
  async addReaction(
    @Param('id', ParseUUIDPipe) messageId: string,
    @Body() body: { emoji: string },
    @Req() req: any,
  ) {
    return this.chatService.addReaction(messageId, req.user.id, body.emoji);
  }

  @Delete('messages/:id/reactions/:emoji')
  async removeReaction(
    @Param('id', ParseUUIDPipe) messageId: string,
    @Param('emoji') emoji: string,
    @Req() req: any,
  ) {
    return this.chatService.removeReaction(messageId, req.user.id, emoji);
  }

  // ============================================================
  // Typing Indicators
  // ============================================================

  @Post('conversations/:id/typing')
  async setTyping(
    @Param('id', ParseUUIDPipe) conversationId: string,
    @Req() req: any,
  ) {
    return this.chatService.setTyping(conversationId, req.user.id);
  }

  @Get('conversations/:id/typing')
  async getTyping(@Param('id', ParseUUIDPipe) conversationId: string) {
    return this.chatService.getTypingParticipants(conversationId);
  }

  // ============================================================
  // File Upload Attachments
  // ============================================================

  @Post('messages/:id/attachments')
  async addAttachment(
    @Param('id', ParseUUIDPipe) messageId: string,
    @Body()
    body: {
      file_name: string;
      file_url: string;
      file_size?: number;
      mime_type?: string;
    },
  ) {
    return this.chatService.addAttachment(messageId, body);
  }

  @Get('messages/:id/attachments')
  async getAttachments(@Param('id', ParseUUIDPipe) messageId: string) {
    return this.chatService.getAttachments(messageId);
  }

  // ============================================================
  // Mentions
  // ============================================================

  @Post('conversations/:id/mentions')
  async addMentions(
    @Param('id', ParseUUIDPipe) conversationId: string,
    @Body() body: { message_id: string; user_ids: string[] },
  ) {
    return this.chatService.addMentions(
      conversationId,
      body.message_id,
      body.user_ids,
    );
  }

  @Get('mentions/me')
  async getMyMentions(@Req() req: any, @Query('unread') unreadOnly = false) {
    return this.chatService.getMyMentions(req.user.id, unreadOnly);
  }

  // ============================================================
  // Read Receipts
  // ============================================================

  @Get('messages/:id/read-receipts')
  async getReadReceipts(@Param('id', ParseUUIDPipe) messageId: string) {
    return this.chatService.getReadReceipts(messageId);
  }

  @Get('conversations/:id/read-status')
  async getConversationReadStatus(
    @Param('id', ParseUUIDPipe) conversationId: string,
  ) {
    return this.chatService.getConversationReadStatus(conversationId);
  }

  // ============================================================
  // Message Search
  // ============================================================

  @Get('search/messages')
  async searchMessages(
    @Req() req: any,
    @Query('q') query: string,
    @Query('conversationId') conversationId?: string,
  ) {
    return this.chatService.searchMessages(
      req.user.organization_id,
      query,
      conversationId,
    );
  }

  // ============================================================
  // Group Management
  // ============================================================

  @Put('conversations/:id')
  async updateConversation(
    @Param('id', ParseUUIDPipe) id: string,
    @Body()
    body: {
      name?: string;
      description?: string;
      avatar_url?: string;
      settings?: any;
    },
  ) {
    return this.chatService.updateConversation(id, body);
  }

  @Post('conversations/:id/archive')
  async archiveConversation(@Param('id', ParseUUIDPipe) id: string) {
    return this.chatService.archiveConversation(id);
  }

  @Post('conversations/:id/unarchive')
  async unarchiveConversation(@Param('id', ParseUUIDPipe) id: string) {
    return this.chatService.unarchiveConversation(id);
  }

  @Post('conversations/:id/pin')
  async pinConversation(@Param('id', ParseUUIDPipe) id: string) {
    return this.chatService.pinConversation(id);
  }

  @Post('conversations/:id/mute')
  async muteConversation(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: { duration_minutes?: number },
  ) {
    return this.chatService.muteConversation(id, body.duration_minutes || 0);
  }

  @Post('conversations/:id/leave')
  async leaveConversation(
    @Param('id', ParseUUIDPipe) id: string,
    @Req() req: any,
  ) {
    return this.chatService.leaveConversation(id, req.user.id);
  }

  // ============================================================
  // Notifications Subsystem Extensions
  // ============================================================

  @Post('notifications/bulk-read')
  async bulkMarkRead(@Body() body: { ids: string[] }, @Req() req: any) {
    return this.chatService.bulkMarkNotificationsRead(req.user.id, body.ids);
  }

  @Delete('notifications/:id')
  async deleteNotification(@Param('id', ParseUUIDPipe) id: string) {
    return this.chatService.deleteNotification(id);
  }

  @Get('notifications/preferences')
  async getNotificationPreferences(@Req() req: any) {
    return this.chatService.getNotificationPreferences(req.user.id);
  }

  @Put('notifications/preferences')
  async updateNotificationPreferences(@Req() req: any, @Body() body: any) {
    return this.chatService.updateNotificationPreferences(req.user.id, body);
  }

  // ============================================================
  // Pinned Messages
  // ============================================================

  @Post('conversations/:id/pinned-messages')
  async pinMessage(
    @Param('id', ParseUUIDPipe) conversationId: string,
    @Body() body: { message_id: string },
    @Req() req: any,
  ) {
    return this.chatService.pinMessage(
      conversationId,
      body.message_id,
      req.user.id,
    );
  }

  @Delete('conversations/:id/pinned-messages/:messageId')
  async unpinMessage(
    @Param('id', ParseUUIDPipe) conversationId: string,
    @Param('messageId', ParseUUIDPipe) messageId: string,
  ) {
    return this.chatService.unpinMessage(conversationId, messageId);
  }

  @Get('conversations/:id/pinned-messages')
  async getPinnedMessages(@Param('id', ParseUUIDPipe) conversationId: string) {
    return this.chatService.getPinnedMessages(conversationId);
  }
}
