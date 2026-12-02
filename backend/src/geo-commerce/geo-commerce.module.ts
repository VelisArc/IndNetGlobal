import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { GeoCommerceService } from './geo-commerce.service';
import { GeoCommerceController, PublicGeoCommerceController } from './geo-commerce.controller';
import { GeoListing } from './entities/geo-listing.entity';
import { GeoListingImage } from './entities/geo-listing-image.entity';
import { GeoListingAttribute } from './entities/geo-listing-attribute.entity';
import { GeoInquiry } from './entities/geo-inquiry.entity';
import { GeoInquiryMessage } from './entities/geo-inquiry-message.entity';
import { GeoZone } from './entities/geo-zone.entity';
import { GeoTransaction } from './entities/geo-transaction.entity';
import { Organization } from '../iam/entities/organization.entity';
import { User } from '../iam/entities/user.entity';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      GeoListing,
      GeoListingImage,
      GeoListingAttribute,
      GeoInquiry,
      GeoInquiryMessage,
      GeoZone,
      GeoTransaction,
      Organization,
      User,
    ]),
  ],
  controllers: [GeoCommerceController, PublicGeoCommerceController],
  providers: [GeoCommerceService],
  exports: [GeoCommerceService],
})
export class GeoCommerceModule {}