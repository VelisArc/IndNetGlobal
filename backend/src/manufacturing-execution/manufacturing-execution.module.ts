import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ManufacturingExecutionService } from './services/manufacturing-execution.service';
import { ManufacturingExecutionController } from './controllers/manufacturing-execution.controller';
import { MESWorkOrder, MESWorkOrderOperation, MESResource, MESMaterialTransaction, MESQualityCheck, MESProductionSchedule, MESDowntimeEvent, MESOEEMetrics } from './entities/manufacturing.entity';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      MESWorkOrder,
      MESWorkOrderOperation,
      MESResource,
      MESMaterialTransaction,
      MESQualityCheck,
      MESProductionSchedule,
      MESDowntimeEvent,
      MESOEEMetrics,
    ]),
  ],
  controllers: [ManufacturingExecutionController],
  providers: [ManufacturingExecutionService],
  exports: [ManufacturingExecutionService, TypeOrmModule],
})
export class ManufacturingExecutionModule {}