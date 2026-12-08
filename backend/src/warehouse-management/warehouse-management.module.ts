import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { HttpModule } from '@nestjs/axios';
import { ScheduleModule } from '@nestjs/schedule';

import {
  Warehouse,
  WarehouseZone,
  WarehouseLocation,
  WarehouseInventory,
  WarehouseMovement,
  WarehouseWave,
  WarehouseTask,
  WarehouseEquipment,
  WarehouseLabor,
  WarehouseKPIs,
} from './entities';

import { WarehouseManagementService } from './warehouse-management.service';
import { WarehouseManagementController } from './warehouse-management.controller';
import { AuditModule } from '../audit/audit.module';
import { NotificationsModule } from '../notifications/notifications.module';
import { AuthModule } from '../auth/auth.module';
import { Product } from '../catalog/entities/product.entity';
import { SupplierProfile } from '../public-profile/entities/supplier-profile.entity';
import { PurchaseOrder } from '../procurement/entities/purchase-order.entity';
import { InventoryModule } from '../inventory/inventory.module';
import { ProcurementModule } from '../procurement/procurement.module';
import { ShipmentModule } from '../shipment/shipment.module';
import { QualityModule } from '../quality/quality.module';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      Warehouse,
      WarehouseZone,
      WarehouseLocation,
      WarehouseInventory,
      WarehouseMovement,
      WarehouseWave,
      WarehouseTask,
      WarehouseEquipment,
      WarehouseLabor,
      WarehouseKPIs,
      Product,
      SupplierProfile,
      PurchaseOrder,
    ]),
    HttpModule,
    ScheduleModule.forRoot(),
    AuditModule,
    NotificationsModule,
    AuthModule,
    InventoryModule,
    ProcurementModule,
    ShipmentModule,
    QualityModule,
  ],
  controllers: [WarehouseManagementController],
  providers: [WarehouseManagementService],
  exports: [WarehouseManagementService],
})
export class WarehouseManagementModule {}