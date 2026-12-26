import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ChatController } from './chat.controller';
import { ChatService } from './chat.service';
import { ChatAccessGuard } from './chat-access.guard';
import { ChatDraftService } from './chat-draft.service';
import { ChatDraftController } from './chat-draft.controller';
import { ChatMessageDraft } from './entities/chat-draft.entity';
import { ChatUpload } from './entities/chat-upload.entity';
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
      ChatMessageDraft,
      ChatUpload,
      User,
      OrganizationConnection,
      Inquiry,
    ]),
  ],
  controllers: [ChatController, ChatDraftController],
  providers: [ChatService, ChatAccessGuard, ChatDraftService],
  exports: [ChatService],
})
export class ChatModule {}
