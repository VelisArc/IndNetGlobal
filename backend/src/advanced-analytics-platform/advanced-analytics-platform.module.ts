import { Module, Global, forwardRef } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ScheduleModule } from '@nestjs/schedule';
import { EventEmitterModule } from '@nestjs/event-emitter';
import { HttpModule } from '@nestjs/axios';

import {
  AnalyticsPlatform,
  AnalyticsDashboard,
  AnalyticsWidget,
  AnalyticsReport,
  AnalyticsReportSchedule,
  AnalyticsMetric,
  AnalyticsMetricValue,
  AnalyticsDataSource,
  PredictiveModel,
  Prediction,
  AnalyticsQuery,
  AnalyticsScheduledReport,
  AnalyticsAlertHistory,
  AnalyticsDataLineage,
  AnalyticsUsageAnalytics,
  AnalyticsAnnotation,
  AnalyticsDashboardVersion,
  // Dataset and related entities
  AnalyticsDataset,
  AnalyticsDatasetMaterialization,
  AnalyticsChart,
  AnalyticsDashboardWidget,
  AnalyticsDashboardFavorite,
  AnalyticsReportRun,
  AnalyticsAlert,
  AnalyticsAlertNotification,
  AnalyticsNLQuery,
  AnalyticsMLModel,
  AnalyticsSemanticLayer,
} from './entities';

import { AuthModule } from '../auth/auth.module';
import { IamModule } from '../iam/iam.module';
import { AuditModule } from '../audit/audit.module';
import { NotificationsModule } from '../notifications/notifications.module';
import { ActivityModule } from '../activity/activity.module';
import { UtilsModule } from '../utils/utils.module';
import { AiModule } from '../ai/ai.module';
import { VectorSearchModule } from '../vector-search/vector-search.module';
import { MLAnalyticsModule } from '../ml-analytics/ml-analytics.module';
import { PredictiveAnalyticsService } from './services/predictive-analytics.service';
import { AdvancedAnalyticsPlatformService } from './advanced-analytics-platform.service';
import { AdvancedAnalyticsPlatformController } from './advanced-analytics-platform.controller';

@Global()
@Module({
  imports: [
    TypeOrmModule.forFeature([
      AnalyticsPlatform,
      AnalyticsDashboard,
      AnalyticsWidget,
      AnalyticsReport,
      AnalyticsReportSchedule,
      AnalyticsMetric,
      AnalyticsMetricValue,
      AnalyticsDataSource,
      PredictiveModel,
      Prediction,
      AnalyticsQuery,
      AnalyticsScheduledReport,
      AnalyticsAlertHistory,
      AnalyticsDataLineage,
      AnalyticsUsageAnalytics,
      AnalyticsAnnotation,
      AnalyticsDashboardVersion,
      // Dataset and analytics entities
      AnalyticsDataset,
      AnalyticsDatasetMaterialization,
      AnalyticsChart,
      AnalyticsDashboardWidget,
      AnalyticsDashboardFavorite,
      AnalyticsReportRun,
      AnalyticsAlert,
      AnalyticsAlertNotification,
      AnalyticsNLQuery,
      AnalyticsMLModel,
      AnalyticsSemanticLayer,
    ]),
    ScheduleModule.forRoot(),
    EventEmitterModule.forRoot(),
    HttpModule,
    forwardRef(() => AuthModule),
    forwardRef(() => IamModule),
    forwardRef(() => AuditModule),
    forwardRef(() => NotificationsModule),
    forwardRef(() => ActivityModule),
    forwardRef(() => UtilsModule),
    forwardRef(() => AiModule),
    forwardRef(() => VectorSearchModule),
    forwardRef(() => MLAnalyticsModule),
  ],
  controllers: [AdvancedAnalyticsPlatformController],
  providers: [PredictiveAnalyticsService, AdvancedAnalyticsPlatformService],
  exports: [
    PredictiveAnalyticsService,
    AdvancedAnalyticsPlatformService,
    TypeOrmModule,
  ],
})
export class AdvancedAnalyticsPlatformModule {}