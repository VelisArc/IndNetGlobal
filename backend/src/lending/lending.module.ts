import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AuditModule } from '../audit/audit.module';
import {
  LoanAccount,
  LoanApplication,
  LoanEvent,
  LoanProduct,
  LoanSchedule,
} from './entities';
import { LendingController } from './lending.controller';
import { LendingService } from './lending.service';

/** Loan products, origination, amortisation, servicing and delinquency. */
@Module({
  imports: [
    AuditModule,
    TypeOrmModule.forFeature([
      LoanProduct,
      LoanApplication,
      LoanAccount,
      LoanSchedule,
      LoanEvent,
    ]),
  ],
  controllers: [LendingController],
  providers: [LendingService],
  exports: [LendingService],
})
export class LendingModule {}