import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AuditModule } from '../audit/audit.module';
import { IoTDevice } from './entities/iot-device.entity';
import { IoTEdgeController } from './iot-edge.controller';
import { IoTEdgeService } from './iot-edge.service';

@Module({
  imports: [
    AuditModule,
    TypeOrmModule.forFeature([IoTDevice]),
  ],
  controllers: [IoTEdgeController],
  providers: [IoTEdgeService],
  exports: [IoTEdgeService],
})
export class IoTEdgeModule {}
