import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AuditModule } from '../audit/audit.module';
import {
  WithholdingCertificate,
  WithholdingDeduction,
  WithholdingDeductee,
  WithholdingEvent,
  WithholdingSection,
  WithholdingTransaction,
} from './entities';
import { WithholdingTaxController } from './withholding-tax.controller';
import { WithholdingTaxService } from './withholding-tax.service';

/** TDS / TCS section governance, deduction, deposit, certification and reconciliation. */
@Module({
  imports: [
    AuditModule,
    TypeOrmModule.forFeature([
      WithholdingSection,
      WithholdingDeductee,
      WithholdingTransaction,
      WithholdingDeduction,
      WithholdingCertificate,
      WithholdingEvent,
    ]),
  ],
  controllers: [WithholdingTaxController],
  providers: [WithholdingTaxService],
  exports: [WithholdingTaxService],
})
export class WithholdingTaxModule {}