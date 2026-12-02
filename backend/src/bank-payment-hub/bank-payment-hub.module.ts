import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AuditModule } from '../audit/audit.module';
import {
  BankAccount,
  BankConnection,
  BankStatement,
  PaymentFile,
  PaymentInstruction,
  PaymentReconciliation,
  StatementTransaction,
} from './entities';
import { BankPaymentHubController } from './bank-payment-hub.controller';
import { BankPaymentHubService } from './bank-payment-hub.service';

/** Bank accounts, connectivity, payment files, statements and reconciliation. */
@Module({
  imports: [
    AuditModule,
    TypeOrmModule.forFeature([
      BankAccount,
      BankConnection,
      PaymentFile,
      PaymentInstruction,
      BankStatement,
      StatementTransaction,
      PaymentReconciliation,
    ]),
  ],
  controllers: [BankPaymentHubController],
  providers: [BankPaymentHubService],
  exports: [BankPaymentHubService],
})
export class BankPaymentHubModule {}
