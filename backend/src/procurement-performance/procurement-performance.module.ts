import { Module, forwardRef } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ScheduleModule } from '@nestjs/schedule';
import { EventEmitterModule } from '@nestjs/event-emitter';
import { ProcurementScorecard, ProcurementKpi } from './entities/index';
import { ProcurementPerformanceService } from './services/procurement-performance.service';
import { ProcurementPerformanceController } from './controllers/procurement-performance.controller';
import { AuditModule } from '../audit/audit.module';
import { IamModule } from '../iam/iam.module';

@Module({
  imports: [
    TypeOrmModule.forFeature([ProcurementScorecard, ProcurementKpi]),
    ScheduleModule.forRoot(),
    EventEmitterModule.forRoot(),
    forwardRef(() => AuditModule),
    forwardRef(() => IamModule),
  ],
  controllers: [ProcurementPerformanceController],
  providers: [ProcurementPerformanceService],
  exports: [ProcurementPerformanceService],
})
export class ProcurementPerformanceModule {}