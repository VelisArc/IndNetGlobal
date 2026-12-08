import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ScheduleModule } from '@nestjs/schedule';
import { Organization } from '../iam/entities/organization.entity';
import { User } from '../iam/entities/user.entity';
import { SupplierProfile } from '../public-profile/entities/supplier-profile.entity';
import { Product } from '../catalog/entities/product.entity';
import { Warehouse, InventoryItem } from '../inventory/entities';
import { PurchaseOrder } from '../procurement/entities/purchase-order.entity';
import { InboundReceipt } from '../inbound/entities/inbound.entity';
import { Shipment } from '../shipment/entities/shipment.entity';
import { AuditModule } from '../audit/audit.module';
import {
  SCDTAlert,
  SCDTDashboard,
  SCDTNetworkEdge,
  SCDTNetworkNode,
  SCDTOptimizationRun,
  SCDTProductFlow,
  SCDTRealTimeState,
  SCDTSimulationScenario,
} from './entities/supply-chain-digital-twin.entity';
import { SupplyChainDigitalTwinController } from './supply-chain-digital-twin.controller';
import { SupplyChainDigitalTwinService } from './supply-chain-digital-twin.service';
import { AdvancedOptimizationService } from './services/advanced-optimization.service';

@Module({
  imports: [
    ScheduleModule.forRoot(),
    TypeOrmModule.forFeature([
      SCDTNetworkNode,
      SCDTNetworkEdge,
      SCDTProductFlow,
      SCDTSimulationScenario,
      SCDTRealTimeState,
      SCDTOptimizationRun,
      SCDTAlert,
      SCDTDashboard,
      Organization,
      User,
      SupplierProfile,
      Product,
      Warehouse,
      InventoryItem,
      PurchaseOrder,
      InboundReceipt,
      Shipment,
    ]),
    AuditModule,
  ],
  controllers: [SupplyChainDigitalTwinController],
  providers: [SupplyChainDigitalTwinService, AdvancedOptimizationService],
  exports: [SupplyChainDigitalTwinService, AdvancedOptimizationService],
})
export class SupplyChainDigitalTwinModule {}
