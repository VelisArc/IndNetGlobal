import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AnalyticsController } from './analytics.controller';
import { AnalyticsService } from './analytics.service';
import { Report, Dashboard, KPI } from './entities';
import { AuditModule } from '../audit/audit.module';
import { PurchaseOrder } from '../procurement/entities/purchase-order.entity';
import { Quote } from '../procurement/entities/quote.entity';
import { QuoteRequest } from '../procurement/entities/quote-request.entity';
import { Approval } from '../procurement/entities/approval.entity';

@Module({
  imports: [
    AuditModule,
    TypeOrmModule.forFeature([
      Report,
      Dashboard,
      KPI,
      PurchaseOrder,
      Quote,
      QuoteRequest,
      Approval,
    ]),
  ],
  controllers: [AnalyticsController],
  providers: [AnalyticsService],
  exports: [AnalyticsService],
})
export class AnalyticsModule {}
