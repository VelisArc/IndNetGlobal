import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AuditModule } from '../audit/audit.module';
import { ProcurementModule } from '../procurement/procurement.module';
import { InventoryItem, InventoryMovement, Warehouse } from '../inventory/entities';
import { User } from '../iam/entities/user.entity';
import { NotificationsModule } from '../notifications/notifications.module';
import {
  DemandForecast,
  ForecastingPolicy,
  ReorderRecommendation,
} from './entities';
import { ForecastingController } from './forecasting.controller';
import { ForecastingSchedulerService } from './forecasting-scheduler.service';
import { ForecastingService } from './forecasting.service';
import { ForecastingAdvancedService } from './forecasting-advanced.service';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      DemandForecast,
      ForecastingPolicy,
      ReorderRecommendation,
      InventoryItem,
      InventoryMovement,
      Warehouse,
      User,
    ]),
    AuditModule,
    ProcurementModule,
    NotificationsModule,
  ],
  controllers: [ForecastingController],
  providers: [ForecastingService, ForecastingAdvancedService, ForecastingSchedulerService],
  exports: [ForecastingService, ForecastingAdvancedService],
})
export class ForecastingModule {}