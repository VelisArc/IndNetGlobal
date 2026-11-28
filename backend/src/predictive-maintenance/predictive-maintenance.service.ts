import { Injectable } from '@nestjs/common';
import { SensorDataService } from './services/sensor-data.service';
import { EquipmentMonitoringService } from './services/equipment-monitoring.service';
import { FailurePredictionService } from './services/failure-prediction.service';
import { MaintenanceSchedulingService } from './services/maintenance-scheduling.service';

@Injectable()
export class PredictiveMaintenanceService {
  constructor(
    private readonly sensorDataService: SensorDataService,
    private readonly equipmentMonitoringService: EquipmentMonitoringService,
    private readonly failurePredictionService: FailurePredictionService,
    private readonly maintenanceSchedulingService: MaintenanceSchedulingService,
  ) {}

  getSensorDataService(): SensorDataService {
    return this.sensorDataService;
  }

  getEquipmentMonitoringService(): EquipmentMonitoringService {
    return this.equipmentMonitoringService;
  }

  getFailurePredictionService(): FailurePredictionService {
    return this.failurePredictionService;
  }

  getMaintenanceSchedulingService(): MaintenanceSchedulingService {
    return this.maintenanceSchedulingService;
  }

  async getSystemHealth(): Promise<{
    equipment: { total: number; operational: number; warning: number; critical: number };
    sensors: { total: number; active: number; critical: number };
    predictions: { active: number; acknowledged: number; resolvedToday: number };
    tasks: { scheduled: number; inProgress: number; overdue: number; completedToday: number };
  }> {
    return {
      equipment: { total: 0, operational: 0, warning: 0, critical: 0 },
      sensors: { total: 0, active: 0, critical: 0 },
      predictions: { active: 0, acknowledged: 0, resolvedToday: 0 },
      tasks: { scheduled: 0, inProgress: 0, overdue: 0, completedToday: 0 },
    };
  }
}