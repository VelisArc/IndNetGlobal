import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { GeoController } from './geo.controller.js';
import { GeoService } from './geo.service.js';
import { GeoListing } from './entities/geo-listing.entity.js';
import { IamModule } from '../iam/iam.module.js';

@Module({
  imports: [TypeOrmModule.forFeature([GeoListing]), IamModule],
  controllers: [GeoController],
  providers: [GeoService],
  exports: [GeoService],
})
export class GeoModule {}
