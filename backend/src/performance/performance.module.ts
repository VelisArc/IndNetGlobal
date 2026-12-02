import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AuditModule } from '../audit/audit.module';
import {
  PerformanceFeedback,
  PerformanceKeyResult,
  PerformanceObjective,
  PerformanceReview,
  PerformanceReviewCycle,
} from './entities';
import { PerformanceController } from './performance.controller';
import { PerformanceService } from './performance.service';

/** Performance management & OKR: objectives, key results, review cycles, reviews, 360 feedback. */
@Module({
  imports: [
    AuditModule,
    TypeOrmModule.forFeature([
      PerformanceObjective,
      PerformanceKeyResult,
      PerformanceReviewCycle,
      PerformanceReview,
      PerformanceFeedback,
    ]),
  ],
  controllers: [PerformanceController],
  providers: [PerformanceService],
  exports: [PerformanceService],
})
export class PerformanceModule {}
