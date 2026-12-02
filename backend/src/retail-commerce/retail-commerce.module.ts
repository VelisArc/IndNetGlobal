import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { RetailCommerceService } from './services/retail-commerce.service';
import { RetailCommerceController } from './controllers/retail-commerce.controller';
import { Product } from '../catalog/entities/product.entity';
import {
  RetailChannel,
  RetailCustomer,
  RetailCustomerSegment,
  RetailOrder,
  RetailOrderItem,
  RetailPayment,
  RetailFulfillment,
  RetailReturn,
  RetailReturnItem,
  RetailPromotion,
  RetailLoyaltyTransaction,
  RetailInventoryLocation,
  RetailInventory,
  RetailAnalyticsEvent,
} from './entities/retail-commerce.entity';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      RetailChannel,
      RetailCustomer,
      RetailCustomerSegment,
      RetailOrder,
      RetailOrderItem,
      RetailPayment,
      RetailFulfillment,
      RetailReturn,
      RetailReturnItem,
      RetailPromotion,
      RetailLoyaltyTransaction,
      RetailInventoryLocation,
      RetailInventory,
      RetailAnalyticsEvent,
      Product,
    ]),
  ],
  controllers: [RetailCommerceController],
  providers: [RetailCommerceService],
  exports: [RetailCommerceService, TypeOrmModule],
})
export class RetailCommerceModule {}
