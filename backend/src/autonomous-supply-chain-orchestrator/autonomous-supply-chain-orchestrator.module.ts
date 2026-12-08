import { Module, Global } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ScheduleModule } from '@nestjs/schedule';
import { EventEmitterModule } from '@nestjs/event-emitter';
import { HttpModule } from '@nestjs/axios';
import { ConfigModule } from '@nestjs/config';

import { AutonomousSupplyChainService } from './services/autonomous-supply-chain.service';
import { AutonomousSupplyChainController } from './controllers/autonomous-supply-chain.controller';

import {
  OrchestrationPlanEntity,
  OrchestrationDecisionEntity,
  OrchestrationActionEntity,
  OrchestrationExecutionEntity,
  SupplyChainStateEntity,
  OptimizationModelEntity,
  DigitalTwinScenarioEntity,
} from './entities/autonomous-supply-chain.entity';

import { AuditModule } from '../audit/audit.module';
import { NotificationsModule } from '../notifications/notifications.module';
import { AiMlPlatformModule } from '../ai-ml-platform/ai-ml-platform.module';
import { SupplyChainIntelligenceModule } from '../supply-chain-intelligence/supply-chain-intelligence.module';
import { InventoryOptimizationModule } from '../inventory-optimization/inventory-optimization.module';

@Global()
@Module({
  imports: [
    TypeOrmModule.forFeature([
      OrchestrationPlanEntity,
      OrchestrationDecisionEntity,
      OrchestrationActionEntity,
      OrchestrationExecutionEntity,
      SupplyChainStateEntity,
      OptimizationModelEntity,
      DigitalTwinScenarioEntity,
    ]),
    ScheduleModule.forRoot(),
    EventEmitterModule.forRoot(),
    HttpModule,
    ConfigModule,
    AuditModule,
    NotificationsModule,
    AiMlPlatformModule,
    SupplyChainIntelligenceModule,
    InventoryOptimizationModule,
  ],
  controllers: [AutonomousSupplyChainController],
  providers: [AutonomousSupplyChainService],
  exports: [
    AutonomousSupplyChainService,
    TypeOrmModule,
  ],
})
export class AutonomousSupplyChainOrchestratorModule {}