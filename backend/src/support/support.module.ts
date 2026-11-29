import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AuditModule } from '../audit/audit.module';
import { SupportMessage } from './entities/support-message.entity';
import { SupportSlaPolicy } from './entities/support-sla-policy.entity';
import { SupportTicket } from './entities/support-ticket.entity';
import { SupportAdminController } from './support-admin.controller';
import { SupportController } from './support.controller';
import { SupportService } from './support.service';

@Module({
  imports: [
    AuditModule,
    TypeOrmModule.forFeature([SupportTicket, SupportMessage, SupportSlaPolicy]),
  ],
  controllers: [SupportController, SupportAdminController],
  providers: [SupportService],
  exports: [SupportService],
})
export class SupportModule {}