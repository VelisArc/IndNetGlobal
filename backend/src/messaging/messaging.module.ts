import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AuditModule } from '../audit/audit.module';
import { WebhooksModule } from '../webhooks/webhooks.module';
import { MessagingController } from './messaging.controller';
import { MessagingService } from './messaging.service';
import {
  MessageChannelConfig,
  MessageSend,
  MessageTemplate,
} from './entities/messaging.entity';

@Module({
  imports: [
    TypeOrmModule.forFeature([MessageChannelConfig, MessageTemplate, MessageSend]),
    AuditModule,
    WebhooksModule,
  ],
  controllers: [MessagingController],
  providers: [MessagingService],
  exports: [MessagingService],
})
export class MessagingModule {}