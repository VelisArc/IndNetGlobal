import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AuditModule } from '../audit/audit.module';
import { ProcurementModule } from '../procurement/procurement.module';
import { InventoryItem, InventoryMovement } from '../inventory/entities';
import {
  DemandForecast,
  ForecastingPolicy,
  ReorderRecommendation,
} from './entities';
import { ForecastingController } from './forecasting.controller';
import { ForecastingSchedulerService } from './forecasting-scheduler.service';
import { ForecastingService } from './forecasting.service';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      DemandForecast,
      ForecastingPolicy,
      ReorderRecommendation,
      InventoryItem,
      InventoryMovement,
    ]),
    AuditModule,
    ProcurementModule,
  ],
  controllers: [ForecastingController],
  providers: [ForecastingService, ForecastingSchedulerService],
  exports: [ForecastingService],
})
export class ForecastingModule {}