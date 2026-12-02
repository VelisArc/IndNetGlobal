import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';

import { AuditModule } from '../audit/audit.module';
import { CommunicationHubController } from './controller';
import { CommunicationHubService } from './service';
import {
  CommChannel,
  CommContact,
  CommConversation,
  CommIdentity,
  CommMessage,
  CommRoutingRule,
  CommSnippet,
} from './entities';

@Module({
  imports: [
    AuditModule,
    TypeOrmModule.forFeature([
      CommChannel,
      CommContact,
      CommIdentity,
      CommConversation,
      CommMessage,
      CommRoutingRule,
      CommSnippet,
    ]),
  ],
  controllers: [CommunicationHubController],
  providers: [CommunicationHubService],
  exports: [CommunicationHubService],
})
export class CommunicationHubModule {}