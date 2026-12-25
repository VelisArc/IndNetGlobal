import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Shipment } from './entities/shipment.entity';
import { PurchaseOrder } from '../procurement/entities/purchase-order.entity';
import { ShipmentService } from './shipment.service';
import { ShipmentController } from './shipment.controller';
import { AuditModule } from '../audit/audit.module';
import { ShipmentIncident, ShipmentIncidentEvent } from './entities/shipment-incident.entity';
import { ShipmentIncidentService } from './shipment-incident.service';
import { ShipmentIncidentController } from './shipment-incident.controller';

@Module({
  imports: [AuditModule, TypeOrmModule.forFeature([Shipment, PurchaseOrder, ShipmentIncident, ShipmentIncidentEvent])],
  controllers: [ShipmentController, ShipmentIncidentController],
  providers: [ShipmentService, ShipmentIncidentService],
  exports: [ShipmentService],
})
export class ShipmentModule {}
