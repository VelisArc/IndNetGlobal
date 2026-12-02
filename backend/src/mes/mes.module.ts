import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ScheduleModule } from '@nestjs/schedule';
import { EventEmitterModule } from '@nestjs/event-emitter';
import { Organization } from '../iam/entities/organization.entity';
import { User } from '../iam/entities/user.entity';
import { Product } from '../catalog/entities/product.entity';
import { Warehouse, InventoryItem } from '../inventory/entities';
import { AuditModule } from '../audit/audit.module';
import { NotificationsModule } from '../notifications/notifications.module';
import { InventoryModule } from '../inventory/inventory.module';
import {
  WorkOrder,
  Routing,
  RoutingStep,
  WorkCenter,
  WorkCenterCalendar,
  WorkOrderRouting,
  WorkOrderOperation,
  WorkOrderMaterial,
  OperationMaterial,
  MaterialTransaction,
  WorkOrderLabor,
  OperationLabor,
  QualityInspection,
  OeeRecord,
  DowntimeEvent,
} from './entities/mes.entity';
import { MesController } from './mes.controller';
import { MesService } from './mes.service';

@Module({
  imports: [
    ScheduleModule.forRoot(),
    EventEmitterModule.forRoot(),
    TypeOrmModule.forFeature([
      WorkOrder,
      Routing,
      RoutingStep,
      WorkCenter,
      WorkCenterCalendar,
      WorkOrderRouting,
      WorkOrderOperation,
      WorkOrderMaterial,
      OperationMaterial,
      MaterialTransaction,
      WorkOrderLabor,
      OperationLabor,
      QualityInspection,
      OeeRecord,
      DowntimeEvent,
      Organization,
      User,
      Product,
      Warehouse,
      InventoryItem,
    ]),
    AuditModule,
    NotificationsModule,
    InventoryModule,
  ],
  controllers: [MesController],
  providers: [MesService],
  exports: [MesService],
})
export class MesModule {}
