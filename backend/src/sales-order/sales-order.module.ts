import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { InventoryModule } from '../inventory/inventory.module';
import {
  SalesOrder,
  SalesOrderEvent,
  SalesOrderItem,
  SalesReturn,
  SalesReturnItem,
} from './entities/sales-order.entity';
import { SalesOrderController } from './sales-order.controller';
import { SalesOrderService } from './sales-order.service';

/**
 * Order-to-cash workspace engine. Sales orders reserve stock on confirmation,
 * write outbound movements on shipment, track receivables and support
 * receipt-backed customer returns with disposition-aware restocking.
 */
@Module({
  imports: [
    InventoryModule,
    TypeOrmModule.forFeature([
      SalesOrder,
      SalesOrderItem,
      SalesOrderEvent,
      SalesReturn,
      SalesReturnItem,
    ]),
  ],
  controllers: [SalesOrderController],
  providers: [SalesOrderService],
  exports: [SalesOrderService],
})
export class SalesOrderModule {}
