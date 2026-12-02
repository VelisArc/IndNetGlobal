import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AuditModule } from '../audit/audit.module';
import {
  BankProfile,
  Payment,
  PaymentEvent,
  PaymentFile,
  PaymentMandate,
  PaymentRun,
} from './entities';
import { TreasuryPaymentFactoryController } from './treasury-payment-factory.controller';
import { TreasuryPaymentFactoryService } from './treasury-payment-factory.service';

/**
 * Treasury Payment Factory & Payment Hub.
 *
 * Multi-bank payment execution hub: reusable mandates, bank connectivity
 * profiles, payment runs with an approval/release/execute lifecycle, ISO 20022
 * pain.001 file generation and transmission, payment confirmation/rejection,
 * reconciliation and audit. Every mutation is tenant-scoped, audited and emits
 * a webhook domain event.
 */
@Module({
  imports: [
    AuditModule,
    TypeOrmModule.forFeature([
      PaymentMandate,
      BankProfile,
      PaymentRun,
      Payment,
      PaymentFile,
      PaymentEvent,
    ]),
  ],
  controllers: [TreasuryPaymentFactoryController],
  providers: [TreasuryPaymentFactoryService],
  exports: [TreasuryPaymentFactoryService],
})
export class TreasuryPaymentFactoryModule {}
