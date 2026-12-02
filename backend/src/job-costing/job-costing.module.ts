import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AuditModule } from '../audit/audit.module';
import {
  CostJob,
  CostJobEntry,
  CostJobEvent,
  CostJobMilestone,
} from './entities';
import { JobCostingController } from './job-costing.controller';
import { JobCostingService } from './job-costing.service';

/** Job costing, actual cost capture, milestones and earned-value management. */
@Module({
  imports: [
    AuditModule,
    TypeOrmModule.forFeature([
      CostJob,
      CostJobEntry,
      CostJobMilestone,
      CostJobEvent,
    ]),
  ],
  controllers: [JobCostingController],
  providers: [JobCostingService],
  exports: [JobCostingService],
})
export class JobCostingModule {}