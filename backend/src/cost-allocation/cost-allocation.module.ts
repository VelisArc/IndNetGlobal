import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { EventEmitterModule } from '@nestjs/event-emitter';
import { AuditModule } from '../audit/audit.module';
import { CostAllocationController } from './cost-allocation.controller';
import { CostAllocationService } from './cost-allocation.service';
import {
  AllocationLineEntity,
  AllocationRun,
  CostAllocationEvent,
  CostAllocationRule,
  CostCenterBudget,
  CostPool,
} from './entities';

@Module({
  imports: [
    EventEmitterModule.forRoot(),
    TypeOrmModule.forFeature([
      CostPool,
      CostAllocationRule,
      AllocationRun,
      AllocationLineEntity,
      CostCenterBudget,
      CostAllocationEvent,
    ]),
    AuditModule,
  ],
  controllers: [CostAllocationController],
  providers: [CostAllocationService],
  exports: [CostAllocationService],
})
export class CostAllocationModule {}
