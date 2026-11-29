import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AuditModule } from '../audit/audit.module';
import { Product } from '../catalog/entities/product.entity';
import { OrderItem } from '../procurement/entities/order-item.entity';
import { PurchaseOrder } from '../procurement/entities/purchase-order.entity';
import {
  PriceBook,
  PriceCampaign,
  PriceHistory,
  PriceRule,
} from './entities/pricing.entity';
import { PricingController } from './pricing.controller';
import { PricingService } from './pricing.service';

@Module({
  imports: [
    AuditModule,
    TypeOrmModule.forFeature([
      PriceBook,
      PriceCampaign,
      PriceHistory,
      PriceRule,
      Product,
      OrderItem,
      PurchaseOrder,
    ]),
  ],
  controllers: [PricingController],
  providers: [PricingService],
  exports: [PricingService],
})
export class PricingModule {}