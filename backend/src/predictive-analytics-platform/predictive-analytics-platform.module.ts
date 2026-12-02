import { Module, forwardRef } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ScheduleModule } from '@nestjs/schedule';
import { EventEmitterModule } from '@nestjs/event-emitter';
import { BullModule } from '@nestjs/bullmq';

import { PredictiveAnalyticsController } from './predictive-analytics.controller';
import { PredictiveAnalyticsService } from './services/predictive-analytics.service';
import { PredictiveAnalyticsProcessor, PredictiveAnalyticsScheduledProcessor } from './processors/predictive-analytics.processor';

import {
  PredictiveModel,
  ModelTrainingRun,
  ModelPrediction,
  DemandForecast,
  SpendPrediction,
  SupplierRiskPrediction,
  AnomalyDetection,
  PriceOptimizationRecommendation,
  LeadTimePrediction,
  InventoryOptimizationRecommendation,
  ModelPerformanceTracking,
  WhatIfScenario,
  PredictiveAlert,
} from './entities/predictive-model.entity';

import { AuthModule } from '../auth/auth.module';
import { IamModule } from '../iam/iam.module';
import { AuditModule } from '../audit/audit.module';
import { NotificationsModule } from '../notifications/notifications.module';
import { ActivityModule } from '../activity/activity.module';
import { ProcurementModule } from '../procurement/procurement.module';
import { InventoryModule } from '../inventory/inventory.module';
import { SupplierIntelligenceModule } from '../supplier-intelligence/supplier-intelligence.module';
import { CatalogModule } from '../catalog/catalog.module';
import { UtilsModule } from '../utils/utils.module';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      PredictiveModel,
      ModelTrainingRun,
      ModelPrediction,
      DemandForecast,
      SpendPrediction,
      SupplierRiskPrediction,
      AnomalyDetection,
      PriceOptimizationRecommendation,
      LeadTimePrediction,
      InventoryOptimizationRecommendation,
      ModelPerformanceTracking,
      WhatIfScenario,
      PredictiveAlert,
    ]),
    ScheduleModule.forRoot(),
    EventEmitterModule.forRoot(),
    BullModule.registerQueue(
      {
        name: 'predictive-analytics',
        defaultJobOptions: {
          removeOnComplete: 100,
          removeOnFail: 50,
          attempts: 3,
          backoff: { type: 'exponential', delay: 5000 },
        },
      },
      {
        name: 'predictive-analytics-scheduled',
        defaultJobOptions: {
          removeOnComplete: 50,
          removeOnFail: 20,
          attempts: 2,
          backoff: { type: 'exponential', delay: 10000 },
        },
      },
    ),
    forwardRef(() => AuthModule),
    forwardRef(() => IamModule),
    forwardRef(() => AuditModule),
    forwardRef(() => NotificationsModule),
    forwardRef(() => ActivityModule),
    forwardRef(() => ProcurementModule),
    forwardRef(() => InventoryModule),
    forwardRef(() => SupplierIntelligenceModule),
    forwardRef(() => CatalogModule),
    forwardRef(() => UtilsModule),
  ],
  controllers: [PredictiveAnalyticsController],
  providers: [PredictiveAnalyticsService, PredictiveAnalyticsProcessor, PredictiveAnalyticsScheduledProcessor],
  exports: [PredictiveAnalyticsService],
})
export class PredictiveAnalyticsPlatformModule {}