import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ChatController } from './chat.controller';
import { ChatService } from './chat.service';
import { ChatAccessGuard } from './chat-access.guard';
import {
  Conversation,
  Message,
  ConversationParticipant,
  ChatNotification,
  ChatReport,
} from './entities';
import { AuditModule } from '../audit/audit.module';
import { User } from '../iam/entities/user.entity';
import { OrganizationConnection } from '../iam/entities/organization-connection.entity';
import { Inquiry } from '../subscription/entities/subscription.entity';

@Module({
  imports: [
    AuditModule,
    TypeOrmModule.forFeature([
      Conversation,
      Message,
      ConversationParticipant,
      ChatNotification,
      ChatReport,
      User,
      OrganizationConnection,
      Inquiry,
    ]),
  ],
  controllers: [ChatController],
  providers: [ChatService, ChatAccessGuard],
  exports: [ChatService],
})
export class ChatModule {}
