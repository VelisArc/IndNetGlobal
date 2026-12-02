import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { CatalogService } from './catalog.service';
import { CatalogController } from './catalog.controller';
import { PrivateCatalogController } from './private-catalog.controller';
import { Category } from './entities/category.entity';
import { Product } from './entities/product.entity';
import { ProductVariant } from './entities/product-variant.entity';
import { Specification } from './entities/specification.entity';
import { Brand } from './entities/brand.entity';
import { Attribute } from './entities/attribute.entity';
import { AttributeValue } from './entities/attribute-value.entity';
import { SupplierProductLink } from './entities/supplier-product-link.entity';
import { OEMRequest } from './entities/oem-request.entity';
import { PriceTier } from './entities/price-tier.entity';
import { ProductImage } from './entities/product-image.entity';
import { ProductGroup } from './entities/product-group.entity';
import { AuditModule } from '../audit/audit.module';
import { EntitlementsModule } from '../entitlements/entitlements.module';
import { IamModule } from '../iam/iam.module';
import { CompanyLogoAsset } from '../public-profile/entities/company-logo-asset.entity';

@Module({
  imports: [
    AuditModule,
    EntitlementsModule,
    IamModule,
    TypeOrmModule.forFeature([
      Category,
      Product,
      ProductVariant,
      Specification,
      Brand,
      Attribute,
      AttributeValue,
      SupplierProductLink,
      OEMRequest,
      PriceTier,
      ProductImage,
      ProductGroup,
      CompanyLogoAsset,
    ]),
  ],
  controllers: [CatalogController, PrivateCatalogController],
  providers: [CatalogService],
  exports: [CatalogService, TypeOrmModule],
})
export class CatalogModule {}
