import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AuditModule } from '../audit/audit.module';
import { PredictiveAnalyticsService } from './services/predictive-analytics.service';

@Module({
  imports: [
    AuditModule,
    TypeOrmModule.forFeature([]),
  ],
  providers: [PredictiveAnalyticsService],
  exports: [PredictiveAnalyticsService],
})
export class PredictiveAnalyticsModule {}