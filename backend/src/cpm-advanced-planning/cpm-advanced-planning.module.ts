import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AuditModule } from '../audit/audit.module';
import { ProcurementModule } from '../procurement/procurement.module';
import { InventoryModule } from '../inventory/inventory.module';
import { ForecastModule } from '../forecasting/forecasting.module';
import { NotificationModule } from '../notifications/notifications.module';
import { CPMAdvancedPlanningController } from './controllers/cpm-advanced-planning.controller';
import { CPMAdvancedPlanningService } from './services/cpm-advanced-planning.service';
import { SupplierDevelopmentModule } from '../supplier-development/supplier-development.module';
import { ContractManagementModule } from '../contract-management/contract-management.module';
import { SpendAnalyticsModule } from '../spend-analytics/spend-analytics.module';
import { AuditService } from '../audit/audit.service';
import { NotificationService } from '../notifications/services/notification.service';
import { ProcurementService } from '../procurement/procurement.service';

@Module({
  imports: [
    TypeOrmModule.forFeature([]),
    AuditModule,
    ProcurementModule,
    InventoryModule,
    ForecastModule,
    NotificationModule,
    SupplierDevelopmentModule,
    ContractManagementModule,
    SpendAnalyticsModule,
  ],
  controllers: [CPMAdvancedPlanningController],
  providers: [CPMAdvancedPlanningService, AuditService, NotificationService, ProcurementService],
  exports: [CPMAdvancedPlanningService],
})
export class CPMAdvancedPlanningModule {}