import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Product } from '../catalog/entities/product.entity';
import { CompanyProfile } from '../public-profile/entities/company-profile.entity';
import { Organization } from '../iam/entities/organization.entity';
import { User } from '../iam/entities/user.entity';
import {
  MarketplaceController,
  MarketplaceShippingController,
} from './marketplace.controller';
import { MarketplaceService } from './marketplace.service';
import { MarketplaceOrder } from './entities/marketplace-order.entity';
import { MarketplaceShippingRequest } from './entities/marketplace-shipping-request.entity';
import { ProfileCompleteGuard } from '../auth/guards/profile-complete.guard';
import { ProductVariant } from '../catalog/entities/product-variant.entity';
import { VariantStockEvent } from '../catalog/entities/variant-stock-event.entity';
import { MarketplaceVariantReturn } from './entities/marketplace-variant-return.entity';
import { MarketplaceVariantReturnsService } from './marketplace-variant-returns.service';
import { MarketplaceVariantReturnsController } from './marketplace-variant-returns.controller';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      MarketplaceOrder,
      MarketplaceShippingRequest,
      Product,
      ProductVariant,
      VariantStockEvent,
      MarketplaceVariantReturn,
      CompanyProfile,
      Organization,
      User,
    ]),
  ],
  controllers: [MarketplaceController, MarketplaceShippingController, MarketplaceVariantReturnsController],
  providers: [MarketplaceService, ProfileCompleteGuard, MarketplaceVariantReturnsService],
  exports: [MarketplaceService],
})
export class MarketplaceModule {}
