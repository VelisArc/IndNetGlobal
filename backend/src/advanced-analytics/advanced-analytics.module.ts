import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AuditModule } from '../audit/audit.module';
import {
  AnalyticsDashboard,
  AnalyticsReport,
  AnalyticsKpiScorecard,
} from './entities/analytics.entity';
import { AdvancedAnalyticsController } from './advanced-analytics.controller';
import { AdvancedAnalyticsService } from './advanced-analytics.service';

@Module({
  imports: [
    AuditModule,
    TypeOrmModule.forFeature([AnalyticsDashboard, AnalyticsReport, AnalyticsKpiScorecard]),
  ],
  controllers: [AdvancedAnalyticsController],
  providers: [AdvancedAnalyticsService],
  exports: [AdvancedAnalyticsService],
})
export class AdvancedAnalyticsModule {}
