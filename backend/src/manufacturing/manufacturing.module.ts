import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ManufacturingService } from './manufacturing.service';
import { ManufacturingController } from './manufacturing.controller';
import {
  WorkOrderOperation,
  WorkOrderOperationLabor,
  WorkOrderOperationMaterial,
} from './entities/work-order-operation.entity';
import { WorkOrder } from './entities/work-order.entity';
import { WorkCenter, WorkCenterCapacity, WorkCenterMaintenance } from './entities/work-center.entity';
import {
  Routing,
  RoutingOperation,
  RoutingOperationResource,
} from './entities/routing.entity';
import {
  ProductionSchedule,
  ProductionScheduleEntry,
  CapacityRequirement,
} from './entities/production-schedule.entity';
import { Organization } from '../iam/entities/organization.entity';
import { Product } from '../catalog/entities/product.entity';
import { Warehouse } from '../wms/entities/warehouse.entity';
import { User } from '../iam/entities/user.entity';
import { BomItem } from '../procurement/entities/bom-item.entity';
import { InventoryItem } from '../inventory/entities';
import { AuditModule } from '../audit/audit.module';
import { NotificationsModule } from '../notifications/notifications.module';
import { InventoryModule } from '../inventory/inventory.module';
import { ProcurementModule } from '../procurement/procurement.module';
import { WmsModule } from '../wms/wms.module';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      WorkOrder,
      WorkOrderOperation,
      WorkOrderOperationLabor,
      WorkOrderOperationMaterial,
      WorkCenter,
      WorkCenterCapacity,
      WorkCenterMaintenance,
      Routing,
      RoutingOperation,
      RoutingOperationResource,
      ProductionSchedule,
      ProductionScheduleEntry,
      CapacityRequirement,
      Organization,
      Product,
      Warehouse,
      User,
      BomItem,
      InventoryItem,
    ]),
    AuditModule,
    NotificationsModule,
    InventoryModule,
    ProcurementModule,
    WmsModule,
  ],
  controllers: [ManufacturingController],
  providers: [ManufacturingService],
  exports: [ManufacturingService],
})
export class ManufacturingModule {}
