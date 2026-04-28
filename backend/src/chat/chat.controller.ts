import { Controller, Get, Post, Param, Body, UseGuards } from '@nestjs/common';
import { ChatService } from './chat.service.js';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard.js';
import { CurrentUser } from '../common/auth/current-user.decorator.js';
import type { AuthUser } from '../common/auth/auth-user.interface.js';
import { CreateConversationDto, CreateMessageDto } from './dto/chat.dto.js';

@Controller('api/v1/chat')
@UseGuards(JwtAuthGuard)
export class ChatController {
  constructor(private readonly chatService: ChatService) {}

  @Get('conversations')
  async getConversations() { return this.chatService.findAllConversations(); }

  @Get('conversations/:id')
  async getConversation(@Param('id') id: string) { return this.chatService.findConversationById(id); }

  @Post('conversations')
  async createConversation(@Body() body: CreateConversationDto) { return this.chatService.createConversation(body); }

  @Get('conversations/:id/messages')
  async getMessages(@Param('id') id: string) { return this.chatService.findMessagesByConversation(id); }

  @Post('messages')
  async sendMessage(@CurrentUser() user: AuthUser, @Body() body: CreateMessageDto) {
    return this.chatService.createMessage({
      ...body,
      sender_id: user.id,
      sender_name: user.name,
      message_type: body.message_type || 'text',
    });
  }

  @Get('messages')
  async getAllMessages() { return this.chatService.findAllMessages(); }
}
