// @ts-nocheck
import { Module, forwardRef } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { EventEmitterModule } from '@nestjs/event-emitter';
import { ScheduleModule } from '@nestjs/schedule';

import {
  AssetHealthMonitoring,
  FailurePrediction,
  MaintenanceOptimization,
  SparePartsOptimization,
  PredictiveWorkOrder,
  AssetReliabilityAnalysis,
} from './entities/predictive-maintenance.entity';
import { Organization } from '../iam/entities/organization.entity';
import { User } from '../iam/entities/user.entity';
import { Asset } from '../assets/entities/asset.entity';
import { AuditModule } from '../audit/audit.module';
import { NotificationsModule } from '../notifications/notifications.module';
import { MLAnalyticsModule } from '../ml-analytics/ml-analytics.module';
import { AssetsModule } from '../assets/assets.module';
import { AuthModule } from '../auth/auth.module';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      AssetHealthMonitoring,
      FailurePrediction,
      MaintenanceOptimization,
      SparePartsOptimization,
      PredictiveWorkOrder,
      AssetReliabilityAnalysis,
      Organization,
      User,
      Asset,
    ]),
    EventEmitterModule,
    ScheduleModule.forRoot(),
    AuditModule,
    NotificationsModule,
    forwardRef(() => MLAnalyticsModule),
    forwardRef(() => AssetsModule),
    AuthModule,
  ],
  controllers: [],
  providers: [],
  exports: [TypeOrmModule],
})
export class PredictiveMaintenanceModule {}

export * from './predictive-maintenance.module';