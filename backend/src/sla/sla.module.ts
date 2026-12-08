import { Module } from '@nestjs/common';
import { ScheduleModule } from '@nestjs/schedule';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AuditModule } from '../audit/audit.module';
import { NotificationsModule } from '../notifications/notifications.module';
import { WebhooksModule } from '../webhooks/webhooks.module';
import { SlaPolicy } from './entities/sla-policy.entity';
import { SlaTicket } from './entities/sla-ticket.entity';
import { SlaController } from './sla.controller';
import { SlaScheduler } from './sla.scheduler';
import { SlaService } from './sla.service';

@Module({
  imports: [
    ScheduleModule.forRoot(),
    TypeOrmModule.forFeature([SlaPolicy, SlaTicket]),
    AuditModule,
    NotificationsModule,
    WebhooksModule,
  ],
  providers: [SlaService, SlaScheduler],
  controllers: [SlaController],
  exports: [SlaService],
})
export class SlaModule {}
