import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import {
  PricingRule,
  PriceRecommendation,
  PriceCompetitorSnapshot,
  PriceChangeLog,
} from './entities';
import { DynamicPricingService } from './dynamic-pricing.service';
import { DynamicPricingController } from './dynamic-pricing.controller';
import { AuditModule } from '../audit/audit.module';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      PricingRule,
      PriceRecommendation,
      PriceCompetitorSnapshot,
      PriceChangeLog,
    ]),
    AuditModule,
  ],
  providers: [DynamicPricingService],
  controllers: [DynamicPricingController],
  exports: [DynamicPricingService],
})
export class DynamicPricingModule {}
