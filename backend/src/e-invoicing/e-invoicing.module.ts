import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AuditModule } from '../audit/audit.module';
import { WebhooksModule } from '../webhooks/webhooks.module';
import { PurchaseOrder } from '../procurement/entities/purchase-order.entity';
import { OrderItem } from '../procurement/entities/order-item.entity';
import { Einvoice } from './entities/e-invoice.entity';
import { EinvoiceIrn } from './entities/e-invoice-irn.entity';
import { EwayBill } from './entities/e-way-bill.entity';
import { GstrReturn } from './entities/gstr-return.entity';
import { EinvoicingController } from './e-invoicing.controller';
import { EinvoicingService } from './e-invoicing.service';

@Module({
  imports: [
    AuditModule,
    WebhooksModule,
    TypeOrmModule.forFeature([
      Einvoice,
      EinvoiceIrn,
      EwayBill,
      GstrReturn,
      PurchaseOrder,
      OrderItem,
    ]),
  ],
  controllers: [EinvoicingController],
  providers: [EinvoicingService],
  exports: [EinvoicingService],
})
export class EinvoicingModule {}
