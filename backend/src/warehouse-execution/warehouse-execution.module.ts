import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AuditModule } from '../audit/audit.module';
import {
  WmsCycleCount,
  WmsDockAppointment,
  WmsLocation,
  WmsLocationStock,
  WmsPackTask,
  WmsPickTask,
  WmsPutawayTask,
  WmsSlottingRule,
  WmsWave,
} from './entities/wms.entity';
import { WarehouseExecutionController } from './warehouse-execution.controller';
import { WarehouseExecutionService } from './warehouse-execution.service';

@Module({
  imports: [
    AuditModule,
    TypeOrmModule.forFeature([
      WmsLocation,
      WmsSlottingRule,
      WmsWave,
      WmsPickTask,
      WmsPackTask,
      WmsPutawayTask,
      WmsCycleCount,
      WmsDockAppointment,
      WmsLocationStock,
    ]),
  ],
  controllers: [WarehouseExecutionController],
  providers: [WarehouseExecutionService],
  exports: [WarehouseExecutionService],
})
export class WarehouseExecutionModule {}
