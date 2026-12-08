import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ThirdParty } from './entities/third-party.entity';
import { ThirdPartyAssessment } from './entities/third-party-assessment.entity';
import { ThirdPartyMonitoringEvent } from './entities/third-party-monitoring-event.entity';
import { ThirdPartyRemediation } from './entities/third-party-remediation.entity';
import { Organization } from '../iam/entities/organization.entity';
import { User } from '../iam/entities/user.entity';
import { ThirdPartyRiskManagementService } from './services/third-party-risk-management.service';
import { ThirdPartyRiskManagementController } from './controllers/third-party-risk-management.controller';
import { AuditModule } from '../audit/audit.module';
import { DomainEventsModule } from '../events/domain-events.module';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      ThirdParty,
      ThirdPartyAssessment,
      ThirdPartyMonitoringEvent,
      ThirdPartyRemediation,
      Organization,
      User,
    ]),
    AuditModule,
    DomainEventsModule,
  ],
  controllers: [ThirdPartyRiskManagementController],
  providers: [ThirdPartyRiskManagementService],
  exports: [ThirdPartyRiskManagementService, TypeOrmModule],
})
export class ThirdPartyRiskManagementModule {}
