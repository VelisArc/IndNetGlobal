import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ConfigModule } from '@nestjs/config';
import { MlPipelineService } from './ml-pipeline.service';
import { MlPipelineController } from './ml-pipeline.controller';
import { FeatureStoreService } from './feature-store.service';
import { PipelineOrchestratorService } from './pipeline-orchestrator.service';
import { ModelMonitoringService } from './model-monitoring.service';
import { MlflowIntegrationService } from './mlflow-integration.service';
import { KubeflowIntegrationService } from './kubeflow-integration.service';
import { AutoMLService } from '../ai-ml/services/automl/automl.service';
import { ModelVersioningService } from './model-versioning.service';
import { K8sClient } from './k8s-client';
import { Experiment, ExperimentRun, Model, ModelVersion, Deployment, FeatureSet, Pipeline, PipelineRun, ModelMonitor } from './entities';
import { AuthModule } from '../auth/auth.module';
import { IamModule } from '../iam/iam.module';
import { PlatformFlagsModule } from '../platform-flags/platform-flags.module';
import { NotificationsModule } from '../notifications/notifications.module';
import { AuditModule } from '../audit/audit.module';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      Experiment,
      ExperimentRun,
      Model,
      ModelVersion,
      Deployment,
      FeatureSet,
      Pipeline,
      PipelineRun,
      ModelMonitor,
    ]),
    ConfigModule,
    AuthModule,
    IamModule,
    PlatformFlagsModule,
    NotificationsModule,
    AuditModule,
  ],
  controllers: [MlPipelineController],
  providers: [
    MlPipelineService,
    FeatureStoreService,
    PipelineOrchestratorService,
    ModelMonitoringService,
    MlflowIntegrationService,
    KubeflowIntegrationService,
    AutoMLService,
    ModelVersioningService,
    K8sClient,
  ],
  exports: [
    MlPipelineService,
    FeatureStoreService,
    PipelineOrchestratorService,
    ModelMonitoringService,
    MlflowIntegrationService,
    KubeflowIntegrationService,
    AutoMLService,
    ModelVersioningService,
  ],
})
export class MlPipelineModule {}
