import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AuditModule } from '../audit/audit.module';
import { WebhooksModule } from '../webhooks/webhooks.module';
import { FreightBooking } from './entities/freight-booking.entity';
import { FreightCarrier } from './entities/freight-carrier.entity';
import { FreightConsignment } from './entities/freight-consignment.entity';
import { FreightInvoice } from './entities/freight-invoice.entity';
import { FreightLane } from './entities/freight-lane.entity';
import { FreightRate } from './entities/freight-rate.entity';
import { FreightTrackingEvent } from './entities/freight-tracking-event.entity';
import { Shipment } from '../shipment/entities/shipment.entity';
import { FreightController } from './freight.controller';
import { FreightService } from './freight.service';

@Module({
  imports: [
    AuditModule,
    WebhooksModule,
    TypeOrmModule.forFeature([
      FreightLane,
      FreightCarrier,
      FreightRate,
      FreightBooking,
      FreightConsignment,
      FreightInvoice,
      FreightTrackingEvent,
      Shipment,
    ]),
  ],
  controllers: [FreightController],
  providers: [FreightService],
  exports: [FreightService],
})
export class FreightModule {}
