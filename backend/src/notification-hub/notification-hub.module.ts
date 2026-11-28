import { Module, forwardRef } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ScheduleModule } from '@nestjs/schedule';
import { EventEmitterModule } from '@nestjs/event-emitter';

import {
  NotificationTemplateEntity,
  NotificationTemplateVersionEntity,
  NotificationCampaignEntity,
  NotificationDispatchEntity,
  NotificationEventEntity,
  NotificationSegmentEntity,
  CampaignAnalyticsEntity,
  NotificationPreferenceEntity,
  NotificationSuppressionEntity,
  NotificationProviderEntity,
  NotificationWebhookEntity,
} from './entities/notification-hub.entity';

import { NotificationHubService } from './services/notification-hub.service';
import { NotificationHubController } from './controllers/notification-hub.controller';
import { AuditModule } from '../audit/audit.module';
import { CacheModule } from '../cache/cache.module';
import { IamModule } from '../iam/iam.module';
import { AuthModule } from '../auth/auth.module';
import { AiMlModule } from '../ai-ml/ai-ml.module';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      NotificationTemplateEntity,
      NotificationTemplateVersionEntity,
      NotificationCampaignEntity,
      NotificationDispatchEntity,
      NotificationEventEntity,
      NotificationSegmentEntity,
      CampaignAnalyticsEntity,
      NotificationPreferenceEntity,
      NotificationSuppressionEntity,
      NotificationProviderEntity,
      NotificationWebhookEntity,
    ]),
    ScheduleModule,
    EventEmitterModule,
    AuditModule,
    CacheModule,
    IamModule,
    forwardRef(() => AuthModule),
    forwardRef(() => AiMlModule),
  ],
  controllers: [NotificationHubController],
  providers: [NotificationHubService],
  exports: [NotificationHubService],
})
export class NotificationHubModule {}
