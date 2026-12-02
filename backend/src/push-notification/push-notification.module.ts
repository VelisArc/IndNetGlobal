import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { PushDevice, PushNotification, PushDeliveryLog } from './entities/push-entities';
import { PushNotificationService } from './services/push-notification.service';
import { PushNotificationController } from './push-notification.controller';
import { AuditModule } from '../audit/audit.module';
import { NotificationsModule } from '../notifications/notifications.module';

@Module({
  imports: [
    TypeOrmModule.forFeature([PushDevice, PushNotification, PushDeliveryLog]),
    AuditModule,
    NotificationsModule,
  ],
  providers: [PushNotificationService],
  controllers: [PushNotificationController],
  exports: [PushNotificationService],
})
export class PushNotificationModule {}
