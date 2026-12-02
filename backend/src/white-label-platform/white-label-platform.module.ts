import { Module, Global } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ScheduleModule } from '@nestjs/schedule';
import { EventEmitterModule } from '@nestjs/event-emitter';

import { WhiteLabelPlatformService } from './services/white-label-platform.service';
import { WhiteLabelPlatformController } from './controllers/white-label-platform.controller';

import {
  TenantEntity,
  TenantUserEntity,
  TenantThemeEntity,
  TenantEmailTemplateEntity,
  TenantFeatureFlagEntity,
  TenantAnalyticsEntity,
  CustomPageEntity,
  WebhookEntity,
  WebhookDeliveryEntity,
  BillingPlanEntity,
  TenantSubscriptionEntity,
} from './entities/white-label.entity';

import { AuthModule } from '../auth/auth.module';
import { NotificationsModule } from '../notifications/notifications.module';

@Global()
@Module({
  imports: [
    TypeOrmModule.forFeature([
      TenantEntity,
      TenantUserEntity,
      TenantThemeEntity,
      TenantEmailTemplateEntity,
      TenantFeatureFlagEntity,
      TenantAnalyticsEntity,
      CustomPageEntity,
      WebhookEntity,
      WebhookDeliveryEntity,
      BillingPlanEntity,
      TenantSubscriptionEntity,
    ]),
    ScheduleModule.forRoot(),
    EventEmitterModule.forRoot(),
    AuthModule,
    NotificationsModule,
  ],
  controllers: [WhiteLabelPlatformController],
  providers: [WhiteLabelPlatformService],
  exports: [
    WhiteLabelPlatformService,
    TypeOrmModule,
  ],
})
export class WhiteLabelPlatformModule {}