import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AuditModule } from '../audit/audit.module';
import {
  InventoryOptimizationPolicy,
  ReorderRecommendation,
  StockoutRisk,
  EoqCalculation,
} from './entities/index';
import { InventoryOptimizationController } from './inventory-optimization.controller';
import { InventoryOptimizationService } from './inventory-optimization.service';

@Module({
  imports: [
    AuditModule,
    TypeOrmModule.forFeature([
      InventoryOptimizationPolicy,
      ReorderRecommendation,
      StockoutRisk,
      EoqCalculation,
    ]),
  ],
  controllers: [InventoryOptimizationController],
  providers: [InventoryOptimizationService],
  exports: [InventoryOptimizationService],
})
export class InventoryOptimizationModule {}
