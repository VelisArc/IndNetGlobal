import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { GeoController } from './geo.controller';
import { GeoSearchAlertsService } from './geo-search-alerts.service';
import { GeoLeadWorkflowService } from './geo-lead-workflow.service';
import { GeoService } from './geo.service';
import { GeoEntity, GeoListing, GeoLead, GeoLeadEvent, GeoSavedSearch } from './entities';
import { AuditModule } from '../audit/audit.module';

@Module({
  imports: [
    AuditModule,
    TypeOrmModule.forFeature([GeoEntity, GeoListing, GeoLead, GeoLeadEvent, GeoSavedSearch]),
  ],
  controllers: [GeoController],
  providers: [GeoService, GeoSearchAlertsService, GeoLeadWorkflowService],
  exports: [GeoService],
})
export class GeoModule {}
