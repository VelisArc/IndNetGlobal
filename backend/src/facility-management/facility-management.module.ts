import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AuditModule } from '../audit/audit.module';
import { WebhooksModule } from '../webhooks/webhooks.module';
import {
  Desk,
  Facility,
  FacilityAsset,
  FacilityRoomBooking,
  FacilityWorkOrder,
  Room,
  Visitor,
} from './entities';
import { FacilityManagementController } from './facility-management.controller';
import { FacilityManagementService } from './facility-management.service';

@Module({
  imports: [
    AuditModule,
    WebhooksModule,
    TypeOrmModule.forFeature([
      Facility,
      Room,
      Desk,
      Visitor,
      FacilityRoomBooking,
      FacilityWorkOrder,
      FacilityAsset,
    ]),
  ],
  controllers: [FacilityManagementController],
  providers: [FacilityManagementService],
  exports: [FacilityManagementService],
})
export class FacilityManagementModule {}
