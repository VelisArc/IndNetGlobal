import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import {
  IoTDevice,
  DeviceTelemetry,
  DeviceEvent,
  DeviceAlert,
  DeviceCommand,
  Firmware,
  FirmwareUpdate,
  IoTGateway,
  DeviceGroup,
  DeviceGroupMember,
  TelemetryAggregate,
  DigitalTwin,
} from './entities/iot.entity';
import { IoTIntegrationService } from './services/iot.service';
import { IoTController } from './controllers/iot.controller';
import { AuditModule } from '../audit/audit.module';
import { NotificationsModule } from '../notifications/notifications.module';
import { AuthModule } from '../auth/auth.module';
import { IamModule } from '../iam/iam.module';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      IoTDevice,
      DeviceTelemetry,
      DeviceEvent,
      DeviceAlert,
      DeviceCommand,
      Firmware,
      FirmwareUpdate,
      IoTGateway,
      DeviceGroup,
      DeviceGroupMember,
      TelemetryAggregate,
      DigitalTwin,
    ]),
    AuditModule,
    NotificationsModule,
    AuthModule,
    IamModule,
  ],
  controllers: [IoTController],
  providers: [IoTIntegrationService],
  exports: [IoTIntegrationService],
})
export class IoTIntegrationModule {}