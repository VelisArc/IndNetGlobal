import { Module, forwardRef } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';

import { EmbeddedReportingService } from './embedded-reporting.service';
import { EmbeddedReportingController } from './embedded-reporting.controller';
import { ReportDefinition } from './entities/report-definition.entity';
import { ReportSchedule } from './entities/report-schedule.entity';
import { ReportJob } from './entities/report-job.entity';
import { ReportDelivery } from './entities/report-delivery.entity';
import { ReportTemplate } from './entities/report-template.entity';
import { Organization } from '../iam/entities/organization.entity';
import { User } from '../iam/entities/user.entity';
import { AuditModule } from '../audit/audit.module';
import { ActivityModule } from '../activity/activity.module';
import { DomainEventsModule } from '../events/domain-events.module';
import { IamModule } from '../iam/iam.module';
import { NotificationsModule } from '../notifications/notifications.module';

@Module({
  imports: [
    TypeOrmModule.forFeature([ReportDefinition, ReportSchedule, ReportJob, ReportDelivery, ReportTemplate, Organization, User]),
    AuditModule,
    ActivityModule,
    DomainEventsModule,
    forwardRef(() => IamModule),
    forwardRef(() => NotificationsModule),
  ],
  controllers: [EmbeddedReportingController],
  providers: [EmbeddedReportingService],
  exports: [EmbeddedReportingService],
})
export class EmbeddedReportingModule {}
