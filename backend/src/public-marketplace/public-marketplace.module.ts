import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { PublicMarketplaceService } from './public-marketplace.service';
import { PublicMarketplaceController, PublicMarketplacePublicController } from './public-marketplace.controller';
import { PublicProduct } from './entities/public-product.entity';
import { PublicProductReview } from './entities/public-product-review.entity';
import { PublicCategory } from './entities/public-category.entity';
import { PublicInquiry, PublicInquiryMessage } from './entities/public-inquiry.entity';
import { Organization } from '../iam/entities/organization.entity';
import { User } from '../iam/entities/user.entity';
import { Product } from '../catalog/entities/product.entity';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      PublicProduct,
      PublicProductReview,
      PublicCategory,
      PublicInquiry,
      PublicInquiryMessage,
      Organization,
      User,
      Product,
    ]),
  ],
  controllers: [PublicMarketplaceController, PublicMarketplacePublicController],
  providers: [PublicMarketplaceService],
  exports: [PublicMarketplaceService],
})
export class PublicMarketplaceModule {}