import { Module } from '@nestjs/common';
import { ScheduleModule } from '@nestjs/schedule';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AuditModule } from '../audit/audit.module';
import { NotificationsModule } from '../notifications/notifications.module';
import { QualityModule } from '../quality/quality.module';
import { WebhooksModule } from '../webhooks/webhooks.module';
import { CalibrationController } from './calibration.controller';
import { CalibrationScheduler } from './calibration.scheduler';
import { CalibrationService } from './calibration.service';
import { CalEvent, CalInstrument, CalOotAssessment } from './entities';

@Module({
  imports: [
    ScheduleModule.forRoot(),
    TypeOrmModule.forFeature([CalInstrument, CalEvent, CalOotAssessment]),
    AuditModule,
    QualityModule,
    NotificationsModule,
    WebhooksModule,
  ],
  controllers: [CalibrationController],
  providers: [CalibrationService, CalibrationScheduler],
  exports: [CalibrationService],
})
export class CalibrationModule {}
