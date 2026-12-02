import { Module, Global } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ScheduleModule } from '@nestjs/schedule';
import { EventEmitterModule } from '@nestjs/event-emitter';

import { RealtimeAnalyticsService } from './services/realtime-analytics.service';
import { RealtimeAnalyticsController } from './controllers/realtime-analytics.controller';

import {
  DataSourceEntity,
  MetricEntity,
  MetricValueEntity,
  AlertRuleEntity,
  AlertEntity,
  DashboardEntity,
  DashboardWidgetEntity,
  DashboardShareEntity,
  ReportEntity,
  ReportExecutionEntity,
  QueryEntity,
  DataLineageEntity,
  AnomalyEntity,
  MLModelEntity,
  ExportEntity,
} from './entities/analytics.entity';

import { AuthModule } from '../auth/auth.module';
import { NotificationsModule } from '../notifications/notifications.module';

@Global()
@Module({
  imports: [
    TypeOrmModule.forFeature([
      DataSourceEntity,
      MetricEntity,
      MetricValueEntity,
      AlertRuleEntity,
      AlertEntity,
      DashboardEntity,
      DashboardWidgetEntity,
      DashboardShareEntity,
      ReportEntity,
      ReportExecutionEntity,
      QueryEntity,
      DataLineageEntity,
      AnomalyEntity,
      MLModelEntity,
      ExportEntity,
    ]),
    ScheduleModule.forRoot(),
    EventEmitterModule.forRoot(),
    AuthModule,
    NotificationsModule,
  ],
  controllers: [RealtimeAnalyticsController],
  providers: [RealtimeAnalyticsService],
  exports: [
    RealtimeAnalyticsService,
    TypeOrmModule,
  ],
})
export class RealtimeAnalyticsEngineModule {}