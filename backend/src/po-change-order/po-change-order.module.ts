import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AuditModule } from '../audit/audit.module';
import { ProcurementModule } from '../procurement/procurement.module';
import { PurchaseOrder } from '../procurement/entities/purchase-order.entity';
import { PoChangeOrder } from './entities/po-change-order.entity';
import { PoChangeOrderService } from './po-change-order.service';
import { PoChangeOrderController } from './po-change-order.controller';

/**
 * Purchase order change-order workflow.
 *
 * Raises a traceable amendment against an issued PO, routes it through an
 * independent approval, and applies accepted changes atomically. Guards reject
 * out-of-sequence transitions, self-approval and amendments to terminal POs.
 */
@Module({
  imports: [
    AuditModule,
    ProcurementModule,
    TypeOrmModule.forFeature([PoChangeOrder, PurchaseOrder]),
  ],
  controllers: [PoChangeOrderController],
  providers: [PoChangeOrderService],
  exports: [PoChangeOrderService],
})
export class PoChangeOrderModule {}
