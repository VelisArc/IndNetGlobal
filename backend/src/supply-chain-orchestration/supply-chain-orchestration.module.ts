import { Module, forwardRef } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { EventEmitterModule } from '@nestjs/event-emitter';
import { ScheduleModule } from '@nestjs/schedule';

import { SupplyChainNode } from './entities/supply-chain-node.entity';
import { SupplyChainEdge } from './entities/supply-chain-edge.entity';
import { SupplyChainEvent } from './entities/supply-chain-event.entity';
import { SupplyChainOrchestration } from './entities/supply-chain-orchestration.entity';
import { SupplyChainVisualization } from './entities/supply-chain-visualization.entity';
import { Organization } from '../iam/entities/organization.entity';
import { User } from '../iam/entities/user.entity';

import { SupplyChainOrchestrationService } from './services/supply-chain-orchestration.service';
import { SupplyChainOrchestrationController } from './controllers/supply-chain-orchestration.controller';

import { ProcurementModule } from '../procurement/procurement.module';
import { InventoryModule } from '../inventory/inventory.module';
import { AnalyticsModule } from '../analytics/analytics.module';
import { AuditModule } from '../audit/audit.module';
import { NotificationsModule } from '../notifications/notifications.module';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      SupplyChainNode,
      SupplyChainEdge,
      SupplyChainEvent,
      SupplyChainOrchestration,
      SupplyChainVisualization,
      Organization,
      User,
    ]),
    EventEmitterModule,
    ScheduleModule.forRoot(),
    AuditModule,
    NotificationsModule,
    forwardRef(() => ProcurementModule),
    forwardRef(() => InventoryModule),
    forwardRef(() => AnalyticsModule),
  ],
  controllers: [SupplyChainOrchestrationController],
  providers: [SupplyChainOrchestrationService],
  exports: [SupplyChainOrchestrationService, TypeOrmModule],
})
export class SupplyChainOrchestrationModule {}