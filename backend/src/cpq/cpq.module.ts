import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';

import { AuditModule } from '../audit/audit.module';
import { WebhooksModule } from '../webhooks/webhooks.module';

import {
  CpqConfigurationOption,
  CpqConfigurationRule,
  CpqOptionConstraint,
  CpqPricingRule,
  CpqProductConfiguration,
  CpqQuote,
  CpqQuoteApproval,
  CpqQuoteConfiguration,
  CpqQuoteEvent,
  CpqQuoteLine,
} from './entities';
import { CpqController } from './cpq.controller';
import { CpqService } from './cpq.service';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      CpqProductConfiguration,
      CpqConfigurationOption,
      CpqConfigurationRule,
      CpqOptionConstraint,
      CpqPricingRule,
      CpqQuote,
      CpqQuoteLine,
      CpqQuoteConfiguration,
      CpqQuoteApproval,
      CpqQuoteEvent,
    ]),
    AuditModule,
    WebhooksModule,
  ],
  controllers: [CpqController],
  providers: [CpqService],
  exports: [CpqService],
})
export class CpqModule {}
