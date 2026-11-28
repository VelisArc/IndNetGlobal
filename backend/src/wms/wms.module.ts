import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Warehouse } from './entities/warehouse.entity';
import { WarehouseZone } from './entities/warehouse-zone.entity';
import { Location } from './entities/location.entity';
import { WMSInventory } from './entities/inventory.entity';
import { Wave } from './entities/wave.entity';
import { WaveTask } from './entities/wave-task.entity';
import { WmsService } from './wms.service';
import { WmsController } from './wms.controller';
import { IamModule } from '../iam/iam.module';
import { CatalogModule } from '../catalog/catalog.module';
import { InventoryModule } from '../inventory/inventory.module';
import { ProcurementModule } from '../procurement/procurement.module';
import { ShipmentModule } from '../shipment/shipment.module';
import { NotificationsModule } from '../notifications/notifications.module';
import { DocumentModule } from '../document/document.module';
import { AuditModule } from '../audit/audit.module';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      Warehouse,
      WarehouseZone,
      Location,
      WMSInventory,
      Wave,
      WaveTask,
    ]),
    IamModule,
    CatalogModule,
    InventoryModule,
    ProcurementModule,
    ShipmentModule,
    NotificationsModule,
    DocumentModule,
    AuditModule,
  ],
  controllers: [WmsController],
  providers: [WmsService],
  exports: [WmsService],
})
export class WmsModule {}