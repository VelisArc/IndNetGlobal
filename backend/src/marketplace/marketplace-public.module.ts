import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { MarketplacePublicService } from './services/marketplace-public.service';
import { MarketplacePublicController } from './marketplace-public.controller';
import { Product } from '../catalog/entities/product.entity';
import { Category } from '../catalog/entities/category.entity';
import { Brand } from '../catalog/entities/brand.entity';
import { SupplierProfile } from '../public-profile/entities/supplier-profile.entity';
import { CompanyProfile } from '../public-profile/entities/company-profile.entity';
import { CompanyCertification } from '../public-profile/entities/company-certification.entity';
import { QuoteRequest } from '../procurement/entities/quote-request.entity';
import { Quote } from '../procurement/entities/quote.entity';
import { ReviewEntity } from './entities/review.entity';
import { FeaturedListingEntity } from './entities/featured-listing.entity';
import { VerificationRequestEntity } from './entities/verification-request.entity';
import { MarketplaceSearchEntity } from './entities/marketplace-search.entity';
import { CatalogModule } from '../catalog/catalog.module';
import { PublicProfileModule } from '../public-profile/public-profile.module';
import { ProcurementModule } from '../procurement/procurement.module';
import { NotificationsModule } from '../notifications/notifications.module';
import { AuditModule } from '../audit/audit.module';
import { SearchModule } from '../search/search.module';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      Product,
      Category,
      SupplierProfile,
      QuoteRequest,
      Quote,
      ReviewEntity,
      FeaturedListingEntity,
      VerificationRequestEntity,
      MarketplaceSearchEntity,
    ]),
    CatalogModule,
    PublicProfileModule,
    ProcurementModule,
    NotificationsModule,
    AuditModule,
    SearchModule,
  ],
  controllers: [MarketplacePublicController],
  providers: [
    MarketplacePublicService,
  ],
  exports: [
    MarketplacePublicService,
  ],
})
export class MarketplacePublicModule {}
