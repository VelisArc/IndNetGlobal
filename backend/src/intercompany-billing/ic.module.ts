import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AuditModule } from '../audit/audit.module';
import {
  IcAgreement,
  IcElimination,
  IcEvent,
  IcPriceRule,
  IcSettlement,
  IcTransaction,
} from './entities';
import { IcController } from './ic.controller';
import { IcService } from './ic.service';

/**
 * Intercompany billing: transfer-pricing agreements, mirrored transactions
 * between legal entities, period settlements and consolidation eliminations.
 */
@Module({
  imports: [
    AuditModule,
    TypeOrmModule.forFeature([
      IcAgreement,
      IcPriceRule,
      IcTransaction,
      IcSettlement,
      IcElimination,
      IcEvent,
    ]),
  ],
  controllers: [IcController],
  providers: [IcService],
  exports: [IcService],
})
export class IntercompanyBillingModule {}