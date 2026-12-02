import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { HttpModule } from '@nestjs/axios';
import { ScheduleModule } from '@nestjs/schedule';

import {
  IoTDevice,
  IoTTelemetry,
  IoTAlert,
  IoTDeviceCommand,
  IoTDigitalTwin,
  IoTTwinTemplate,
  IoTEdgeModule,
  IoTAnalyticsJob,
  IoTFleetManagement,
} from './entities';

import { IoTDigitalTwinService } from './iot-digital-twin.service';
import { IoTDigitalTwinController } from './iot-digital-twin.controller';
import { AuditModule } from '../audit/audit.module';
import { NotificationsModule } from '../notifications/notifications.module';
import { AuthModule } from '../auth/auth.module';
import { WarehouseManagementModule } from '../warehouse-management/warehouse-management.module';
import { AdvancedAnalyticsPlatformModule } from '../advanced-analytics-platform/advanced-analytics-platform.module';
import { MLOpsPlatformModule } from '../mlops-platform/mlops-platform.module';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      IoTDevice,
      IoTTelemetry,
      IoTAlert,
      IoTDeviceCommand,
      IoTDigitalTwin,
      IoTTwinTemplate,
      IoTEdgeModule,
      IoTAnalyticsJob,
      IoTFleetManagement,
    ]),
    HttpModule,
    ScheduleModule.forRoot(),
    AuditModule,
    NotificationsModule,
    AuthModule,
    WarehouseManagementModule,
    AdvancedAnalyticsPlatformModule,
    MLOpsPlatformModule,
  ],
  controllers: [IoTDigitalTwinController],
  providers: [IoTDigitalTwinService],
  exports: [IoTDigitalTwinService],
})
export class IoTDigitalTwinModule {}