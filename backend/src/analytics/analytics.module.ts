import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AnalyticsController } from './analytics.controller';
import { AnalyticsService } from './analytics.service';
import { ReportSchedule, ReportScheduleRun } from './entities/report-schedule.entity';
import { ReportScheduleService } from './report-schedule.service';
import { ReportScheduleController } from './report-schedule.controller';
import { ReportScheduleWorker } from './report-schedule.worker';
import { JobHealthModule } from '../observability/job-health.module';
import { NotificationsModule } from '../notifications/notifications.module';
import { Report, Dashboard, KPI } from './entities';
import { AuditModule } from '../audit/audit.module';
import { PurchaseOrder } from '../procurement/entities/purchase-order.entity';
import { Quote } from '../procurement/entities/quote.entity';
import { QuoteRequest } from '../procurement/entities/quote-request.entity';
import { Approval } from '../procurement/entities/approval.entity';

@Module({
  imports: [
    AuditModule,
    JobHealthModule,
    NotificationsModule,
    TypeOrmModule.forFeature([
      Report,
      ReportSchedule,
      ReportScheduleRun,
      Dashboard,
      KPI,
      PurchaseOrder,
      Quote,
      QuoteRequest,
      Approval,
    ]),
  ],
  controllers: [AnalyticsController, ReportScheduleController],
  providers: [AnalyticsService, ReportScheduleService, ReportScheduleWorker],
  exports: [AnalyticsService],
})
export class AnalyticsModule {}
