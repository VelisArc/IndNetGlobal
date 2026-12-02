import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ScheduleModule } from '@nestjs/schedule';

import { TradeComplianceService } from './trade-compliance.service';
import { TradeComplianceController } from './trade-compliance.controller';
import {
  ComplianceAuditTrail,
  CountryRisk,
  DeniedParty,
  EndUseCertificate,
  ExportClassification,
  ExportLicense,
  ScreeningListRecord,
  ScreeningResult,
} from './entities/trade-compliance.entity';
import { Organization } from '../iam/entities/organization.entity';
import { User } from '../iam/entities/user.entity';
import { AuditModule } from '../audit/audit.module';
import { NotificationsModule } from '../notifications/notifications.module';
import { ActivityModule } from '../activity/activity.module';
import { DomainEventsModule } from '../events/domain-events.module';
import { WebhooksModule } from '../webhooks/webhooks.module';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      ScreeningListRecord,
      DeniedParty,
      ScreeningResult,
      ExportClassification,
      ExportLicense,
      EndUseCertificate,
      CountryRisk,
      ComplianceAuditTrail,
      Organization,
      User,
    ]),
    ScheduleModule.forRoot(),
    AuditModule,
    NotificationsModule,
    ActivityModule,
    DomainEventsModule,
    WebhooksModule,
  ],
  controllers: [TradeComplianceController],
  providers: [TradeComplianceService],
  exports: [TradeComplianceService],
})
export class TradeComplianceModule {}
