import { Module, forwardRef } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { HttpModule } from '@nestjs/axios';
import { ScheduleModule } from '@nestjs/schedule';
import { EventEmitterModule } from '@nestjs/event-emitter';

import { IpaController } from './intelligent-process-automation.controller';
import { IpaService } from './services/ipa.service';
import {
  IpaProcessEntity,
  IpaProcessExecutionEntity,
  IpaTaskEntity,
  IpaBotEntity,
  IpaProcessTemplateEntity,
  IpaAnalyticsEntity,
  IpaEntities,
} from './entities/ipa.entity';

import { AuthModule } from '../auth/auth.module';
import { Organization } from '../iam/entities/organization.entity';
import { User } from '../iam/entities/user.entity';
import { AuditModule } from '../audit/audit.module';
import { NotificationsModule } from '../notifications/notifications.module';
import { ActivityModule } from '../activity/activity.module';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      ...IpaEntities,
      Organization,
      User,
    ]),
    HttpModule.register({
      timeout: 600000,
      maxRedirects: 5,
    }),
    ScheduleModule.forRoot(),
    EventEmitterModule.forRoot(),
    forwardRef(() => AuthModule),
    forwardRef(() => AuditModule),
    forwardRef(() => NotificationsModule),
    forwardRef(() => ActivityModule),
  ],
  controllers: [IpaController],
  providers: [IpaService],
  exports: [IpaService],
})
export class IntelligentProcessAutomationModule {}