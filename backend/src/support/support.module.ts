import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AuditModule } from '../audit/audit.module';
import { WebhooksModule } from '../webhooks/webhooks.module';
import { SupportCannedResponse } from './entities/support-canned-response.entity';
import { SupportMessage } from './entities/support-message.entity';
import { SupportSlaPolicy } from './entities/support-sla-policy.entity';
import { SupportTicket } from './entities/support-ticket.entity';
import { SupportTicketMessage } from './entities/support-ticket-message.entity';
import { SupportController } from './support.controller';
import { SupportAdminController } from './support-admin.controller';
import { SupportService } from './support.service';

@Module({
  imports: [
    AuditModule,
    WebhooksModule,
    TypeOrmModule.forFeature([
      SupportTicket,
      SupportMessage,
      SupportTicketMessage,
      SupportSlaPolicy,
      SupportCannedResponse,
    ]),
  ],
  controllers: [SupportController, SupportAdminController],
  providers: [SupportService],
  exports: [SupportService],
})
export class SupportModule {}
