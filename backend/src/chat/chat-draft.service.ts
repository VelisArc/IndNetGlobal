import { BadRequestException, ConflictException, Injectable } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { DataSource, EntityManager } from 'typeorm';
import { ConversationParticipant } from './entities';
import { ChatMessageDraft } from './entities/chat-draft.entity';
import { requireUuid } from '../utils/validation.util';
import { resolveChatAttachments } from './chat-attachment';
import { ChatService } from './chat.service';
import { Message } from './entities';

@Injectable()
export class ChatDraftService {
  constructor(private readonly db: DataSource, private readonly chat: ChatService) {}

  private async member(manager: EntityManager, conversationId: string, userId: string, lock: boolean) {
    const query = manager.getRepository(ConversationParticipant).createQueryBuilder('p')
      .where('p.conversation_id = :conversationId AND p.user_id = :userId AND p.is_active = :active',
        { conversationId, userId, active: true });
    if (lock && this.db.options.type === 'postgres') query.setLock('pessimistic_write');
    if (!(await query.getOne())) throw new ConflictException('Conversation membership is no longer active');
  }

  async get(conversationId: string, userId: string) {
    return this.db.transaction(async manager => {
      await this.member(manager, conversationId, userId, false);
      return manager.getRepository(ChatMessageDraft).findOneBy({ conversation_id: conversationId, user_id: userId });
    });
  }

  async save(conversationId: string, userId: string, content: unknown, revision: unknown, draftId?: string, requestId?: string, attachments?: unknown) {
    if (typeof content !== 'string' || content.length > 10000 ||
        !Number.isSafeInteger(revision) || Number(revision) < 0)
      throw new BadRequestException('Provide text and the current draft revision');
    if (requestId) requireUuid(requestId, 'request_id');
    return this.db.transaction(async manager => {
      await this.member(manager, conversationId, userId, true);
      const repo = manager.getRepository(ChatMessageDraft);
      const draft = await repo.findOneBy({ conversation_id: conversationId, user_id: userId });
      if ((draft?.revision || 0) !== revision || (draft && draft.id !== draftId))
        throw new ConflictException('Draft changed. Reload it before saving.');
      const files = await resolveChatAttachments(manager, userId, attachments === undefined ? draft?.attachments || [] : attachments);
      if (!content.trim() && !files.length) throw new BadRequestException('Provide text or an attachment');
      if (draft && draft.content === content && JSON.stringify(draft.attachments || []) === JSON.stringify(files)) return draft;
      return repo.save(repo.create({ ...(draft || {}), conversation_id: conversationId, user_id: userId,
        content, attachments: files, request_id: requestId && requestId !== draft?.request_id ? requestId : randomUUID(),
        revision: (draft?.revision || 0) + 1 }));
    });
  }

  async send(conversationId: string, userId: string, draftId: string, revision: number, requestId: string) {
    requireUuid(draftId, 'draft_id');
    requireUuid(requestId, 'request_id');
    if (!Number.isSafeInteger(revision) || revision < 1) throw new BadRequestException('Invalid draft revision');
    const draft = await this.get(conversationId, userId);
    if (!draft) {
      // A lost response can be retried after the draft was atomically consumed.
      const message = await this.db.getRepository(Message).findOneBy({ conversation_id: conversationId,
        sender_id: userId, client_request_id: requestId });
      if (message) return message;
      throw new ConflictException('Draft no longer exists. Reload before sending.');
    }
    if (draft.id !== draftId || draft.revision !== revision || draft.request_id !== requestId)
      throw new ConflictException('Draft changed. Reload before sending.');
    return this.chat.sendMessage({ conversationId, senderId: userId, content: draft.content,
      messageType: 'text', attachments: draft.attachments || [], clientRequestId: requestId,
      draft: { id: draftId, revision } });
  }

  async remove(conversationId: string, userId: string, revision: unknown, draftId: string) {
    requireUuid(draftId, 'draft_id');
    if (!Number.isSafeInteger(revision) || Number(revision) < 1) throw new BadRequestException('Invalid draft revision');
    return this.db.transaction(async manager => {
      await this.member(manager, conversationId, userId, true);
      const repo = manager.getRepository(ChatMessageDraft);
      const draft = await repo.findOneBy({ conversation_id: conversationId, user_id: userId });
      if (!draft) return { removed: false };
      if (draft.revision !== revision || draft.id !== draftId) throw new ConflictException('Draft changed. Reload it before removing.');
      await repo.delete(draft.id);
      return { removed: true };
    });
  }
}
