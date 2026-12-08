import { Module, Global } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ScheduleModule } from '@nestjs/schedule';
import { EventEmitterModule } from '@nestjs/event-emitter';
import { HttpModule } from '@nestjs/axios';
import { ConfigModule } from '@nestjs/config';

import { ComplianceAutomationService } from './services/compliance-automation.service';
import { ComplianceAutomationController } from './controllers/compliance-automation.controller';

import {
  ComplianceProgramEntity,
  ComplianceControlEntity,
  ComplianceAssessmentEntity,
  ComplianceEvidenceEntity,
  ComplianceFindingEntity,
  AutomatedCheckEntity,
} from './entities/compliance-automation.entity';

import { AuditModule } from '../audit/audit.module';
import { NotificationsModule } from '../notifications/notifications.module';
import { AiMlPlatformModule } from '../ai-ml-platform/ai-ml-platform.module';
import { AdvancedComplianceModule } from '../compliance-advanced/compliance-advanced.module';
import { GdprModule } from '../gdpr/gdpr.module';
import { SoxModule } from '../sox-compliance/sox.module';

@Global()
@Module({
  imports: [
    TypeOrmModule.forFeature([
      ComplianceProgramEntity,
      ComplianceControlEntity,
      ComplianceAssessmentEntity,
      ComplianceEvidenceEntity,
      ComplianceFindingEntity,
      AutomatedCheckEntity,
    ]),
    ScheduleModule.forRoot(),
    EventEmitterModule.forRoot(),
    HttpModule,
    ConfigModule,
    AuditModule,
    NotificationsModule,
    AiMlPlatformModule,
    AdvancedComplianceModule,
    GdprModule,
    SoxModule,
  ],
  controllers: [ComplianceAutomationController],
  providers: [ComplianceAutomationService],
  exports: [
    ComplianceAutomationService,
    TypeOrmModule,
  ],
})
export class ComplianceAutomationEngineModule {}