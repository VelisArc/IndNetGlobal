import { Module, Global } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AnalyticsReportsService } from './analytics-reports.service';
import { AnalyticsReportsController } from './analytics-reports.controller';
import { AnalyticsReport } from './entities/analytics-report.entity';
import { AnalyticsSnapshot } from './entities/analytics-snapshot.entity';
import { AuditModule } from '../audit/audit.module';
import { NotificationsModule } from '../notifications/notifications.module';

@Global()
@Module({
  imports: [
    TypeOrmModule.forFeature([AnalyticsReport, AnalyticsSnapshot]),
    AuditModule,
    NotificationsModule,
  ],
  providers: [AnalyticsReportsService],
  controllers: [AnalyticsReportsController],
  exports: [AnalyticsReportsService],
})
export class AnalyticsReportsModule {}
