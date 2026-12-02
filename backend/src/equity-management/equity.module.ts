import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AuditModule } from '../audit/audit.module';
import {
  EquityDividend,
  EquityEvent,
  EquityRound,
  EquityShareholder,
} from './entities';
import { EquityController } from './equity.controller';
import { EquityService } from './equity.service';

/** Shareholders, cap table, financing rounds, dividends and EPS. */
@Module({
  imports: [
    AuditModule,
    TypeOrmModule.forFeature([
      EquityShareholder,
      EquityRound,
      EquityDividend,
      EquityEvent,
    ]),
  ],
  controllers: [EquityController],
  providers: [EquityService],
  exports: [EquityService],
})
export class EquityModule {}