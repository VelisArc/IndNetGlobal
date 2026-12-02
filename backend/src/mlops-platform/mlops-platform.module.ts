import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { HttpModule } from '@nestjs/axios';
import { ScheduleModule } from '@nestjs/schedule';

import {
  MLModel,
  MLExperiment,
  MLRun,
  MLModelDeployment,
  MLFeatureStore,
  MLPipeline,
  MLPipelineRun,
  MLModelMonitoring,
  MLABTest,
  MLModelRegistry,
  MLComputeResource,
} from './entities';

import { MLOpsPlatformService } from './mlops-platform.service';
import { MLOpsPlatformController } from './mlops-platform.controller';
import { AuditModule } from '../audit/audit.module';
import { NotificationsModule } from '../notifications/notifications.module';
import { AuthModule } from '../auth/auth.module';
import { AdvancedAnalyticsPlatformModule } from '../advanced-analytics-platform/advanced-analytics-platform.module';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      MLModel,
      MLExperiment,
      MLRun,
      MLModelDeployment,
      MLFeatureStore,
      MLPipeline,
      MLPipelineRun,
      MLModelMonitoring,
      MLABTest,
      MLModelRegistry,
      MLComputeResource,
    ]),
    HttpModule,
    ScheduleModule.forRoot(),
    AuditModule,
    NotificationsModule,
    AuthModule,
    AdvancedAnalyticsPlatformModule,
  ],
  controllers: [MLOpsPlatformController],
  providers: [MLOpsPlatformService],
  exports: [MLOpsPlatformService],
})
export class MLOpsPlatformModule {}