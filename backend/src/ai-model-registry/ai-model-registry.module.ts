import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AiModelRegistryService } from './ai-model-registry.service';
import { AiModelRegistryController } from './ai-model-registry.controller';
import { ModelEntity } from './entities/model.entity';
import { ModelVersionEntity } from './entities/model-version.entity';
import { ModelArtifactEntity } from './entities/model-artifact.entity';
import { ModelDeploymentEntity } from './entities/model-deployment.entity';
import { ModelMetricsEntity } from './entities/model-metrics.entity';
import { ModelExperimentEntity } from './entities/model-experiment.entity';
import { ModelLineageEntity } from './entities/model-lineage.entity';
import { ModelRegistryEventEmitter } from './events/model-registry.events';
import { ModelValidationService } from './services/model-validation.service';
import { ModelPromotionService } from './services/model-promotion.service';
import { ModelMonitoringService } from './services/model-monitoring.service';
import { ModelComparisonService } from './services/model-comparison.service';
import { AbTestService } from './services/ab-test.service';
import { ModelGovernanceService } from './services/model-governance.service';
import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AiModelRegistryService } from './ai-model-registry.service';
import { AiModelRegistryEnhancedService } from './ai-model-registry.enhanced.service';
import { AiModelRegistryController } from './ai-model-registry.controller';
import { AiModelRegistryEnhancedController } from './ai-model-registry-enhanced.controller';
import { ModelEntity } from './entities/model.entity';
import { ModelVersionEntity } from './entities/model-version.entity';
import { ModelArtifactEntity } from './entities/model-artifact.entity';
import { ModelDeploymentEntity } from './entities/model-deployment.entity';
import { ModelMetricsEntity } from './entities/model-metrics.entity';
import { ModelExperimentEntity } from './entities/model-experiment.entity';
import { ModelLineageEntity } from './entities/model-lineage.entity';
import { ModelRegistryEventEmitter } from './events/model-registry.events';
import { ModelValidationService } from './services/model-validation.service';
import { ModelPromotionService } from './services/model-promotion.service';
import { ModelMonitoringService } from './services/model-monitoring.service';
import { ModelComparisonService } from './services/model-comparison.service';
import { AbTestService } from './services/ab-test.service';
import { ModelGovernanceService } from './services/model-governance.service';
import { AuditModule } from '../audit/audit.module';
import { NotificationsModule } from '../notifications/notifications.module';
import { DomainEventsModule } from '../events/domain-events.module';
import { ScheduleModule } from '@nestjs/schedule';
import { EventEmitterModule } from '@nestjs/event-emitter';
import { HttpModule } from '@nestjs/axios';
import { ConfigModule } from '@nestjs/config';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      ModelEntity,
      ModelVersionEntity,
      ModelArtifactEntity,
      ModelDeploymentEntity,
      ModelMetricsEntity,
      ModelExperimentEntity,
      ModelLineageEntity,
    ]),
    AuditModule,
    NotificationsModule,
    DomainEventsModule,
    ScheduleModule.forRoot(),
    EventEmitterModule,
    HttpModule,
    ConfigModule,
  ],
  controllers: [AiModelRegistryController, AiModelRegistryEnhancedController],
  providers: [
    AiModelRegistryService,
    AiModelRegistryEnhancedService,
    ModelRegistryEventEmitter,
    ModelValidationService,
    ModelPromotionService,
    ModelMonitoringService,
    ModelComparisonService,
    AbTestService,
    ModelGovernanceService,
  ],
  exports: [
    AiModelRegistryService,
    AiModelRegistryEnhancedService,
    ModelValidationService,
    ModelPromotionService,
    ModelMonitoringService,
    ModelComparisonService,
    AbTestService,
    ModelGovernanceService,
  ],
})
export class AiModelRegistryModule {}
