import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AuditModule } from '../audit/audit.module';
import {
  ApEvent,
  ApInvoice,
  ApInvoiceLine,
  ApMatchResult,
  ApPaymentRun,
  ApPaymentRunItem,
} from './entities';
import { AccountsPayableController } from './accounts-payable.controller';
import { AccountsPayableService } from './accounts-payable.service';

/** Invoice lifecycle, three-way match, discount optimisation and payment runs. */
@Module({
  imports: [
    AuditModule,
    TypeOrmModule.forFeature([
      ApInvoice,
      ApInvoiceLine,
      ApMatchResult,
      ApPaymentRun,
      ApPaymentRunItem,
      ApEvent,
    ]),
  ],
  controllers: [AccountsPayableController],
  providers: [AccountsPayableService],
  exports: [AccountsPayableService],
})
export class AccountsPayableModule {}