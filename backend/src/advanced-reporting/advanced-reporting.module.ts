import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { EventEmitterModule } from '@nestjs/event-emitter';
import { ScheduleModule } from '@nestjs/schedule';
import { AdvancedReportingController } from './controllers/advanced-reporting.controller';
import { AdvancedReportingService } from './services/advanced-reporting.service';
import { ReportingPermissionsGuard } from './guards/reporting-permissions.guard';

import {
  ReportDefinition,
  ReportExecution,
  Dashboard,
  KPIDefinition,
  KPIValue,
  ScheduledReport,
  ReportSubscription,
} from './entities/advanced-reporting.entity';
import { Organization } from '../iam/entities/organization.entity';
import { User } from '../iam/entities/user.entity';
import { AuthModule } from '../auth/auth.module';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      ReportDefinition,
      ReportExecution,
      Dashboard,
      KPIDefinition,
      KPIValue,
      ScheduledReport,
      ReportSubscription,
      Organization,
      User,
    ]),
    EventEmitterModule,
    ScheduleModule.forRoot(),
    AuthModule,
  ],
  controllers: [AdvancedReportingController],
  providers: [AdvancedReportingService, ReportingPermissionsGuard],
  exports: [AdvancedReportingService, TypeOrmModule],
})
export class AdvancedReportingModule {}

export * from './advanced-reporting.module';
