import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AuditModule } from '../audit/audit.module';
import { WebhooksModule } from '../webhooks/webhooks.module';
import {
  Facility,
  FacilitySpace,
  FacilityWorkOrder,
  FacilityAsset,
  FacilityPreventiveMaintenance,
  FacilityVendor,
} from './entities';
import { FacilityController } from './facility.controller';
import { FacilityService } from './facility.service';

/**
 * Facilities operations: buildings/sites, zones/spaces, work orders, assets,
 * preventive maintenance plans and vendor contracts.
 *
 * Serves `/api/v1/private/facilities`. The workplace services surface
 * (rooms, desks, visitors, bookings) lives in `FacilityManagementModule` and
 * shares the same physical schema.
 */
@Module({
  imports: [
    AuditModule,
    WebhooksModule,
    TypeOrmModule.forFeature([
      Facility,
      FacilitySpace,
      FacilityWorkOrder,
      FacilityAsset,
      FacilityPreventiveMaintenance,
      FacilityVendor,
    ]),
  ],
  controllers: [FacilityController],
  providers: [FacilityService],
  exports: [FacilityService],
})
export class FacilityModule {}
