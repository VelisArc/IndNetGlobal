import { Module, forwardRef } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ScheduleModule } from '@nestjs/schedule';
import { EventEmitterModule } from '@nestjs/event-emitter';

import {
  SpendDataSourceEntity,
  SpendTransactionEntity,
  SpendAnalysisEntity,
  SavingsOpportunityEntity,
  SavingsTrackingEntity,
  SpendCubeEntity,
  SpendBenchmarkEntity,
  SpendReportEntity,
  SpendCategoryEntity,
} from './entities/spend-analysis.entity';

import { SpendAnalysisService } from './services/spend-analysis.service';
import { SpendAnalysisController } from './controllers/spend-analysis.controller';
import { AuditModule } from '../audit/audit.module';
import { CacheModule } from '../cache/cache.module';
import { IamModule } from '../iam/iam.module';
import { AuthModule } from '../auth/auth.module';
import { AiMlModule } from '../ai-ml/ai-ml.module';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      SpendDataSourceEntity,
      SpendTransactionEntity,
      SpendAnalysisEntity,
      SavingsOpportunityEntity,
      SavingsTrackingEntity,
      SpendCubeEntity,
      SpendBenchmarkEntity,
      SpendReportEntity,
      SpendCategoryEntity,
    ]),
    ScheduleModule,
    EventEmitterModule,
    AuditModule,
    CacheModule,
    IamModule,
    forwardRef(() => AuthModule),
    forwardRef(() => AiMlModule),
  ],
  controllers: [SpendAnalysisController],
  providers: [SpendAnalysisService],
  exports: [SpendAnalysisService],
})
export class SpendAnalysisModule {}
