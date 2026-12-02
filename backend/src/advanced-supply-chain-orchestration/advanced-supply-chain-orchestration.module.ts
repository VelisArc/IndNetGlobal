import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { SchedulerModule } from '@nestjs/schedule';
import { EventEmitterModule } from '@nestjs/event-emitter';

import {
  SupplyChainOrchestrationJob,
  SupplyChainConnection,
  SupplyChainNode,
  SupplyChainEdge,
  OrchestrationExecution,
  ExecutionStep,
  ResourceAllocation,
  SupplyChainSnapshot,
  ForecastInput,
  OptimizationResult,
} from './entities';

import { SupplyChainOrchestrationService } from './services/supply-chain-orchestration.service';
import { SupplyChainOrchestrationController } from './controllers/supply-chain-orchestration.controller';

import { AuditModule } from '../audit/audit.module';
import { NotificationsModule } from '../notifications/notifications.module';
import { AuthModule } from '../auth/auth.module';
import { ForecastingModule } from '../forecasting/forecasting.module';
import { InventoryModule } from '../inventory/inventory.module';
import { ProcurementModule } from '../procurement/procurement.module';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      SupplyChainOrchestrationJob,
      SupplyChainConnection,
      SupplyChainNode,
      SupplyChainEdge,
      OrchestrationExecution,
      ExecutionStep,
      ResourceAllocation,
      SupplyChainSnapshot,
      ForecastInput,
      OptimizationResult,
    ]),
    SchedulerModule.forRoot(),
    EventEmitterModule,
    AuditModule,
    NotificationsModule,
    AuthModule,
    ForecastingModule,
    InventoryModule,
    ProcurementModule,
  ],
  controllers: [SupplyChainOrchestrationController],
  providers: [SupplyChainOrchestrationService],
  exports: [SupplyChainOrchestrationService, TypeOrmModule],
})
export class AdvancedSupplyChainOrchestrationModule {}

export * from './entities';
export * from './services/supply-chain-orchestration.service';
export * from './controllers/supply-chain-orchestration.controller';