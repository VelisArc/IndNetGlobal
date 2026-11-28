import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { GeoCommerceService } from './geo-commerce.service';
import { GeoCommerceController } from './geo-commerce.controller';
import { MapService } from './services/map.service';
import { GeoSearchService } from './services/geo-search.service';
import { GeoAnalyticsService } from './services/geo-analytics.service';
import { LandListingEntity } from './entities/land-listing.entity';
import { AreaHierarchyEntity } from './entities/area-hierarchy.entity';
import { GeoBoundaryEntity } from './entities/geo-boundary.entity';
import { ContactRequestEntity } from './entities/contact-request.entity';
import { GeoSearchLogEntity } from './entities/geo-search-log.entity';
import { GeoModule } from '../geo/geo.module';
import { CatalogModule } from '../catalog/catalog.module';
import { PublicProfileModule } from '../public-profile/public-profile.module';
import { NotificationsModule } from '../notifications/notifications.module';
import { AuditModule } from '../audit/audit.module';
import { Category } from '../catalog/entities/category.entity';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      LandListingEntity,
      AreaHierarchyEntity,
      GeoBoundaryEntity,
      ContactRequestEntity,
      GeoSearchLogEntity,
      Category,
    ]),
    GeoModule,
    CatalogModule,
    PublicProfileModule,
    NotificationsModule,
    AuditModule,
  ],
  controllers: [GeoCommerceController],
  providers: [
    GeoCommerceService,
    MapService,
    GeoSearchService,
    GeoAnalyticsService,
  ],
  exports: [
    GeoCommerceService,
    MapService,
    GeoSearchService,
    GeoAnalyticsService,
  ],
})
export class GeoCommerceModule {}
