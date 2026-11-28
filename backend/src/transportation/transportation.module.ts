import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { TransportationService } from './transportation.service';
import { TransportationController } from './transportation.controller';
import {
  Carrier,
  CarrierLane,
  CarrierRate,
  CarrierPerformance,
  CarrierDocument,
} from './entities/carrier.entity';
import {
  Shipment,
  ShipmentStop,
  ShipmentEvent,
  ShipmentDocument,
  Tender,
  TenderBid,
} from './entities/shipment.entity';
import { Organization } from '../iam/entities/organization.entity';
import { User } from '../iam/entities/user.entity';
import { Warehouse } from '../wms/entities/warehouse.entity';
import { PurchaseOrder } from '../procurement/entities/purchase-order.entity';
import { Shipment as ProcurementShipment } from '../procurement/entities/shipment.entity';
import { AuditModule } from '../audit/audit.module';
import { NotificationsModule } from '../notifications/notifications.module';
import { ProcurementModule } from '../procurement/procurement.module';
import { WmsModule } from '../wms/wms.module';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      Carrier,
      CarrierLane,
      CarrierRate,
      CarrierPerformance,
      CarrierDocument,
      Shipment,
      ShipmentStop,
      ShipmentEvent,
      ShipmentDocument,
      Tender,
      TenderBid,
      Organization,
      User,
      Warehouse,
      PurchaseOrder,
      ProcurementShipment,
    ]),
    AuditModule,
    NotificationsModule,
    ProcurementModule,
    WmsModule,
  ],
  controllers: [TransportationController],
  providers: [TransportationService],
  exports: [TransportationService],
})
export class TransportationModule {}