import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { HttpModule } from '@nestjs/axios';
import { ScheduleModule } from '@nestjs/schedule';

import {
  GRCRegulation,
  GRCRisk,
  GRCControl,
  GRCPolicy,
  GRCAudit,
  GRCFinding,
  GRCIncident,
  GRCTraining,
  GRCThirdPartyRisk,
  GRCBusinessContinuity,
} from './entities';

import { GovernanceRiskComplianceService } from './governance-risk-compliance.service';
import { GovernanceRiskComplianceController } from './governance-risk-compliance.controller';
import { AuditModule } from '../audit/audit.module';
import { NotificationsModule } from '../notifications/notifications.module';
import { AuthModule } from '../auth/auth.module';
import { PublicProfileModule } from '../public-profile/public-profile.module';
import { AdvancedAnalyticsPlatformModule } from '../advanced-analytics-platform/advanced-analytics-platform.module';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      GRCRegulation,
      GRCRisk,
      GRCControl,
      GRCPolicy,
      GRCAudit,
      GRCFinding,
      GRCIncident,
      GRCTraining,
      GRCThirdPartyRisk,
      GRCBusinessContinuity,
    ]),
    HttpModule,
    ScheduleModule.forRoot(),
    AuditModule,
    NotificationsModule,
    AuthModule,
    PublicProfileModule,
    AdvancedAnalyticsPlatformModule,
  ],
  controllers: [GovernanceRiskComplianceController],
  providers: [GovernanceRiskComplianceService],
  exports: [GovernanceRiskComplianceService],
})
export class GovernanceRiskComplianceModule {}