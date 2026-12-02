import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ProductBundlesController } from './product-bundles.controller';
import { ProductBundlesService } from './product-bundles.service';
import { BundleDefinition } from './entities/bundle.entity';
import { BundleComponent } from './entities/bundle.entity';
import { BundleOrder } from './entities/bundle.entity';
import { AuditModule } from '../audit/audit.module';
import { CatalogModule } from '../catalog/catalog.module';
import { Product } from '../catalog/entities/product.entity';

@Module({
  imports: [
    AuditModule,
    CatalogModule,
    TypeOrmModule.forFeature([
      BundleDefinition,
      BundleComponent,
      BundleOrder,
      Product,
    ]),
  ],
  controllers: [ProductBundlesController],
  providers: [ProductBundlesService],
  exports: [ProductBundlesService],
})
export class ProductBundlesModule {}
