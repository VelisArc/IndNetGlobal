import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { PredictiveMaintenanceService } from './predictive-maintenance.service';
import { PredictiveMaintenanceController } from './predictive-maintenance.controller';
import { SensorDataService } from './services/sensor-data.service';
import { EquipmentMonitoringService } from './services/equipment-monitoring.service';
import { FailurePredictionService } from './services/failure-prediction.service';
import { MaintenanceSchedulingService } from './services/maintenance-scheduling.service';
import { EquipmentEntity } from './entities/equipment.entity';
import { SensorReadingEntity } from './entities/sensor-reading.entity';
import { MaintenanceTaskEntity } from './entities/maintenance-task.entity';
import { FailurePredictionEntity } from './entities/failure-prediction.entity';
import { MaintenanceScheduleEntity } from './entities/maintenance-schedule.entity';

@Module({
  imports: [TypeOrmModule.forFeature([
    EquipmentEntity,
    SensorReadingEntity,
    MaintenanceTaskEntity,
    FailurePredictionEntity,
    MaintenanceScheduleEntity,
  ])],
  controllers: [PredictiveMaintenanceController],
  providers: [
    PredictiveMaintenanceService,
    SensorDataService,
    EquipmentMonitoringService,
    FailurePredictionService,
    MaintenanceSchedulingService,
  ],
  exports: [
    PredictiveMaintenanceService,
    SensorDataService,
    EquipmentMonitoringService,
    FailurePredictionService,
    MaintenanceSchedulingService,
  ],
})
export class PredictiveMaintenanceModule {}
