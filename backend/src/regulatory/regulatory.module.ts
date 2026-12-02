import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AuditModule } from '../audit/audit.module';
import { OperationsModule } from '../operations/operations.module';
import { WebhooksModule } from '../webhooks/webhooks.module';
import { NotificationsModule } from '../notifications/notifications.module';
import { RegulatoryDocument } from './entities/regulatory-document.entity';
import { RegulatoryObligation } from './entities/regulatory-obligation.entity';
import { Notification } from '../notifications/entities/notification.entity';
import { User } from '../iam/entities/user.entity';
import { RegulatoryController } from './regulatory.controller';
import { RegulatoryService } from './regulatory.service';
import { RegulatoryReminderService } from './regulatory-reminder.service';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      RegulatoryObligation,
      RegulatoryDocument,
      Notification,
      User,
    ]),
    AuditModule,
    OperationsModule,
    WebhooksModule,
    NotificationsModule,
  ],
  controllers: [RegulatoryController],
  providers: [RegulatoryService, RegulatoryReminderService],
  exports: [RegulatoryService, RegulatoryReminderService],
})
export class RegulatoryModule {}
