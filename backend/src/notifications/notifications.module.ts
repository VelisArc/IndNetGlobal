import { Module, Global } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { NotificationController } from './notification.controller';
import { NotificationService } from './services/notification.service';
import { Notification } from './entities/notification.entity';
import { NotificationDeliveryLog } from './entities/notification-delivery-log.entity';
import { NotificationDeliveryJob } from './entities/notification-delivery-job.entity';
import { NotificationDeliveryWorker } from './services/notification-delivery-worker.service';
import { Session } from '../auth/entities/session.entity';
import { User } from '../iam/entities/user.entity';

@Global()
@Module({
  imports: [
    TypeOrmModule.forFeature([
      Notification,
      NotificationDeliveryLog,
      NotificationDeliveryJob,
      Session,
      User,
    ]),
  ],
  controllers: [NotificationController],
  providers: [NotificationService, NotificationDeliveryWorker],
  exports: [NotificationService],
})
export class NotificationsModule {}
