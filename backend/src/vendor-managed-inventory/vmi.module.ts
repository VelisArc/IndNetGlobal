import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AuditModule } from '../audit/audit.module';
import {
  VmiAgreement,
  VmiConsumptionEvent,
  VmiReplenishmentSignal,
  VmiSettlement,
  VmiStockMovement,
  VmiStockPool,
} from './entities';
import { VmiController } from './vmi.controller';
import { VmiService } from './vmi.service';

/** Vendor-managed and consignment inventory with consumption-based settlement. */
@Module({
  imports: [
    AuditModule,
    TypeOrmModule.forFeature([
      VmiAgreement,
      VmiStockPool,
      VmiConsumptionEvent,
      VmiReplenishmentSignal,
      VmiSettlement,
      VmiStockMovement,
    ]),
  ],
  controllers: [VmiController],
  providers: [VmiService],
  exports: [VmiService],
})
export class VmiModule {}
