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
import { CarrierEvent, CarrierIntegration } from './entities/carrier-integration.entity';
import { CarrierIntegrationService } from './carrier-integration.service';
import { CarrierIntegrationController } from './carrier-integration.controller';

@Module({
  imports: [AuditModule, TypeOrmModule.forFeature([Shipment, PurchaseOrder, ShipmentIncident, ShipmentIncidentEvent, CarrierIntegration, CarrierEvent])],
  controllers: [ShipmentController, ShipmentIncidentController, CarrierIntegrationController],
  providers: [ShipmentService, ShipmentIncidentService, CarrierIntegrationService],
  exports: [ShipmentService],
})
export class ShipmentModule {}
