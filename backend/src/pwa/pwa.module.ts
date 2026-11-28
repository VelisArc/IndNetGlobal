import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { PwaService } from './pwa.service';
import { PwaController } from './pwa.controller';
import { PwaManifestService } from './services/pwa-manifest.service';
import { PushNotificationService } from './services/push-notification.service';
import { OfflineSyncService } from './services/offline-sync.service';
import { DeviceEntity } from './entities/device.entity';
import { SyncQueueEntity } from './entities/sync-queue.entity';
import { AppVersionEntity } from './entities/app-version.entity';
import { AuthModule } from '../auth/auth.module';
import { IamModule } from '../iam/iam.module';
import { NotificationsModule } from '../notifications/notifications.module';

@Module({
  imports: [
    TypeOrmModule.forFeature([DeviceEntity, SyncQueueEntity, AppVersionEntity]),
    AuthModule,
    IamModule,
    NotificationsModule,
  ],
  controllers: [PwaController],
  providers: [PwaService, PwaManifestService, PushNotificationService, OfflineSyncService],
  exports: [PwaService, PwaManifestService, PushNotificationService, OfflineSyncService],
})
export class PwaModule {}
