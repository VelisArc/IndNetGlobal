import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { DataProduct } from './entities/data-product.entity';
import { DataSubscription } from './entities/data-subscription.entity';
import { DataQualityMetric } from './entities/data-quality-metric.entity';
import { DataProductReview } from './entities/data-product-review.entity';
import { Organization } from '../iam/entities/organization.entity';
import { User } from '../iam/entities/user.entity';
import { DataProductMarketplaceService } from './services/data-product-marketplace.service';
import { DataProductMarketplaceController } from './controllers/data-product-marketplace.controller';
import { AuditModule } from '../audit/audit.module';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      DataProduct,
      DataSubscription,
      DataQualityMetric,
      DataProductReview,
      Organization,
      User,
    ]),
    AuditModule,
  ],
  controllers: [DataProductMarketplaceController],
  providers: [DataProductMarketplaceService],
  exports: [DataProductMarketplaceService, TypeOrmModule],
})
export class DataProductMarketplaceModule {}
