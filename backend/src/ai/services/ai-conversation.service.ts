import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { AiConversation } from '../entities/ai-conversation.entity';

@Injectable()
export class AiConversationService {
  constructor(
    @InjectRepository(AiConversation)
    private readonly conversationRepo: Repository<AiConversation>,
  ) {}

  async create(organizationId: string, user_id: string | null, useRag: boolean) {
    const conversation = this.conversationRepo.create({
      organization_id: organizationId,
      user_id: user_id || undefined,
      title: 'New Conversation',
      use_rag: Boolean(useRag),
      message_count: 0,
    });
    return this.conversationRepo.save(conversation);
  }

  async incrementMessageCount(conversationId: string) {
    await this.conversationRepo.increment({ id: conversationId }, 'message_count', 1);
  }

  async archive(organizationId: string, conversationId: string) {
    await this.conversationRepo.update(
      { id: conversationId, organization_id: organizationId },
      { status: 'archived' },
    );
  }
}
