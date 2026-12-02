import { Module, Global } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ScheduleModule } from '@nestjs/schedule';
import { EventEmitterModule } from '@nestjs/event-emitter';

import { SecuritySiemService } from './services/security-siem.service';
import { SecuritySiemController } from './controllers/security-siem.controller';

import {
  SecurityEventEntity,
  AlertEntity,
  AlertNoteEntity,
  AlertTimelineEntity,
  RuleEntity,
  RuleExecutionEntity,
  CaseEntity,
  CaseActivityEntity,
  CaseEvidenceEntity,
  ThreatIntelEntity,
  AssetEntity,
  VulnerabilityEntity,
  ComplianceFrameworkEntity,
  ComplianceControlEntity,
  IncidentEntity,
  IncidentTimelineEntity,
} from './entities/security-siem.entity';

import { AuthModule } from '../auth/auth.module';
import { NotificationsModule } from '../notifications/notifications.module';

@Global()
@Module({
  imports: [
    TypeOrmModule.forFeature([
      SecurityEventEntity,
      AlertEntity,
      AlertNoteEntity,
      AlertTimelineEntity,
      RuleEntity,
      RuleExecutionEntity,
      CaseEntity,
      CaseActivityEntity,
      CaseEvidenceEntity,
      ThreatIntelEntity,
      AssetEntity,
      VulnerabilityEntity,
      ComplianceFrameworkEntity,
      ComplianceControlEntity,
      IncidentEntity,
      IncidentTimelineEntity,
    ]),
    ScheduleModule.forRoot(),
    EventEmitterModule.forRoot(),
    AuthModule,
    NotificationsModule,
  ],
  controllers: [SecuritySiemController],
  providers: [SecuritySiemService],
  exports: [
    SecuritySiemService,
    TypeOrmModule,
  ],
})
export class SecuritySiemModule {}