import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AuditModule } from '../audit/audit.module';
import {
  ClosePeriod,
  CloseTask,
  CloseSignoff,
  CloseLock,
} from './entities';
import { FinancialCloseController } from './financial-close.controller';
import { FinancialCloseService } from './financial-close.service';

/** Financial period close: close calendar, task checklist, sign-offs and module locks. */
@Module({
  imports: [
    AuditModule,
    TypeOrmModule.forFeature([
      ClosePeriod,
      CloseTask,
      CloseSignoff,
      CloseLock,
    ]),
  ],
  controllers: [FinancialCloseController],
  providers: [FinancialCloseService],
  exports: [FinancialCloseService],
})
export class FinancialCloseModule {}
