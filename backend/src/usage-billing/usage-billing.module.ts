import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { UsageAggregate, UsageEvent, UsageInvoiceLine, UsageMeter } from './entities';
import { UsageBillingController } from './usage-billing.controller';
import { UsageBillingService } from './usage-billing.service';

/** Idempotent usage ingestion, materialised windows, rating and invoice lines. */
@Module({
  imports: [
    TypeOrmModule.forFeature([
      UsageMeter, UsageEvent, UsageAggregate, UsageInvoiceLine,
    ]),
  ],
  controllers: [UsageBillingController],
  providers: [UsageBillingService],
  exports: [UsageBillingService],
})
export class UsageBillingModule {}
