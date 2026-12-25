import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { InventoryController } from './inventory.controller';
import { InventoryService } from './inventory.service';
import {
  Warehouse,
  InventoryItem,
  InventoryMovement,
  InventoryAdjustment,
  InventoryLot,
} from './entities';
import { AuditModule } from '../audit/audit.module';
import { InventoryConsistencySubscriber } from './inventory-consistency.subscriber';
import { InventoryReservationsService } from './inventory-reservations.service';
import { InventoryReservation, InventoryReservationRelease, InventoryTransfer } from './entities/reservation.entity';

@Module({
  imports: [
    AuditModule,
    TypeOrmModule.forFeature([
      Warehouse,
      InventoryItem,
      InventoryMovement,
      InventoryAdjustment,
      InventoryLot,
      InventoryReservation,
      InventoryReservationRelease,
      InventoryTransfer,
    ]),
  ],
  controllers: [InventoryController],
  providers: [InventoryService, InventoryConsistencySubscriber, InventoryReservationsService],
  exports: [InventoryService],
})
export class InventoryModule {}
