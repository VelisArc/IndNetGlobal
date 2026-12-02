import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AdvancedNotificationsService } from './notification-advanced.service';
import { AdvancedNotificationsController } from './notification-advanced.controller';
import { NotificationTemplate } from './entities/notification-template.entity';
import { NotificationPreference } from './entities/notification-preference.entity';
import { NotificationBroadcast } from './entities/notification-broadcast.entity';
import { AuditModule } from '../audit/audit.module';
import { IamModule } from '../iam/iam.module';

@Module({
  imports: [
    AuditModule,
    IamModule,
    TypeOrmModule.forFeature([NotificationTemplate, NotificationPreference, NotificationBroadcast]),
  ],
  controllers: [AdvancedNotificationsController],
  providers: [AdvancedNotificationsService],
  exports: [AdvancedNotificationsService],
})
export class AdvancedNotificationsModule {}