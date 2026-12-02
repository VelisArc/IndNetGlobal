import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AdvancedAnalyticsDashboardController } from './advanced-analytics-dashboard.controller';
import { AdvancedAnalyticsDashboardService } from './advanced-analytics-dashboard.service';
import { DashboardTemplate } from './entities/dashboard-template.entity';
import { Dashboard } from './entities/dashboard.entity';
import { Widget } from './entities/widget.entity';
import { DataSource } from './entities/data-source.entity';
import { ScheduledReport } from './entities/scheduled-report.entity';
import { Alert } from './entities/alert.entity';
import { AnalyticsSnapshot } from './entities/snapshot.entity';
import { DashboardShare } from './entities/dashboard-share.entity';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      DashboardTemplate,
      Dashboard,
      Widget,
      DataSource,
      ScheduledReport,
      Alert,
      AnalyticsSnapshot,
      DashboardShare,
    ]),
  ],
  controllers: [AdvancedAnalyticsDashboardController],
  providers: [AdvancedAnalyticsDashboardService],
  exports: [AdvancedAnalyticsDashboardService],
})
export class AdvancedAnalyticsDashboardModule {}