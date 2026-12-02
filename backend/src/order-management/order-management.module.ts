import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AuditModule } from '../audit/audit.module';
import { InventoryItem, Warehouse } from '../inventory/entities';
import { InventoryModule } from '../inventory/inventory.module';
import { NotificationsModule } from '../notifications/notifications.module';
import { WebhooksModule } from '../webhooks/webhooks.module';
import {
  CustomerCreditProfile,
  CustomerOrder,
  CustomerOrderLine,
  CustomerReturn,
  FulfilmentWave,
  OrderAllocation,
  OrderEvent,
  WaveOrder,
} from './entities/order-management.entity';
import { OrderManagementController } from './order-management.controller';
import { OrderManagementService } from './order-management.service';

@Module({
  imports: [
    AuditModule,
    InventoryModule,
    NotificationsModule,
    WebhooksModule,
    TypeOrmModule.forFeature([
      CustomerOrder,
      CustomerOrderLine,
      OrderAllocation,
      OrderEvent,
      FulfilmentWave,
      WaveOrder,
      CustomerReturn,
      CustomerCreditProfile,
      InventoryItem,
      Warehouse,
    ]),
  ],
  controllers: [OrderManagementController],
  providers: [OrderManagementService],
  exports: [OrderManagementService],
})
export class OrderManagementModule {}
