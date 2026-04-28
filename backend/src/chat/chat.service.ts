import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Conversation } from './entities/conversation.entity.js';
import { Message } from './entities/message.entity.js';

@Injectable()
export class ChatService {
  constructor(
    @InjectRepository(Conversation)
    private readonly convRepository: Repository<Conversation>,
    @InjectRepository(Message)
    private readonly msgRepository: Repository<Message>,
  ) {}

  async findAllConversations() { return this.convRepository.find({ order: { created_at: 'DESC' } }); }
  async findConversationById(id: string) { return this.convRepository.findOne({ where: { id } }); }
  async createConversation(data: Partial<Conversation>) { return this.convRepository.save(this.convRepository.create(data)); }

  async findMessagesByConversation(convId: string) {
    return this.msgRepository.find({ where: { conversation_id: convId }, order: { created_at: 'ASC' } });
  }
  async createMessage(data: Partial<Message>) { return this.msgRepository.save(this.msgRepository.create(data)); }
  async findAllMessages() { return this.msgRepository.find({ order: { created_at: 'DESC' }, take: 100 }); }
}
