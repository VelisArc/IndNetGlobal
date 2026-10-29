import {
  BadRequestException,
  CanActivate,
  ExecutionContext,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { ChatService } from './chat.service';

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Guards run before parameter pipes, so an id like `null` or `abc` would reach
 * the repositories first and surface as a Postgres `invalid input syntax for
 * type uuid` 500. Reject it here as a 400 instead.
 */
function requireUuid(value: unknown, field: string): string {
  if (typeof value !== 'string' || !UUID_PATTERN.test(value)) {
    throw new BadRequestException(`${field} must be a valid UUID`);
  }
  return value;
}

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
      await this.chatService.assertParticipant(
        requireUuid(params.conversationId, 'conversation id'),
        user.id,
      );
    }

    if (params.messageId) {
      const message = await this.chatService.getMessageForUser(
        requireUuid(params.messageId, 'message id'),
        user.id,
      );
      if (
        params.id &&
        message.conversation_id !== requireUuid(params.id, 'conversation id')
      ) {
        throw new NotFoundException('Message not found');
      }
    } else if (params.id) {
      if (url.includes('/conversations/')) {
        await this.chatService.assertParticipant(
          requireUuid(params.id, 'conversation id'),
          user.id,
        );
      } else if (url.includes('/messages/')) {
        await this.chatService.getMessageForUser(
          requireUuid(params.id, 'message id'),
          user.id,
        );
      }
    }

    return true;
  }
}
