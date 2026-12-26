import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { GeoRoutePlanController } from './geo-route-plan.controller';
import { GeoRoutePlanService } from './geo-route-plan.service';
import { GeoController } from './geo.controller';
import { GeoSearchAlertsService } from './geo-search-alerts.service';
import { GeoLeadWorkflowService } from './geo-lead-workflow.service';
import { GeoService } from './geo.service';
import { GeoEntity, GeoListing, GeoLead, GeoLeadEvent, GeoSavedSearch, GeoRoutePlan, GeoRoutePlanEvent } from './entities';
import { AuditModule } from '../audit/audit.module';

@Module({
  imports: [
    AuditModule,
    TypeOrmModule.forFeature([GeoEntity, GeoListing, GeoLead, GeoLeadEvent, GeoSavedSearch, GeoRoutePlan, GeoRoutePlanEvent]),
  ],
  controllers: [GeoController, GeoRoutePlanController],
  providers: [GeoRoutePlanService, GeoService, GeoSearchAlertsService, GeoLeadWorkflowService],
  exports: [GeoService],
})
export class GeoModule {}
