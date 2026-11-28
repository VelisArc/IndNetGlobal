import { Module, forwardRef } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ScheduleModule } from '@nestjs/schedule';
import { EventEmitterModule } from '@nestjs/event-emitter';

import {
  ComplianceFramework,
  ComplianceRequirement,
  ComplianceControl,
  ComplianceAssessment,
  ComplianceFinding,
  ComplianceTest,
  ComplianceIncident,
  Risk,
  RiskAssessment,
  RiskTreatment,
  RiskIndicator,
} from './entities';
import { ComplianceRiskService } from './services/compliance-risk.service';
import { ComplianceRiskController } from './controllers/compliance-risk.controller';
import { AuditModule } from '../audit/audit.module';
import { NotificationsModule } from '../notifications/notifications.module';
import { CacheModule } from '../cache/cache.module';
import { IamModule } from '../iam/iam.module';
import { AuthModule } from '../auth/auth.module';
import { DocumentModule } from '../document/document.module';
import { AiMlModule } from '../ai-ml/ai-ml.module';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      ComplianceFramework,
      ComplianceRequirement,
      ComplianceControl,
      ComplianceAssessment,
      ComplianceFinding,
      ComplianceTest,
      ComplianceIncident,
      Risk,
      RiskAssessment,
      RiskTreatment,
      RiskIndicator,
    ]),
    ScheduleModule,
    EventEmitterModule,
    AuditModule,
    NotificationsModule,
    CacheModule,
    IamModule,
    forwardRef(() => AuthModule),
    DocumentModule,
    forwardRef(() => AiMlModule),
  ],
  controllers: [ComplianceRiskController],
  providers: [ComplianceRiskService],
  exports: [ComplianceRiskService],
})
export class ComplianceRiskModule {}
