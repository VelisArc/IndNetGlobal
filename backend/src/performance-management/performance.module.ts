import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AuditModule } from '../audit/audit.module';
import {
  ReviewCycle,
  Goal,
  Review,
  Competency,
  CompetencyRating,
} from './entities';
import { PerformanceController } from './performance.controller';
import { PerformanceService } from './performance.service';

/** Performance management: review cycles, goals/OKRs, reviews, competencies and ratings. */
@Module({
  imports: [
    AuditModule,
    TypeOrmModule.forFeature([
      ReviewCycle,
      Goal,
      Review,
      Competency,
      CompetencyRating,
    ]),
  ],
  controllers: [PerformanceController],
  providers: [PerformanceService],
  exports: [PerformanceService],
})
export class PerformanceModule {}
export { PerformanceModule as PerformanceManagementModule };
