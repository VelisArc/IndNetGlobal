import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AuditModule } from '../audit/audit.module';
import { OrderItem } from '../procurement/entities/order-item.entity';
import { PurchaseOrder } from '../procurement/entities/purchase-order.entity';
import { SupplierDiversityModule } from '../supplier-diversity/supplier-diversity.module';
import { SourcingBid } from './entities/sourcing-bid.entity';
import { SourcingRfx } from './entities/sourcing-rfx.entity';
import { SourcingController } from './sourcing.controller';
import { SourcingService } from './sourcing.service';

@Module({
  imports: [
    AuditModule,
    SupplierDiversityModule,
    TypeOrmModule.forFeature([
      SourcingRfx,
      SourcingBid,
      PurchaseOrder,
      OrderItem,
    ]),
  ],
  controllers: [SourcingController],
  providers: [SourcingService],
  exports: [SourcingService],
})
export class SourcingModule {}
