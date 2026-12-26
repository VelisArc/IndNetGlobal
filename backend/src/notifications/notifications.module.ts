import { Module, Global } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { NotificationController } from './notification.controller';
import { NotificationService } from './services/notification.service';
import { Notification } from './entities/notification.entity';
import { NotificationDeliveryLog } from './entities/notification-delivery-log.entity';
import { NotificationDeliveryJob } from './entities/notification-delivery-job.entity';
import { NotificationDeliveryWorker } from './services/notification-delivery-worker.service';
import { WorkspaceWebhookConfigService } from './services/workspace-webhook-config.service';
import { WorkspaceWebhookConfig } from './entities/workspace-webhook-config.entity';
import { Session } from '../auth/entities/session.entity';
import { User } from '../iam/entities/user.entity';

@Global()
@Module({
  imports: [
    TypeOrmModule.forFeature([
      Notification,
      NotificationDeliveryLog,
      NotificationDeliveryJob,
      WorkspaceWebhookConfig,
      Session,
      User,
    ]),
  ],
  controllers: [NotificationController],
  providers: [NotificationService, NotificationDeliveryWorker, WorkspaceWebhookConfigService],
  exports: [NotificationService, WorkspaceWebhookConfigService],
})
export class NotificationsModule {}
