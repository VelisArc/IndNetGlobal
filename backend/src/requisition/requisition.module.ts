import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AuditModule } from '../audit/audit.module';
import { OrderItem } from '../procurement/entities/order-item.entity';
import { PurchaseOrder } from '../procurement/entities/purchase-order.entity';
import {
  PurchaseRequisition,
  PurchaseRequisitionItem,
} from './entities/requisition.entity';
import { RequisitionController } from './requisition.controller';
import { RequisitionService } from './requisition.service';

/**
 * Purchase requisition workflow: internal demand intake, independent approval
 * and atomic conversion into a traceable purchase order.
 */
@Module({
  imports: [
    AuditModule,
    TypeOrmModule.forFeature([
      PurchaseRequisition,
      PurchaseRequisitionItem,
      PurchaseOrder,
      OrderItem,
    ]),
  ],
  controllers: [RequisitionController],
  providers: [RequisitionService],
  exports: [RequisitionService],
})
export class RequisitionModule {}
