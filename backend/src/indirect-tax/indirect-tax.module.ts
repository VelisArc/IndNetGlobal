import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AuditModule } from '../audit/audit.module';
import {
  TaxDetermination,
  TaxExemptionCertificate,
  TaxFilingPeriod,
  TaxJurisdiction,
  TaxRate,
} from './entities';
import { IndirectTaxController } from './indirect-tax.controller';
import { IndirectTaxService } from './indirect-tax.service';

/**
 * Multi-jurisdiction indirect-tax (VAT / GST / sales tax / HST) determination,
 * exemption certificates, invoice preview and filing periods.
 */
@Module({
  imports: [
    AuditModule,
    TypeOrmModule.forFeature([
      TaxJurisdiction,
      TaxRate,
      TaxExemptionCertificate,
      TaxDetermination,
      TaxFilingPeriod,
    ]),
  ],
  controllers: [IndirectTaxController],
  providers: [IndirectTaxService],
  exports: [IndirectTaxService],
})
export class IndirectTaxModule {}