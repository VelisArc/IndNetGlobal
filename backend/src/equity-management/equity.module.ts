import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AuditModule } from '../audit/audit.module';
import {
  DividendAllocation,
  DividendDeclaration,
  ShareClass,
  Shareholder,
  Shareholding,
} from './entities';
import { EquityController } from './equity.controller';
import { EquityService } from './equity.service';

/** Shareholders, cap table, holdings, share classes and dividends. */
@Module({
  imports: [
    AuditModule,
    TypeOrmModule.forFeature([
      Shareholder,
      ShareClass,
      Shareholding,
      DividendDeclaration,
      DividendAllocation,
    ]),
  ],
  controllers: [EquityController],
  providers: [EquityService],
  exports: [EquityService],
})
export class EquityModule {}