import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ScheduleModule } from '@nestjs/schedule';
import {
  DigitalTwinEntity,
  TwinEntity,
  TwinConnection,
  Simulation,
  SimulationStep,
  TwinSensor,
  SensorReading,
  Scenario,
  Optimization,
} from './entities/digital-twin.entity';
import { DigitalTwinAssetEntity } from './entities/digital-twin-asset.entity';
import { DigitalTwinSimulationEntity } from './entities/digital-twin-simulation.entity';
import { DigitalTwinTelemetryEntity, DigitalTwinTelemetryAggregateEntity } from './entities/digital-twin-telemetry.entity';
import { Organization } from '../iam/entities/organization.entity';
import { User } from '../iam/entities/user.entity';
import { Product } from '../catalog/entities/product.entity';
import { Warehouse } from '../wms/entities/warehouse.entity';
import { SupplierProfile } from '../public-profile/entities/supplier-profile.entity';
import { Warehouse as InventoryWarehouse, InventoryItem } from '../inventory/entities';
import { PurchaseOrder } from '../procurement/entities/purchase-order.entity';
import { OrderItem } from '../procurement/entities/order-item.entity';
import { Shipment } from '../shipment/entities/shipment.entity';
import { DemandForecast } from '../demand-planning/entities/demand-forecast.entity';
import { WorkCenter } from '../manufacturing/entities/work-center.entity';
import { AuditModule } from '../audit/audit.module';
import { NotificationsModule } from '../notifications/notifications.module';
import { PublicProfileModule } from '../public-profile/public-profile.module';
import { CatalogModule } from '../catalog/catalog.module';
import { WmsModule } from '../wms/wms.module';
import { InventoryModule } from '../inventory/inventory.module';
import { ManufacturingModule } from '../manufacturing/manufacturing.module';
import { IoTIntegrationModule } from '../iot-integration/iot-integration.module';
import { AiMlModule } from '../ai-ml/ai-ml.module';
import { AdvancedAnalyticsModule } from '../advanced-analytics/advanced-analytics.module';
import { ProcurementModule } from '../procurement/procurement.module';
import { ShipmentModule } from '../shipment/shipment.module';
import { DemandPlanningModule } from '../demand-planning/demand-planning.module';
import { EntitlementsModule } from '../entitlements/entitlements.module';
import { DigitalTwinService } from './digital-twin.service';
import { SupplyChainDigitalTwinService } from './services/supply-chain-digital-twin.service';
import { DigitalTwinController } from './digital-twin.controller';
import { SupplyChainDigitalTwinController } from './supply-chain-digital-twin.controller';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      DigitalTwinEntity,
      TwinEntity,
      TwinConnection,
      Simulation,
      SimulationStep,
      TwinSensor,
      SensorReading,
      Scenario,
      Optimization,
      DigitalTwinAssetEntity,
      DigitalTwinSimulationEntity,
      DigitalTwinTelemetryEntity,
      DigitalTwinTelemetryAggregateEntity,
      Organization,
      User,
      Product,
      Warehouse,
      SupplierProfile,
      InventoryWarehouse,
      InventoryItem,
      PurchaseOrder,
      OrderItem,
      Shipment,
      DemandForecast,
      WorkCenter,
    ]),
    AuditModule,
    NotificationsModule,
    PublicProfileModule,
    CatalogModule,
    WmsModule,
    InventoryModule,
    ManufacturingModule,
    IoTIntegrationModule,
    AiMlModule,
    AdvancedAnalyticsModule,
    ProcurementModule,
    ShipmentModule,
    DemandPlanningModule,
    EntitlementsModule,
    ScheduleModule,
  ],
  controllers: [DigitalTwinController, SupplyChainDigitalTwinController],
  providers: [DigitalTwinService, SupplyChainDigitalTwinService],
  exports: [DigitalTwinService, SupplyChainDigitalTwinService],
})
export class DigitalTwinModule {}
