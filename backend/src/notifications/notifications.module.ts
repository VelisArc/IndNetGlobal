import { Module, Global } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { NotificationController } from './notification.controller';
import { NotificationService } from './services/notification.service';
import { NotificationsService } from './notifications.service';
import { Notification } from './entities/notification.entity';
import { NotificationDeliveryLog } from './entities/notification-delivery-log.entity';
import { Session } from '../auth/entities/session.entity';
import { User } from '../iam/entities/user.entity';

@Global()
@Module({
  imports: [
    TypeOrmModule.forFeature([
      Notification,
      NotificationDeliveryLog,
      Session,
      User,
    ]),
  ],
  controllers: [NotificationController],
  providers: [NotificationService, NotificationsService],
  exports: [NotificationService, NotificationsService],
})
export class NotificationsModule {}
