import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AuditModule } from '../audit/audit.module';
import { LotGenealogy } from './entities/lot-genealogy.entity';
import { MockDrill } from './entities/mock-drill.entity';
import { RecallNotification } from './entities/recall-notification.entity';
import { RecallCase } from './entities/recall-case.entity';
import { RecallTask } from './entities/recall-task.entity';
import { TraceResult } from './entities/trace-result.entity';
import { RecallTraceabilityController } from './recall-traceability.controller';
import { RecallTraceabilityService } from './recall-traceability.service';

@Module({
  imports: [
    AuditModule,
    TypeOrmModule.forFeature([
      RecallCase,
      LotGenealogy,
      TraceResult,
      RecallTask,
      RecallNotification,
      MockDrill,
    ]),
  ],
  controllers: [RecallTraceabilityController],
  providers: [RecallTraceabilityService],
  exports: [RecallTraceabilityService],
})
export class RecallTraceabilityModule {}
