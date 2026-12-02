import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AuditModule } from '../audit/audit.module';
import {
  AcknowledgementLine,
  AdvanceShippingNotice,
  AsnPackage,
  CollaborationEvent,
  DeliveryAppointment,
  OrderAcknowledgement,
} from './entities';
import { OrderCollaborationController } from './order-collaboration.controller';
import { OrderCollaborationService } from './order-collaboration.service';

/** Supplier PO acknowledgement, advance shipping notices and dock scheduling. */
@Module({
  imports: [
    AuditModule,
    TypeOrmModule.forFeature([
      OrderAcknowledgement,
      AcknowledgementLine,
      AdvanceShippingNotice,
      AsnPackage,
      DeliveryAppointment,
      CollaborationEvent,
    ]),
  ],
  controllers: [OrderCollaborationController],
  providers: [OrderCollaborationService],
  exports: [OrderCollaborationService],
})
export class OrderCollaborationModule {}
