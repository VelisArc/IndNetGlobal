import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';

import { AuditModule } from '../audit/audit.module';
import { WebhooksModule } from '../webhooks/webhooks.module';

import {
  IotAlert,
  IotAlertRule,
  IotCommand,
  IotDevice,
  IotTelemetry,
} from './entities/iot.entity';
import { IotController } from './iot.controller';
import { IotService } from './iot.service';

/**
 * IoT edge device registry, idempotent telemetry ingestion, alert rules and
 * outbound device commands. All state is tenant scoped and audited.
 */
@Module({
  imports: [
    AuditModule,
    WebhooksModule,
    TypeOrmModule.forFeature([IotDevice, IotTelemetry, IotAlertRule, IotAlert, IotCommand]),
  ],
  controllers: [IotController],
  providers: [IotService],
  exports: [IotService],
})
export class IotModule {}
