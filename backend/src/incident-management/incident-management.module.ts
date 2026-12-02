import { Module, forwardRef } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ScheduleModule } from '@nestjs/schedule';
import { EventEmitterModule } from '@nestjs/event-emitter';

import { IncidentManagementService } from './incident-management.service';
import { IncidentManagementController } from './incident-management.controller';
import {
  Incident,
  IncidentTimelineEvent,
  IncidentActionItem,
  IncidentCommunication,
  ServiceLevelObjective,
  ErrorBudgetSnapshot,
} from './entities';
import { AuthModule } from '../auth/auth.module';
import { IamModule } from '../iam/iam.module';
import { AuditModule } from '../audit/audit.module';
import { NotificationsModule } from '../notifications/notifications.module';
import { ActivityModule } from '../activity/activity.module';
import { MetricsModule } from '../observability/metrics.module';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      Incident,
      IncidentTimelineEvent,
      IncidentActionItem,
      IncidentCommunication,
      ServiceLevelObjective,
      ErrorBudgetSnapshot,
    ]),
    ScheduleModule.forRoot(),
    EventEmitterModule.forRoot(),
    forwardRef(() => AuthModule),
    forwardRef(() => IamModule),
    forwardRef(() => AuditModule),
    forwardRef(() => NotificationsModule),
    forwardRef(() => ActivityModule),
    forwardRef(() => MetricsModule),
  ],
  controllers: [IncidentManagementController],
  providers: [IncidentManagementService],
  exports: [IncidentManagementService],
})
export class IncidentManagementModule {}