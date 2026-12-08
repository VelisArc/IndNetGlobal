import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ScheduleModule } from '@nestjs/schedule';
import { HttpModule } from '@nestjs/axios';
import { EventEmitterModule } from '@nestjs/event-emitter';

import { AuditModule } from '../audit/audit.module';
import { NotificationsModule } from '../notifications/notifications.module';

import {
  AutoMLExperiment,
  AutoMLTrial,
  ModelExplainabilityJob,
  ModelExplainabilityCache,
  ABTest,
  ABTestVariant,
  ABTestAssignment,
  ABTestMetric,
  DistributedTrainingJob,
  TrainingCluster,
  TrainingJob,
  FeatureStoreAdvanced,
  FeatureView,
  FeatureService,
  ModelMonitoringJob,
  ModelMonitoringAlert,
} from './entities';

import { AIMLPlatformAdvancedService } from './services/ai-ml-platform-advanced.service';
import { AIMLPlatformAdvancedController } from './controllers/ai-ml-platform-advanced.controller';

@Module({
  imports: [
    ScheduleModule.forRoot(),
    HttpModule.register({ timeout: 30000, maxRedirects: 0 }),
    EventEmitterModule.forRoot(),
    TypeOrmModule.forFeature([
      AutoMLExperiment,
      AutoMLTrial,
      ModelExplainabilityJob,
      ModelExplainabilityCache,
      ABTest,
      ABTestVariant,
      ABTestAssignment,
      ABTestMetric,
      DistributedTrainingJob,
      TrainingCluster,
      TrainingJob,
      FeatureStoreAdvanced,
      FeatureView,
      FeatureService,
      ModelMonitoringJob,
      ModelMonitoringAlert,
    ]),
    AuditModule,
    NotificationsModule,
  ],
  controllers: [AIMLPlatformAdvancedController],
  providers: [AIMLPlatformAdvancedService],
  exports: [AIMLPlatformAdvancedService],
})
export class AIMLPlatformAdvancedModule {}