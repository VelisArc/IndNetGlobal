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

@Module({
  imports: [
    AuditModule,
    TypeOrmModule.forFeature([
      Warehouse,
      InventoryItem,
      InventoryMovement,
      InventoryAdjustment,
      InventoryLot,
    ]),
  ],
  controllers: [InventoryController],
  providers: [InventoryService, InventoryConsistencySubscriber],
  exports: [InventoryService],
})
export class InventoryModule {}
