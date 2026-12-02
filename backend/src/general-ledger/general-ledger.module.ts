import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AuditModule } from '../audit/audit.module';
import {
  GlAccount,
  GlBalance,
  GlJournalEntry,
  GlJournalLine,
  GlPeriod,
} from './entities';
import { GeneralLedgerController } from './general-ledger.controller';
import { GeneralLedgerService } from './general-ledger.service';

/** General ledger: chart of accounts, balanced journal entries, periods, trial balance. */
@Module({
  imports: [
    AuditModule,
    TypeOrmModule.forFeature([
      GlAccount,
      GlJournalEntry,
      GlJournalLine,
      GlPeriod,
      GlBalance,
    ]),
  ],
  controllers: [GeneralLedgerController],
  providers: [GeneralLedgerService],
  exports: [GeneralLedgerService],
})
export class GeneralLedgerModule {}
