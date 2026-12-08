import { Module, forwardRef } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';

import { AdvancedAnalyticsDashboardService } from './services/advanced-analytics-dashboard.service';
import { AdvancedAnalyticsDashboardController } from './controllers/advanced-analytics-dashboard.controller';

import {
  AnalyticsDashboard,
  DashboardWidget,
  DataSource,
  DataSourceQuery,
  DashboardShare,
  DashboardSnapshot,
  WidgetDataSnapshot,
  AnalyticsAlert,
  AnalyticsReportSchedule,
  AnalyticsExport,
  AnalyticsAnnotation,
} from './entities/advanced-analytics-dashboard.entity';

import { NotificationsModule } from '../notifications/notifications.module';
import { AuthModule } from '../auth/auth.module';
import { Organization } from '../iam/entities/organization.entity';
import { User } from '../iam/entities/user.entity';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      AnalyticsDashboard,
      DashboardWidget,
      DataSource,
      DataSourceQuery,
      DashboardShare,
      DashboardSnapshot,
      WidgetDataSnapshot,
      AnalyticsAlert,
      AnalyticsReportSchedule,
      AnalyticsExport,
      AnalyticsAnnotation,
      Organization,
      User,
    ]),
    NotificationsModule,
    AuthModule,
  ],
  controllers: [AdvancedAnalyticsDashboardController],
  providers: [AdvancedAnalyticsDashboardService],
  exports: [AdvancedAnalyticsDashboardService],
})
export class AdvancedAnalyticsDashboardModule {}