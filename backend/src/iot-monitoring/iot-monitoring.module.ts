import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AuditModule } from '../audit/audit.module';
import { IotDevice } from './entities/iot-device.entity';
import { IotSensorReading } from './entities/iot-sensor-reading.entity';
import { IotAlertRule } from './entities/iot-alert-rule.entity';
import { IotAlert } from './entities/iot-alert.entity';
import { IotMonitoringController } from './iot-monitoring.controller';
import { IotMonitoringService } from './iot-monitoring.service';

@Module({
  imports: [
    AuditModule,
    TypeOrmModule.forFeature([
      IotDevice,
      IotSensorReading,
      IotAlertRule,
      IotAlert,
    ]),
  ],
  controllers: [IotMonitoringController],
  providers: [IotMonitoringService],
  exports: [IotMonitoringService],
})
export class IotMonitoringModule {}
