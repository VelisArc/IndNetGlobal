// @ts-nocheck
import { Module, forwardRef } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { EventEmitterModule } from '@nestjs/event-emitter';
import { ScheduleModule } from '@nestjs/schedule';

import {
  SpendCube,
  CategoryStrategy,
  SavingsTracking,
  MaverickSpendDetection,
  SpendForecast,
  SupplierConcentrationAnalysis,
  CategoryTaxonomy,
} from './entities/spend-analytics.entity';
import { SpendAnalyticsService } from './services/spend-analytics.service';
import { SpendAnalyticsController } from './controllers/spend-analytics.controller';
import { Organization } from '../iam/entities/organization.entity';
import { User } from '../iam/entities/user.entity';
import { PurchaseOrder } from '../procurement/entities/purchase-order.entity';
import { Invoice } from '../payment/entities';
import { RateContract } from '../procurement/entities/rate-contract.entity';
import { SupplierProfile } from '../public-profile/entities/supplier-profile.entity';
import { AuditModule } from '../audit/audit.module';
import { NotificationsModule } from '../notifications/notifications.module';
import { MLAnalyticsModule } from '../ml-analytics/ml-analytics.module';
import { SupplierIntelligenceModule } from '../supplier-intelligence/supplier-intelligence.module';
import { AuthModule } from '../auth/auth.module';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      SpendCube,
      CategoryStrategy,
      SavingsTracking,
      MaverickSpendDetection,
      SpendForecast,
      SupplierConcentrationAnalysis,
      CategoryTaxonomy,
      Organization,
      User,
      PurchaseOrder,
      Invoice,
      RateContract,
      SupplierProfile,
    ]),
    EventEmitterModule,
    ScheduleModule.forRoot(),
    AuditModule,
    NotificationsModule,
    forwardRef(() => MLAnalyticsModule),
    forwardRef(() => SupplierIntelligenceModule),
    AuthModule,
  ],
  controllers: [SpendAnalyticsController],
  providers: [SpendAnalyticsService],
  exports: [SpendAnalyticsService, TypeOrmModule],
})
export class SpendAnalyticsModule {}

export * from './spend-analytics.module';