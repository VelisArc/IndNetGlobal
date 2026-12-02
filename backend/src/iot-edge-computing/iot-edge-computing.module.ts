import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { IotEdgeComputingController } from './iot-edge-computing.controller';
import { IotEdgeComputingService } from './iot-edge-computing.service';
import { AuditModule } from '../audit/audit.module';
import { WebhooksModule } from '../webhooks/webhooks.module';
import {
  EdgeDevice,
  EdgeDeployment,
  EdgeTelemetry,
  EdgeCommand,
  EdgeAlert,
} from './entities';

@Module({
  imports: [
    AuditModule,
    WebhooksModule,
    TypeOrmModule.forFeature([
      EdgeDevice,
      EdgeDeployment,
      EdgeTelemetry,
      EdgeCommand,
      EdgeAlert,
    ]),
  ],
  controllers: [IotEdgeComputingController],
  providers: [IotEdgeComputingService],
  exports: [IotEdgeComputingService],
})
export class IotEdgeComputingModule {}
