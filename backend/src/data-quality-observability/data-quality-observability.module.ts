import { Module, Global } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ScheduleModule } from '@nestjs/schedule';
import { EventEmitterModule } from '@nestjs/event-emitter';
import { HttpModule } from '@nestjs/axios';
import { ConfigModule } from '@nestjs/config';

import { DataQualityService } from './services/data-quality.service';
import { DataQualityController } from './controllers/data-quality.controller';

import {
  DataAssetEntity,
  QualityRuleEntity,
  QualityCheckResultEntity,
  DataLineageEntity,
  DataQualityIncidentEntity,
  AnomalyDetectionModelEntity,
  DataContractEntity,
  QualityDashboardEntity,
} from './entities/data-quality.entity';

import { AuditModule } from '../audit/audit.module';
import { NotificationsModule } from '../notifications/notifications.module';
import { AiMlPlatformModule } from '../ai-ml-platform/ai-ml-platform.module';
import { MlFeatureStoreAdvancedModule } from '../ml-feature-store-advanced/ml-feature-store-advanced.module';
import { DataGovernanceModule } from '../data-governance/data-governance.module';

@Global()
@Module({
  imports: [
    TypeOrmModule.forFeature([
      DataAssetEntity,
      QualityRuleEntity,
      QualityCheckResultEntity,
      DataLineageEntity,
      DataQualityIncidentEntity,
      AnomalyDetectionModelEntity,
      DataContractEntity,
      QualityDashboardEntity,
    ]),
    ScheduleModule.forRoot(),
    EventEmitterModule.forRoot(),
    HttpModule,
    ConfigModule,
    AuditModule,
    NotificationsModule,
    AiMlPlatformModule,
    MlFeatureStoreAdvancedModule,
    DataGovernanceModule,
  ],
  controllers: [DataQualityController],
  providers: [DataQualityService],
  exports: [
    DataQualityService,
    TypeOrmModule,
  ],
})
export class DataQualityObservabilityModule {}