import {
  CanActivate,
  ExecutionContext,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { ChatService } from './chat.service';

/**
 * Centralised access control for chat HTTP routes.
 *
 * Any route containing a conversation id (directly or through a message id)
 * requires the authenticated user to be an active participant of that
 * conversation. Message-scoped routes resolve the message's conversation
 * first, so message ids cannot be used to cross tenant boundaries.
 */
@Injectable()
export class ChatAccessGuard implements CanActivate {
  constructor(private readonly chatService: ChatService) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest();
    const user = request.user;
    if (!user?.id) return false;

    const params = request.params || {};
    const url: string = request.originalUrl || request.url || '';

    if (params.conversationId) {
      await this.chatService.assertParticipant(params.conversationId, user.id);
    }

    if (params.messageId) {
      const message = await this.chatService.getMessageForUser(
        params.messageId,
        user.id,
      );
      if (params.id && message.conversation_id !== params.id) {
        throw new NotFoundException('Message not found');
      }
    } else if (params.id) {
      if (url.includes('/conversations/')) {
        await this.chatService.assertParticipant(params.id, user.id);
      } else if (url.includes('/messages/')) {
        await this.chatService.getMessageForUser(params.id, user.id);
      }
    }

    return true;
  }
}
