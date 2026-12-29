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
  Res,
  UseGuards,
  ParseUUIDPipe,
  ParseIntPipe,
  BadRequestException,
  NotFoundException,
  HttpCode,
  HttpStatus,
  UseInterceptors,
  UploadedFile,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { diskStorage } from 'multer';
import { basename, extname, isAbsolute, join } from 'path';
import { existsSync, mkdirSync } from 'fs';
import { v4 as uuidv4 } from 'uuid';
import { ChatService } from './chat.service';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { ChatAccessGuard } from './chat-access.guard';
import { FeatureFlagGuard } from '../platform-flags/feature-flag.guard';
import { RequiresFeatureFlag } from '../platform-flags/feature-flag.decorator';
import { appConfig } from '../config/app.config';
import {
  DOCUMENT_EXTENSIONS,
  attachmentContentDisposition,
  decodeUploadFilename,
  removeFileQuietly,
  validateUploadedFile,
} from '../utils/upload-validation.util';
import {
  parsePagination,
  requireNumber,
  requireString,
  requireUuid,
} from '../utils/validation.util';

const CHAT_UPLOAD_DIR = isAbsolute(appConfig.uploadDir)
  ? join(appConfig.uploadDir, 'chat')
  : join(process.cwd(), appConfig.uploadDir, 'chat');

const CHAT_UPLOAD_MAX_BYTES = parseInt(
  appConfig.uploadMaxSize || process.env.MAX_FILE_SIZE || '10485760',
  10,
);

@Controller('api/v1/private/chat')
@UseGuards(JwtAuthGuard, ChatAccessGuard)
export class ChatController {
  constructor(private readonly chatService: ChatService) {}

  // ============================================================
  // Conversation Endpoints
  // ============================================================

  @Get('conversations')
  async getConversations(
    @Req() req: { user: { id: string } },
    @Query('type') type?: string,
    @Query('archived') archived?: string,
    @Query('page') page?: string,
    @Query('limit') limit?: string,
  ) {
    const window = parsePagination({ page, limit }, { defaultLimit: 100, maxLimit: 100 });
    return this.chatService.getUserConversations(req.user.id, type, archived === 'true', window.page, window.limit);
  }

  @Get('conversations/:id')
  async getConversation(
    @Param('id', ParseUUIDPipe) id: string,
    @Req() req: any,
  ) {
    return this.chatService.getConversation(id, req.user.id);
  }

  @Post('conversations')
  async createConversation(@Body() body: any, @Req() req: any) {
    return this.chatService.createConversation({
      ...body,
      organizationId: req.user.organization_id,
      participantIds: Array.isArray(body.participantIds)
        ? body.participantIds
        : [],
      createdBy: req.user.id,
    });
  }

  @Post('conversations/:id/participants')
  async addParticipants(
    @Param('id', ParseUUIDPipe) conversationId: string,
    @Body() body: { userIds: string[] },
    @Req() req: any,
  ) {
    await this.chatService.addParticipants(
      conversationId,
      body.userIds || [],
      req.user.id,
    );
    return { message: 'Participants added successfully' };
  }

  @Delete('conversations/:id/participants/:userId')
  async removeParticipant(
    @Param('id', ParseUUIDPipe) conversationId: string,
    @Param('userId', ParseUUIDPipe) userId: string,
    @Req() req: any,
  ) {
    await this.chatService.removeParticipant(
      conversationId,
      userId,
      req.user.id,
    );
    return { message: 'Participant removed successfully' };
  }

  // ============================================================
  // Message Endpoints
  // ============================================================

