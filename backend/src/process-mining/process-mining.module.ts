import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import {
  Process,
  EventLog,
  ProcessVariant,
  ConformanceCheck,
  Bottleneck,
  AutomationOpportunity,
} from './entities/process-mining.entity';
import { ProcessModelEntity } from './entities/process-model.entity';
import { ProcessInstanceEntity } from './entities/process-instance.entity';
import { ProcessEventEntity } from './entities/process-event.entity';
import { ProcessVariantEntity } from './entities/process-variant.entity';
import { ProcessAnalyticsEntity } from './entities/process-analytics.entity';
import { Organization } from '../iam/entities/organization.entity';
import { User } from '../iam/entities/user.entity';
import { AuditModule } from '../audit/audit.module';
import { NotificationsModule } from '../notifications/notifications.module';
import { AuthModule } from '../auth/auth.module';
import { ProcessMiningController } from './process-mining.controller';
import { ProcessMiningService } from './process-mining.service';
import { DiscoveryService } from './services/discovery.service';
import { ConformanceService } from './services/conformance.service';
import { EnhancementService } from './services/enhancement.service';
import { VariantAnalysisService } from './services/variant-analysis.service';
import { PerformanceAnalysisService } from './services/performance-analysis.service';
import { RootCauseAnalysisService } from './services/root-cause-analysis.service';
import { AutomationDiscoveryService } from './services/automation-discovery.service';
import { ProcessMiningOrganizationGuard } from './process-mining-organization.guard';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      Process,
      EventLog,
      ProcessVariant,
      ConformanceCheck,
      Bottleneck,
      AutomationOpportunity,
      ProcessModelEntity,
      ProcessInstanceEntity,
      ProcessEventEntity,
      ProcessVariantEntity,
      ProcessAnalyticsEntity,
      Organization,
      User,
    ]),
    AuditModule,
    NotificationsModule,
    AuthModule,
  ],
  controllers: [ProcessMiningController],
  providers: [
    ProcessMiningService,
    DiscoveryService,
    ConformanceService,
    EnhancementService,
    VariantAnalysisService,
    PerformanceAnalysisService,
    RootCauseAnalysisService,
    AutomationDiscoveryService,
    ProcessMiningOrganizationGuard,
  ],
  exports: [ProcessMiningService],
})
export class ProcessMiningModule {}
