import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AuditModule } from '../audit/audit.module';
import { ProcurementModule } from '../procurement/procurement.module';
import { InventoryModule } from '../inventory/inventory.module';
import { ForecastingModule } from '../forecasting/forecasting.module';
import { NotificationsModule } from '../notifications/notifications.module';
import { CPMAdvancedPlanningController } from './controllers/cpm-advanced-planning.controller';
import { CPMAdvancedPlanningService } from './services/cpm-advanced-planning.service';
import { SupplierDevelopmentModule } from '../supplier-development/supplier-development.module';
import { SpendAnalyticsModule } from '../spend-analytics/spend-analytics.module';
import {
  CPMMRPlan,
  CPMProductionSchedule,
  CPMCapacityPlan,
  CPMDemandPlan,
  CPMBoMLine,
} from './entities';
import { InventoryItem } from '../inventory/entities';
import { DemandForecast } from '../forecasting/entities/demand-forecast.entity';
import { User } from '../iam/entities/user.entity';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      CPMMRPlan,
      CPMProductionSchedule,
      CPMCapacityPlan,
      CPMDemandPlan,
      CPMBoMLine,
      InventoryItem,
      DemandForecast,
      User,
    ]),
    AuditModule,
    ProcurementModule,
    InventoryModule,
    ForecastingModule,
    NotificationsModule,
    SupplierDevelopmentModule,
    SpendAnalyticsModule,
  ],
  controllers: [CPMAdvancedPlanningController],
  providers: [CPMAdvancedPlanningService],
  exports: [CPMAdvancedPlanningService],
})
export class CPMAdvancedPlanningModule {}