  @Get('conversations/:id/messages')
  async getMessages(
    @Param('id', ParseUUIDPipe) id: string,
    @Query('page') page?: string,
    @Query('limit') limit?: string,
    @Req() req?: any,
  ) {
    const paging = parsePagination(
      { page, limit },
      { defaultLimit: 50, maxLimit: 100 },
    );
    return this.chatService.getMessages(
      id,
      paging.page,
      paging.limit,
      req?.user?.id,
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
      clientRequestId: body.client_request_id,
    });
  }

  @Put('messages/:id')
  async editMessage(
    @Param('id', ParseUUIDPipe) messageId: string,
    @Body() body: any,
    @Req() req: any,
  ) {
    return this.chatService.editMessage(messageId, body.content, req.user.id);
  }

  @Delete('messages/:id')
  async deleteMessage(
    @Param('id', ParseUUIDPipe) messageId: string,
    @Req() req: any,
  ) {
    await this.chatService.deleteMessage(messageId, req.user.id);
    return { message: 'Message deleted' };
  }

  @Post('conversations/:id/messages/read')
  @HttpCode(HttpStatus.OK)
  async markMessagesAsRead(
    @Param('id', ParseUUIDPipe) conversationId: string,
    @Req() req: any,
    @Body() body: { message_id?: string },
  ) {
    await this.chatService.markMessagesAsRead(conversationId, req.user.id, body?.message_id);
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
  async getNotifications(
    @Req() req: any,
    @Query('unread') unreadOnly?: string,
  ) {
    return this.chatService.getUserNotifications(
      req.user.id,
      unreadOnly === 'true' || unreadOnly === '1',
    );
  }

  @Post('notifications/:id/read')
  @HttpCode(HttpStatus.OK)
  async markNotificationRead(
    @Param('id', ParseUUIDPipe) id: string,
    @Req() req: any,
  ) {
    await this.chatService.markAsRead(id, req.user.id);
    return { message: 'Notification marked as read' };
  }

  @Post('notifications/read-all')
  @HttpCode(HttpStatus.OK)
  async markAllRead(@Req() req: any) {
    await this.chatService.markAllAsRead(req.user.id);
    return { message: 'All notifications marked as read' };
  }

  // ============================================================
  // Direct Messages
  // ============================================================

  @Post('dm/:userId')
  @UseGuards(FeatureFlagGuard)
  @RequiresFeatureFlag('chat_direct_messaging')
  async getOrCreateDM(
    @Param('userId', ParseUUIDPipe) userId: string,
    @Req() req: any,
  ) {
    return this.chatService.getOrCreateDM(req.user.id, userId);
  }

  // ============================================================
  // Trust & Safety: user-submitted reports
  // ============================================================

  @Post('conversations/:id/report')
  async reportConversation(
    @Param('id', ParseUUIDPipe) conversationId: string,
    @Body()
    body: { reason: string; details?: string; message_id?: string },
    @Req() req: any,
  ) {
    if (body?.message_id) requireUuid(body.message_id, 'message_id');
    return this.chatService.createChatReport(conversationId, req.user.id, {
      reason: body?.reason,
      details: body?.details,
      message_id: body?.message_id,
    });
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
  @HttpCode(HttpStatus.OK)
  async setTyping(
    @Param('id', ParseUUIDPipe) conversationId: string,
    @Req() req: any,
  ) {
    return this.chatService.setTyping(conversationId, req.user.id);
  }

  @Get('conversations/:id/typing')
  async getTyping(
    @Param('id', ParseUUIDPipe) conversationId: string,
    @Req() req: any,
  ) {
    return this.chatService.getTypingParticipants(conversationId, req.user.id);
  }

  // ============================================================
  // File Upload Attachments
  // ============================================================

  /**
   * Stores one chat attachment on disk and returns the metadata that the
   * message endpoint accepts in `attachments`. Files are validated by magic
   * bytes, never trusted by extension alone.
   */
  @Post('upload')
  @UseInterceptors(
    FileInterceptor('file', {
      storage: diskStorage({
        destination: (_req: any, _file: any, cb: any) => {
          if (!existsSync(CHAT_UPLOAD_DIR)) {
            mkdirSync(CHAT_UPLOAD_DIR, { recursive: true });
          }
          cb(null, CHAT_UPLOAD_DIR);
        },
        filename: (_req: any, file: any, cb: any) => {
          cb(
            null,
            `${uuidv4()}${extname(decodeUploadFilename(file.originalname))}`,
          );
        },
      }),
      limits: { fileSize: CHAT_UPLOAD_MAX_BYTES },
      fileFilter: (_req: any, file: any, cb: any) => {
        const allowed = appConfig.uploadAllowedMimeTypes.map((mime) =>
          mime.trim(),
        );
        if (!allowed.includes(file.mimetype)) {
          return cb(
            new BadRequestException(`Unsupported file type: ${file.mimetype}`),
            false,
          );
        }
        cb(null, true);
      },
    }),
  )
  async uploadAttachment(@UploadedFile() file: any, @Req() req: any) {
    if (!file) {
      throw new BadRequestException('No file uploaded');
    }
    try {
      await validateUploadedFile(file, {
        allowedExtensions: DOCUMENT_EXTENSIONS,
        maxBytes: CHAT_UPLOAD_MAX_BYTES,
      });
      return await this.chatService.registerUpload(req.user.id, {
        file_name: decodeUploadFilename(file.originalname).slice(0, 255) || 'attachment',
        file_url: `/uploads/chat/${file.filename}`,
        file_size: file.size,
        mime_type: file.mimetype,
      });
    } catch (error) {
      await removeFileQuietly(file.path);
      throw error;
    }
  }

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
    @Req() req: any,
  ) {
    const attachment = {
      file_name: requireString(body.file_name, 'file_name', {
        required: true,
        max: 255,
      }),
      file_url: requireString(body.file_url, 'file_url', {
        required: true,
        max: 2000,
      }),
      file_size: requireNumber(body.file_size, 'file_size', { min: 0 }),
      mime_type: requireString(body.mime_type, 'mime_type', { max: 150 }),
    };
    return this.chatService.addAttachment(messageId, attachment, req.user.id);
  }

  @Get('messages/:id/attachments')
  async getAttachments(
    @Param('id', ParseUUIDPipe) messageId: string,
    @Req() req: any,
  ) {
    return this.chatService.getAttachments(messageId, req.user.id);
  }

  /**
   * Download one attachment with its original (possibly non-ASCII) filename.
   * Cross-origin `download` attributes are ignored by browsers, so the client
   * fetches this endpoint as a blob and saves it locally instead.
   */
  @Get('messages/:id/attachments/:index/download')
  async downloadAttachment(
    @Param('id', ParseUUIDPipe) messageId: string,
    @Param('index', ParseIntPipe) index: number,
    @Req() req: any,
    @Res() res: any,
  ) {
    const message = await this.chatService.getMessageForUser(
      messageId,
      req.user.id,
    );
    let attachments: any[] = [];
    if (Array.isArray(message.attachments)) {
      attachments = message.attachments;
    } else if (typeof message.attachments === 'string') {
      try {
        const parsed = JSON.parse(message.attachments);
        attachments = Array.isArray(parsed) ? parsed : [];
      } catch {
        attachments = [];
      }
    }
    const attachment = attachments[index];
    if (!attachment || typeof attachment !== 'object') {
      throw new NotFoundException('Attachment not found');
    }
    const fileUrl = String(attachment.file_url || attachment.url || '');
    if (!/^\/uploads\/chat\/[A-Za-z0-9._-]+$/.test(fileUrl)) {
      throw new BadRequestException('Attachment reference is invalid');
    }
    const physicalPath = join(CHAT_UPLOAD_DIR, basename(fileUrl));
    if (!existsSync(physicalPath)) {
      throw new NotFoundException('Attachment file is no longer available');
    }
    res.setHeader(
      'Content-Type',
      String(
        attachment.mime_type ||
          attachment.mimetype ||
          'application/octet-stream',
      ),
    );
    res.setHeader(
      'Content-Disposition',
      attachmentContentDisposition(attachment.file_name || attachment.name),
    );
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.sendFile(physicalPath);
  }

  // ============================================================
  // Mentions
  // ============================================================

  @Post('conversations/:id/mentions')
  async addMentions(
    @Param('id', ParseUUIDPipe) conversationId: string,
    @Body() body: { message_id: string; user_ids: string[] },
    @Req() req: any,
  ) {
    if (!Array.isArray(body?.user_ids)) {
      throw new BadRequestException('user_ids must be an array');
    }
    const messageId = body?.message_id;
    requireUuid(messageId, 'message_id');
    return this.chatService.addMentions(
      conversationId,
      messageId,
      body.user_ids,
      req.user.id,
    );
  }

  @Get('mentions/me')
  async getMyMentions(@Req() req: any, @Query('unread') unreadOnly?: string) {
    return this.chatService.getMyMentions(
      req.user.id,
      unreadOnly === 'true' || unreadOnly === '1',
    );
  }

  // ============================================================
  // Read Receipts
  // ============================================================

  @Get('messages/:id/read-receipts')
  async getReadReceipts(
    @Param('id', ParseUUIDPipe) messageId: string,
    @Req() req: any,
  ) {
    return this.chatService.getReadReceipts(messageId, req.user.id);
  }

  @Get('conversations/:id/read-status')
  async getConversationReadStatus(
    @Param('id', ParseUUIDPipe) conversationId: string,
    @Req() req: any,
  ) {
    return this.chatService.getConversationReadStatus(
      conversationId,
      req.user.id,
    );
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
    return this.chatService.searchMessages(req.user.id, query, conversationId);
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
    @Req() req?: any,
  ) {
    return this.chatService.updateConversation(id, body, req?.user?.id);
  }

  @Post('conversations/:id/archive')
  async archiveConversation(
    @Param('id', ParseUUIDPipe) id: string,
    @Req() req: any,
  ) {
    return this.chatService.archiveConversation(id, req.user.id);
  }

  @Post('conversations/:id/unarchive')
  async unarchiveConversation(
    @Param('id', ParseUUIDPipe) id: string,
    @Req() req: any,
  ) {
    return this.chatService.unarchiveConversation(id, req.user.id);
  }

  @Post('conversations/:id/pin')
  async pinConversation(
    @Param('id', ParseUUIDPipe) id: string,
    @Req() req: any,
  ) {
    return this.chatService.pinConversation(id, req.user.id);
  }

  @Delete('conversations/:id/pin')
  async unpinConversation(@Param('id', ParseUUIDPipe) id: string, @Req() req: any) {
    return this.chatService.unpinConversation(id, req.user.id);
  }

  @Post('conversations/:id/mute')
  async muteConversation(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: { duration_minutes?: number },
    @Req() req: any,
  ) {
    return this.chatService.muteConversation(
      id,
      body.duration_minutes || 0,
      req.user.id,
    );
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
  @HttpCode(HttpStatus.OK)
  async bulkMarkRead(@Body() body: { ids: string[] }, @Req() req: any) {
    return this.chatService.bulkMarkNotificationsRead(req.user.id, body.ids);
  }

  @Delete('notifications/:id')
  async deleteNotification(
    @Param('id', ParseUUIDPipe) id: string,
    @Req() req: any,
  ) {
    return this.chatService.deleteNotification(id, req.user.id);
  }

  @Get('notifications/preferences')
  async getNotificationPreferences(@Req() req: any) {
    return this.chatService.getNotificationPreferences(req.user.id);
  }

  @Put('notifications/preferences')
  async updateNotificationPreferences(@Req() req: any, @Body() body: any) {
    if (!body || typeof body !== 'object' || Object.keys(body).length === 0) {
      throw new BadRequestException(
        'At least one preference field is required',
      );
    }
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
    @Req() req: any,
  ) {
    return this.chatService.unpinMessage(
      conversationId,
      messageId,
      req.user.id,
    );
  }

  @Get('conversations/:id/pinned-messages')
  async getPinnedMessages(
    @Param('id', ParseUUIDPipe) conversationId: string,
    @Req() req: any,
  ) {
    return this.chatService.getPinnedMessages(conversationId, req.user.id);
  }
}
