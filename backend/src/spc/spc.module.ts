import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AuditModule } from '../audit/audit.module';
import { NotificationsModule } from '../notifications/notifications.module';
import { OperationsModule } from '../operations/operations.module';
import { QualityModule } from '../quality/quality.module';
import { WebhooksModule } from '../webhooks/webhooks.module';
import {
  SpcCapabilityStudy,
  SpcControlChart,
  SpcGaugeRrStudy,
  SpcObservation,
  SpcViolation,
} from './entities';
import { SpcController } from './spc.controller';
import { SpcService } from './spc.service';

@Module({
  imports: [
    AuditModule,
    OperationsModule,
    NotificationsModule,
    QualityModule,
    WebhooksModule,
    TypeOrmModule.forFeature([
      SpcControlChart,
      SpcObservation,
      SpcViolation,
      SpcCapabilityStudy,
      SpcGaugeRrStudy,
    ]),
  ],
  controllers: [SpcController],
  providers: [SpcService],
  exports: [SpcService],
})
export class SpcModule {}
