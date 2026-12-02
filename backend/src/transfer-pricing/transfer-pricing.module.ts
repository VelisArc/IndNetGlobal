import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AuditModule } from '../audit/audit.module';
import {
  TaxProvision,
  TaxReconciliationItem,
  TransferPricingPolicy,
  TransferPricingStudy,
} from './entities';
import { TransferPricingController } from './transfer-pricing.controller';
import { TransferPricingService } from './transfer-pricing.service';

/** Arm's-length transfer-pricing studies and current/deferred tax provisions. */
@Module({
  imports: [
    AuditModule,
    TypeOrmModule.forFeature([
      TransferPricingPolicy,
      TransferPricingStudy,
      TaxProvision,
      TaxReconciliationItem,
    ]),
  ],
  controllers: [TransferPricingController],
  providers: [TransferPricingService],
  exports: [TransferPricingService],
})
export class TransferPricingModule {}