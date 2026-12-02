import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ScheduleModule } from '@nestjs/schedule';
import { EventEmitterModule } from '@nestjs/event-emitter';
import { HttpModule } from '@nestjs/axios';
import { Organization } from '../iam/entities/organization.entity';
import { User } from '../iam/entities/user.entity';
import { AuditModule } from '../audit/audit.module';
import { NotificationsModule } from '../notifications/notifications.module';
import {
  MobileDevice,
  PushNotification,
  PushCampaign,
  AppVersion,
  MobileFeatureFlag,
  MobileAnalyticsEvent,
  MobileSession,
  MobileCrashReport,
  MobileAbTest,
} from './entities/mobile-api.entity';
import { MobileApiController } from './mobile-api.controller';
import { MobileApiService } from './mobile-api.service';

@Module({
  imports: [
    ScheduleModule.forRoot(),
    EventEmitterModule.forRoot(),
    HttpModule,
    TypeOrmModule.forFeature([
      MobileDevice,
      PushNotification,
      PushCampaign,
      AppVersion,
      MobileFeatureFlag,
      MobileAnalyticsEvent,
      MobileSession,
      MobileCrashReport,
      MobileAbTest,
      Organization,
      User,
    ]),
    AuditModule,
    NotificationsModule,
  ],
  controllers: [MobileApiController],
  providers: [MobileApiService],
  exports: [MobileApiService],
})
export class MobileApiModule {}
