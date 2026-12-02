import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ScheduleModule } from '@nestjs/schedule';
import {
  AnomalyDetectionRule,
  AnomalyRecord,
  AnomalyFeedback,
} from './entities';
import { AnomalyDetectionService } from './anomaly-detection.service';
import { AnomalyDetectionController } from './anomaly-detection.controller';
import { AuditModule } from '../audit/audit.module';

@Module({
  imports: [
    ScheduleModule.forRoot(),
    TypeOrmModule.forFeature([
      AnomalyDetectionRule,
      AnomalyRecord,
      AnomalyFeedback,
    ]),
    AuditModule,
  ],
  providers: [AnomalyDetectionService],
  controllers: [AnomalyDetectionController],
  exports: [AnomalyDetectionService],
})
export class AnomalyDetectionModule {}
