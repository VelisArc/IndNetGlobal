import { Module, forwardRef } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ScheduleModule } from '@nestjs/schedule';
import { EventEmitterModule } from '@nestjs/event-emitter';

import { DataGovernancePlatformService } from './data-governance-platform.service';
import { DataGovernancePlatformController } from './data-governance-platform.controller';
import {
  DataAsset,
  DataQualityRule,
  DataQualityResult,
  DataLineage,
  DataClassificationRecord,
} from './entities';
import { AuthModule } from '../auth/auth.module';
import { IamModule } from '../iam/iam.module';
import { AuditModule } from '../audit/audit.module';
import { NotificationsModule } from '../notifications/notifications.module';
import { ActivityModule } from '../activity/activity.module';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      DataAsset,
      DataQualityRule,
      DataQualityResult,
      DataLineage,
      DataClassificationRecord,
    ]),
    ScheduleModule.forRoot(),
    EventEmitterModule.forRoot(),
    forwardRef(() => AuthModule),
    forwardRef(() => IamModule),
    forwardRef(() => AuditModule),
    forwardRef(() => NotificationsModule),
    forwardRef(() => ActivityModule),
  ],
  controllers: [DataGovernancePlatformController],
  providers: [DataGovernancePlatformService],
  exports: [DataGovernancePlatformService],
})
export class DataGovernancePlatformModule {}