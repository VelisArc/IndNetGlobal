import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ScheduleModule } from '@nestjs/schedule';
import { HttpModule } from '@nestjs/axios';

import { DeveloperPlatformService } from './developer-platform.service';
import { DeveloperPlatformController } from './developer-platform.controller';

import {
  ApiProduct,
  ApiSubscription,
  ApiKey,
  ApiUsageLog,
  ApiDocumentation,
  DeveloperApplication,
  DeveloperApplicationCredential,
  SandboxEnvironment,
  WebhookEndpoint,
  WebhookDelivery,
  ApiAnalytics,
} from './entities';

import { Organization } from '../iam/entities/organization.entity';
import { User } from '../iam/entities/user.entity';

import { AuditModule } from '../audit/audit.module';
import { NotificationsModule } from '../notifications/notifications.module';
import { AuthModule } from '../auth/auth.module';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      ApiProduct,
      ApiSubscription,
      ApiKey,
      ApiUsageLog,
      ApiDocumentation,
      DeveloperApplication,
      DeveloperApplicationCredential,
      SandboxEnvironment,
      WebhookEndpoint,
      WebhookDelivery,
      ApiAnalytics,
      Organization,
      User,
    ]),
    ScheduleModule.forRoot(),
    HttpModule,
    AuditModule,
    NotificationsModule,
    AuthModule,
  ],
  controllers: [DeveloperPlatformController],
  providers: [DeveloperPlatformService],
  exports: [DeveloperPlatformService],
})
export class DeveloperPlatformModule {}