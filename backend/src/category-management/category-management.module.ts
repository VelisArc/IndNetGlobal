import { Module, forwardRef } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ScheduleModule } from '@nestjs/schedule';
import { EventEmitterModule } from '@nestjs/event-emitter';

import { CategoryManagementService } from './services/category-management.service';
import { CategoryManagementController } from './controllers/category-management.controller';
import {
  Category,
  CategoryStrategy,
  CategoryInitiative,
  CategoryInitiativeMilestone,
  CategoryInitiativeRisk,
  CategoryInitiativeDependency,
  CategoryTaxonomy,
  CategoryBenchmark,
  CategoryMarketIntelligence,
  CategoryRiskAssessment,
  CategorySavingsTracker,
} from './entities/index';
import { AuthModule } from '../auth/auth.module';
import { IamModule } from '../iam/iam.module';
import { AuditModule } from '../audit/audit.module';
import { NotificationsModule } from '../notifications/notifications.module';
import { AiModule } from '../ai/ai.module';
import { SpendAnalyticsModule } from '../spend-analytics/spend-analytics.module';
import { SupplierIntelligenceModule } from '../supplier-intelligence/supplier-intelligence.module';
import { CatalogModule } from '../catalog/catalog.module';
import { ProcurementModule } from '../procurement/procurement.module';
import { AnalyticsModule } from '../analytics/analytics.module';
import { ActivityModule } from '../activity/activity.module';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      Category,
      CategoryStrategy,
      CategoryInitiative,
      CategoryInitiativeMilestone,
      CategoryInitiativeRisk,
      CategoryInitiativeDependency,
      CategoryTaxonomy,
      CategoryBenchmark,
      CategoryMarketIntelligence,
      CategoryRiskAssessment,
      CategorySavingsTracker,
    ]),
    ScheduleModule.forRoot(),
    EventEmitterModule.forRoot(),
    forwardRef(() => AuthModule),
    forwardRef(() => IamModule),
    forwardRef(() => AuditModule),
    forwardRef(() => NotificationsModule),
    forwardRef(() => AiModule),
    forwardRef(() => SpendAnalyticsModule),
    forwardRef(() => SupplierIntelligenceModule),
    forwardRef(() => CatalogModule),
    forwardRef(() => ProcurementModule),
    forwardRef(() => AnalyticsModule),
    forwardRef(() => ActivityModule),
  ],
  controllers: [CategoryManagementController],
  providers: [CategoryManagementService],
  exports: [CategoryManagementService],
})
export class CategoryManagementModule {}