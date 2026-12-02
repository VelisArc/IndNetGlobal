import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { FinancialAnalyticsService } from './financial-analytics.service';
import { FinancialAnalyticsController } from './financial-analytics.controller';
import { FpAndAService } from './services/fp-and-a.service';
import { FinancialSnapshot } from './entities/financial-snapshot.entity';
import { AuditModule } from '../audit/audit.module';
import { IamModule } from '../iam/iam.module';

@Module({
  imports: [
    AuditModule,
    IamModule,
    TypeOrmModule.forFeature([FinancialSnapshot]),
  ],
  controllers: [FinancialAnalyticsController],
  providers: [FinancialAnalyticsService, FpAndAService],
  exports: [FinancialAnalyticsService, FpAndAService],
})
export class FinancialAnalyticsModule {}