import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { MLModelService } from './services/ml-model.service';
import { MLModelController } from './controllers/ml-model.controller';
import { MLPipelineService } from './services/ml-pipeline.service';
import { MLPipelineController } from './controllers/ml-pipeline.controller';
import { MLExperimentService } from './services/ml-experiment.service';
import { MLExperimentController } from './controllers/ml-experiment.controller';
import { MLFeatureStoreService } from './services/ml-feature-store.service';
import { MLFeatureController } from './controllers/ml-feature.controller';
import { MLModel } from './entities/ml-model.entity';
import { MLModelVersion } from './entities/ml-model-version.entity';
import { MLExperiment, MLExperimentTrial, ExperimentMetric } from './entities/ml-experiment.entity';
import { MLPipeline, MLPipelineRun, MLPipelineStepRun, MLPipelineSchedule } from './entities/ml-pipeline.entity';
import { MLFeature, MLFeatureGroup, MLFeatureValue, MLFeatureServingEndpoint } from './entities/ml-feature-store.entity';
import { Organization } from '../iam/entities/organization.entity';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      MLModel,
      MLModelVersion,
      MLExperiment,
      MLExperimentTrial,
      ExperimentMetric,
      MLPipeline,
      MLPipelineRun,
      MLPipelineStepRun,
      MLPipelineSchedule,
      MLFeature,
      MLFeatureGroup,
      MLFeatureValue,
      MLFeatureServingEndpoint,
      Organization,
    ]),
  ],
  controllers: [
    MLModelController,
    MLPipelineController,
    MLExperimentController,
    MLFeatureController,
  ],
  providers: [
    MLModelService,
    MLPipelineService,
    MLExperimentService,
    MLFeatureStoreService,
  ],
  exports: [
    MLModelService,
    MLPipelineService,
    MLExperimentService,
    MLFeatureStoreService,
    TypeOrmModule,
  ],
})
export class AiMlPlatformModule {}