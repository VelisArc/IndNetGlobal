import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AuditModule } from '../audit/audit.module';
import {
  Payout,
  Settlement,
  SettlementAdjustment,
  SettlementEvent,
  SettlementLine,
} from './entities';
import { SettlementController } from './settlement.controller';
import { SettlementService } from './settlement.service';

/** Seller settlement, adjustments, approval and payout lifecycle. */
@Module({
  imports: [
    AuditModule,
    TypeOrmModule.forFeature([
      Settlement,
      SettlementLine,
      SettlementAdjustment,
      Payout,
      SettlementEvent,
    ]),
  ],
  controllers: [SettlementController],
  providers: [SettlementService],
  exports: [SettlementService],
})
export class SettlementModule {}