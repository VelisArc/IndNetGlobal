import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AuditModule } from '../audit/audit.module';
import { RevenueContract } from './entities/revenue-contract.entity';
import { RevenuePerformanceObligation } from './entities/revenue-performance-obligation.entity';
import { RevenueRecognitionSchedule } from './entities/revenue-recognition-schedule.entity';
import { RevenueRecognitionController } from './revenue-recognition.controller';
import { RevenueRecognitionService } from './revenue-recognition.service';

@Module({
  imports: [
    AuditModule,
    TypeOrmModule.forFeature([
      RevenueContract,
      RevenuePerformanceObligation,
      RevenueRecognitionSchedule,
    ]),
  ],
  controllers: [RevenueRecognitionController],
  providers: [RevenueRecognitionService],
  exports: [RevenueRecognitionService],
})
export class RevenueRecognitionModule {}
