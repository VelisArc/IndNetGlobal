import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Lot, LotAlert, LotLink, LotMovement, SerialNumber } from './entities';
import { LotTraceabilityController } from './lot-traceability.controller';
import { LotTraceabilityService } from './lot-traceability.service';

/** FEFO lot ledger, genealogy, serial registry, expiry alerts and recall scope. */
@Module({
  imports: [
    TypeOrmModule.forFeature([
      Lot, LotMovement, LotLink, SerialNumber, LotAlert,
    ]),
  ],
  controllers: [LotTraceabilityController],
  providers: [LotTraceabilityService],
  exports: [LotTraceabilityService],
})
export class LotTraceabilityModule {}
