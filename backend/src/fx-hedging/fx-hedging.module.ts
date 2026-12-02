import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AuditModule } from '../audit/audit.module';
import {
  FxExposure,
  FxHedge,
  FxHedgeEffectivenessTest,
  FxHedgeRelationship,
  FxMarkToMarket,
} from './entities';
import { FxHedgingController } from './fx-hedging.controller';
import { FxHedgingService } from './fx-hedging.service';

/** FX exposures, hedge instruments, relationships, effectiveness tests and MTM. */
@Module({
  imports: [
    AuditModule,
    TypeOrmModule.forFeature([
      FxExposure,
      FxHedge,
      FxHedgeRelationship,
      FxHedgeEffectivenessTest,
      FxMarkToMarket,
    ]),
  ],
  controllers: [FxHedgingController],
  providers: [FxHedgingService],
  exports: [FxHedgingService],
})
export class FxHedgingModule {}
