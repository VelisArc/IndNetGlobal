import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { EventEmitterModule } from '@nestjs/event-emitter';
import {
  ModelRegistry,
  ModelVersion,
  ModelDeployment,
  ModelDeploymentMetric,
  ModelDeploymentLog,
} from './entities/model-registry.entity';
import {
  ModelMonitoringAlert,
  DriftDetectionResult,
  ModelMonitoringConfig,
  ModelPerformanceSnapshot,
} from './entities/monitoring.entity';
import {
  ModelExplainabilityReport,
  ModelFairnessReport,
  FairnessMetric,
  ExplainabilityConfig,
  FairnessConfig,
} from './entities/explainability.entity';
import {
  ModelAuditLog,
  ModelPrivacyRecord,
  DataCatalogEntry,
  ModelDataLineage,
  ComplianceFramework,
  ComplianceAssessment,
} from './entities/audit-privacy.entity';
import { ModelRegistryService } from './services/model-registry.service';
import { MonitoringService } from './services/monitoring.service';
import { ExplainabilityService } from './services/explainability.service';
import { AuditService } from './services/audit.service';
import { AiGovernanceController } from './ai-governance.controller';
import { Organization } from '../iam/entities/organization.entity';
import { AiMlModule } from '../ai-ml/ai-ml.module';
import { DocumentModule } from '../document/document.module';
import { NotificationsModule } from '../notifications/notifications.module';
import { AuditModule } from '../audit/audit.module';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      ModelRegistry,
      ModelVersion,
      ModelDeployment,
      ModelDeploymentMetric,
      ModelDeploymentLog,
      ModelMonitoringAlert,
      DriftDetectionResult,
      ModelMonitoringConfig,
      ModelPerformanceSnapshot,
      ModelExplainabilityReport,
      ModelFairnessReport,
      FairnessMetric,
      ExplainabilityConfig,
      FairnessConfig,
      ModelAuditLog,
      ModelPrivacyRecord,
      DataCatalogEntry,
      ModelDataLineage,
      ComplianceFramework,
      ComplianceAssessment,
      Organization,
    ]),
    EventEmitterModule,
    AiMlModule,
    DocumentModule,
    NotificationsModule,
    AuditModule,
  ],
  controllers: [AiGovernanceController],
  providers: [
    ModelRegistryService,
    MonitoringService,
    ExplainabilityService,
    AuditService,
  ],
  exports: [
    ModelRegistryService,
    MonitoringService,
    ExplainabilityService,
    AuditService,
  ],
})
export class AiGovernanceModule {}