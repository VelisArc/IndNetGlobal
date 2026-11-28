import { Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { EquipmentEntity } from '../entities/equipment.entity';
import { SensorReadingEntity, SensorStatus } from '../entities/sensor-reading.entity';
import { FailurePredictionEntity, PredictionType, PredictionStatus, PredictionSeverity } from '../entities/failure-prediction.entity';
import { MaintenanceTaskEntity, MaintenanceType, MaintenancePriority, MaintenanceStatus } from '../entities/maintenance-task.entity';
import { SensorDataService } from './sensor-data.service';
import { EquipmentMonitoringService } from './equipment-monitoring.service';
import { EventEmitter2 } from '@nestjs/event-emitter';

interface PredictionInput {
  equipmentId: string;
  sensorData: Array<{
    sensorId: string;
    sensorType: string;
    values: number[];
    timestamps: Date[];
  }>;
  equipmentSpecs: EquipmentEntity['specifications'];
  operatingParams: EquipmentEntity['operating_parameters'];
}

@Injectable()
export class FailurePredictionService {
  private readonly logger = new Logger(FailurePredictionService.name);
  private models = new Map<string, any>(); // Model cache

  constructor(
    @InjectRepository(FailurePredictionEntity)
    private readonly predictionRepo: Repository<FailurePredictionEntity>,
    @InjectRepository(MaintenanceTaskEntity)
    private readonly taskRepo: Repository<MaintenanceTaskEntity>,
    @InjectRepository(EquipmentEntity)
    private readonly equipmentRepo: Repository<EquipmentEntity>,
    @InjectRepository(SensorReadingEntity)
    private readonly readingRepo: Repository<SensorReadingEntity>,
    private readonly sensorDataService: SensorDataService,
    private readonly monitoringService: EquipmentMonitoringService,
    private readonly eventEmitter: EventEmitter2,
  ) {}

  async predictFailures(equipmentId: string): Promise<FailurePredictionEntity[]> {
    const equipment = await this.equipmentRepo.findOne({
      where: { id: equipmentId },
      relations: ['sensor_config'],
    });

    if (!equipment) throw new Error(`Equipment ${equipmentId} not found`);

    // Get recent sensor data
    const sensorData = await this.sensorDataService.getEquipmentHealthData(equipmentId, 168); // 1 week

    const predictions: FailurePredictionEntity[] = [];

    // Run different prediction models
    predictions.push(...await this.predictDegradation(equipment, sensorData));
    predictions.push(...await this.predictAnomalies(equipment, sensorData));
    predictions.push(...await this.predictRemainingLife(equipment, sensorData));
    predictions.push(...await this.predictPerformanceDrop(equipment, sensorData));

    // Save predictions
    for (const prediction of predictions) {
      await this.predictionRepo.save(prediction);
      this.eventEmitter.emit('pm.prediction.created', {
        predictionId: prediction.id,
        equipmentId,
        type: prediction.prediction_type,
        severity: prediction.severity,
        confidence: prediction.confidence,
      });
    }

    return predictions;
  }

  private async predictDegradation(
    equipment: EquipmentEntity,
    sensorData: any
  ): Promise<FailurePredictionEntity[]> {
    const predictions: FailurePredictionEntity[] = [];

    for (const sensor of sensorData.sensors) {
      // Check for degrading trends
      if (sensor.trend === 'up' && sensor.changePercent > 20) {
        const severity = sensor.changePercent > 50 ? PredictionSeverity.CRITICAL :
                        sensor.changePercent > 35 ? PredictionSeverity.HIGH : PredictionSeverity.MEDIUM;

        const prediction = this.predictionRepo.create({
          equipment_id: equipment.id,
          prediction_type: PredictionType.DEGRADATION,
          title: `${sensor.sensorType} degrading trend detected`,
          description: `${sensor.sensorName} has increased by ${sensor.changePercent.toFixed(1)}% over the past week`,
          status: PredictionStatus.ACTIVE,
          severity,
          confidence: Math.min(0.9, 0.5 + sensor.changePercent / 100),
          predicted_failure_at: this.estimateFailureTime(sensor.changePercent),
          contributing_factors: [{
            factor: sensor.sensorType,
            sensor_id: sensor.sensorId,
            current_value: sensor.latestValue,
            threshold_value: sensor.latestValue * 1.5,
            weight: 0.8,
            trend: sensor.trend,
          }],
          affected_components: this.getAffectedComponents(equipment.type, sensor.sensorType),
          recommended_actions: this.getRecommendedActions(severity, sensor.sensorType),
          model_name: 'degradation_trend_v1',
          model_version: '1.0.0',
        });

        predictions.push(prediction);
      }
    }

    return predictions;
  }

  private async predictAnomalies(
    equipment: EquipmentEntity,
    sensorData: any
  ): Promise<FailurePredictionEntity[]> {
    const predictions: FailurePredictionEntity[] = [];

    for (const sensor of sensorData.sensors) {
      if (sensor.status === SensorStatus.CRITICAL || sensor.status === SensorStatus.WARNING) {
        const severity = sensor.status === SensorStatus.CRITICAL ? PredictionSeverity.CRITICAL : PredictionSeverity.HIGH;

        const prediction = this.predictionRepo.create({
          equipment_id: equipment.id,
          prediction_type: PredictionType.ANOMALY,
          title: `${sensor.sensorType} anomaly detected`,
          description: `${sensor.sensorName} reading (${sensor.latestValue}) exceeds ${sensor.status} threshold`,
          status: PredictionStatus.ACTIVE,
          severity,
          confidence: sensor.status === SensorStatus.CRITICAL ? 0.95 : 0.85,
          predicted_failure_at: new Date(Date.now() + 24 * 60 * 60 * 1000), // Within 24 hours
          contributing_factors: [{
            factor: sensor.sensorType,
            sensor_id: sensor.sensorId,
            current_value: sensor.latestValue,
            threshold_value: sensor.latestValue,
            weight: 1.0,
            trend: sensor.trend,
          }],
          affected_components: this.getAffectedComponents(equipment.type, sensor.sensorType),
          recommended_actions: [{
            action: `Inspect ${sensor.sensorName} sensor and related components`,
            priority: severity === PredictionSeverity.CRITICAL ? 'immediate' : 'urgent',
            estimated_cost: 500,
            estimated_downtime_hours: severity === PredictionSeverity.CRITICAL ? 4 : 2,
          }],
          model_name: 'threshold_anomaly_v1',
          model_version: '1.0.0',
        });

        predictions.push(prediction);
      }
    }

    return predictions;
  }

  private async predictRemainingLife(
    equipment: EquipmentEntity,
    sensorData: any
  ): Promise<FailurePredictionEntity[]> {
    const predictions: FailurePredictionEntity[] = [];

    // Estimate remaining useful life based on operating hours and condition
    const preventiveInterval = equipment.maintenance_config?.preventive_interval_hours || 2000;
    const hoursUsed = equipment.hours_since_maintenance;
    const usageRatio = hoursUsed / preventiveInterval;

    if (usageRatio > 0.8) {
      const remainingDays = Math.max(1, Math.round((preventiveInterval - hoursUsed) / 24));
      const severity = usageRatio > 1.0 ? PredictionSeverity.CRITICAL :
                      usageRatio > 0.95 ? PredictionSeverity.HIGH : PredictionSeverity.MEDIUM;

      const prediction = this.predictionRepo.create({
        equipment_id: equipment.id,
        prediction_type: PredictionType.REMAINING_LIFE,
        title: 'Preventive maintenance due',
        description: `Equipment has operated ${hoursUsed} hours since last maintenance (${(usageRatio * 100).toFixed(1)}% of interval)`,
        status: PredictionStatus.ACTIVE,
        severity,
        confidence: 0.9,
        predicted_failure_window_start: new Date(Date.now() + remainingDays * 24 * 60 * 60 * 1000),
        predicted_failure_window_end: new Date(Date.now() + (remainingDays + 7) * 24 * 60 * 60 * 1000),
        remaining_useful_life_days: remainingDays,
        contributing_factors: [{
          factor: 'operating_hours',
          current_value: hoursUsed,
          threshold_value: preventiveInterval,
          weight: 1.0,
          trend: 'increasing',
        }],
        affected_components: ['all'],
        recommended_actions: [{
          action: 'Schedule preventive maintenance',
          priority: severity === PredictionSeverity.CRITICAL ? 'immediate' : 'scheduled',
          estimated_cost: 1000,
          estimated_downtime_hours: 4,
          required_skills: equipment.maintenance_config?.required_skills || [],
        }],
        model_name: 'remaining_life_v1',
        model_version: '1.0.0',
      });

      predictions.push(prediction);
    }

    return predictions;
  }

  private async predictPerformanceDrop(
    equipment: EquipmentEntity,
    sensorData: any
  ): Promise<FailurePredictionEntity[]> {
    const predictions: FailurePredictionEntity[] = [];

    // Check for multiple sensors showing degradation
    const degradingSensors = sensorData.sensors.filter(s =>
      s.trend === 'up' && s.changePercent > 10 && s.status !== SensorStatus.NORMAL
    );

    if (degradingSensors.length >= 2) {
      const avgChange = degradingSensors.reduce((sum, s) => sum + s.changePercent, 0) / degradingSensors.length;
      const severity = avgChange > 30 ? PredictionSeverity.HIGH : PredictionSeverity.MEDIUM;

      const prediction = this.predictionRepo.create({
        equipment_id: equipment.id,
        prediction_type: PredictionType.PERFORMANCE_DROP,
        title: 'Multi-sensor performance degradation',
        description: `${degradingSensors.length} sensors showing degradation (avg ${avgChange.toFixed(1)}%)`,
        status: PredictionStatus.ACTIVE,
        severity,
        confidence: Math.min(0.85, 0.6 + degradingSensors.length * 0.05),
        predicted_failure_at: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
        contributing_factors: degradingSensors.map(s => ({
          factor: s.sensorType,
          sensor_id: s.sensorId,
          current_value: s.latestValue,
          threshold_value: s.latestValue * 1.3,
          weight: 0.5,
          trend: s.trend === 'up' ? 'increasing' : s.trend === 'down' ? 'decreasing' : 'stable',
        })),
        affected_components: Array.from(new Set<string>(
          degradingSensors.flatMap((sensor: { sensorType: string }) => this.getAffectedComponents(equipment.type, sensor.sensorType)),
        )),
        recommended_actions: [{
          action: 'Comprehensive equipment inspection',
          priority: 'scheduled',
          estimated_cost: 2000,
          estimated_downtime_hours: 8,
        }],
        model_name: 'multi_sensor_performance_v1',
        model_version: '1.0.0',
      });

      predictions.push(prediction);
    }

    return predictions;
  }

  private estimateFailureTime(changePercent: number): Date {
    // Simple heuristic: higher change percent = sooner failure
    const days = Math.max(1, Math.round(30 - changePercent / 3));
    return new Date(Date.now() + days * 24 * 60 * 60 * 1000);
  }

  private getAffectedComponents(equipmentType: string, sensorType: string): string[] {
    const componentMap: Record<string, Record<string, string[]>> = {
      forklift: {
        vibration: ['mast', 'hydraulic_pump', 'drive_motor'],
        temperature: ['hydraulic_system', 'drive_motor', 'battery'],
        current: ['drive_motor', 'hydraulic_pump', 'control_system'],
      },
      conveyor: {
        vibration: ['bearings', 'gearbox', 'motor'],
        temperature: ['gearbox', 'motor', 'bearings'],
        speed: ['motor', 'vfd', 'encoder'],
      },
      agv: {
        vibration: ['drive_wheels', 'steering', 'battery'],
        temperature: ['battery', 'drive_motors', 'electronics'],
        current: ['drive_motors', 'battery', 'charger'],
      },
    };

    return componentMap[equipmentType]?.[sensorType] || ['general'];
  }

  private getRecommendedActions(severity: PredictionSeverity, sensorType: string): any[] {
    const baseActions = {
      immediate: [
        { action: `Emergency shutdown and inspect ${sensorType}`, priority: 'immediate' as const, estimated_cost: 5000, estimated_downtime_hours: 8 },
      ],
      urgent: [
        { action: `Schedule urgent maintenance for ${sensorType}`, priority: 'urgent' as const, estimated_cost: 2000, estimated_downtime_hours: 4 },
      ],
      scheduled: [
        { action: `Plan maintenance for ${sensorType} within 48 hours`, priority: 'scheduled' as const, estimated_cost: 1000, estimated_downtime_hours: 2 },
      ],
      monitor: [
        { action: `Increase monitoring frequency for ${sensorType}`, priority: 'monitor' as const, estimated_cost: 100, estimated_downtime_hours: 0 },
      ],
    };

    return baseActions[severity === PredictionSeverity.CRITICAL ? 'immediate' :
                       severity === PredictionSeverity.HIGH ? 'urgent' :
                       severity === PredictionSeverity.MEDIUM ? 'scheduled' : 'monitor'];
  }

  async getPredictions(equipmentId: string, filters?: {
    status?: PredictionStatus;
    type?: PredictionType;
    severity?: PredictionSeverity;
  }): Promise<FailurePredictionEntity[]> {
    const query = this.predictionRepo.createQueryBuilder('p')
      .where('p.equipment_id = :eqId', { eqId: equipmentId });

    if (filters?.status) {
      query.andWhere('p.status = :status', { status: filters.status });
    }
    if (filters?.type) {
      query.andWhere('p.prediction_type = :type', { type: filters.type });
    }
    if (filters?.severity) {
      query.andWhere('p.severity = :severity', { severity: filters.severity });
    }

    return query.orderBy('p.created_at', 'DESC').getMany();
  }

  async acknowledgePrediction(predictionId: string, userId: string): Promise<FailurePredictionEntity> {
    const prediction = await this.predictionRepo.findOne({ where: { id: predictionId } });
    if (!prediction) throw new Error(`Prediction ${predictionId} not found`);

    prediction.status = PredictionStatus.ACKNOWLEDGED;
    prediction.acknowledged_at = new Date();
    prediction.acknowledged_by = userId;

    return this.predictionRepo.save(prediction);
  }

  async resolvePrediction(predictionId: string, userId: string, notes: string, wasAccurate: boolean): Promise<FailurePredictionEntity> {
    const prediction = await this.predictionRepo.findOne({ where: { id: predictionId } });
    if (!prediction) throw new Error(`Prediction ${predictionId} not found`);

    prediction.status = PredictionStatus.RESOLVED;
    prediction.resolved_at = new Date();
    prediction.resolved_by = userId;
    prediction.resolution_notes = notes;
    prediction.feedback = {
      was_accurate: wasAccurate,
      notes,
    };

    return this.predictionRepo.save(prediction);
  }

  async createMaintenanceTaskFromPrediction(predictionId: string, userId: string): Promise<MaintenanceTaskEntity> {
    const prediction = await this.predictionRepo.findOne({ where: { id: predictionId } });
    if (!prediction) throw new Error(`Prediction ${predictionId} not found`);

    const equipment = await this.equipmentRepo.findOne({ where: { id: prediction.equipment_id } });
    if (!equipment) throw new Error(`Equipment not found`);

    const recommendedAction = prediction.recommended_actions?.[0];

    const task = this.taskRepo.create({
      equipment_id: equipment.id,
      prediction_id: prediction.id,
      title: prediction.title,
      description: prediction.description,
      type: MaintenanceType.PREDICTIVE,
      status: MaintenanceStatus.SCHEDULED,
      priority: this.mapSeverityToPriority(prediction.severity),
      scheduled_at: new Date(),
      due_at: prediction.predicted_failure_at || new Date(Date.now() + 48 * 60 * 60 * 1000),
      assigned_to: userId,
      created_by: userId,
      estimated_cost: recommendedAction?.estimated_cost || 1000,
      metadata: { from_prediction: predictionId },
    });

    return this.taskRepo.save(task);
  }

  private mapSeverityToPriority(severity: PredictionSeverity): MaintenancePriority {
    switch (severity) {
      case PredictionSeverity.CRITICAL: return MaintenancePriority.EMERGENCY;
      case PredictionSeverity.HIGH: return MaintenancePriority.URGENT;
      case PredictionSeverity.MEDIUM: return MaintenancePriority.HIGH;
      case PredictionSeverity.LOW: return MaintenancePriority.MEDIUM;
      default: return MaintenancePriority.LOW;
    }
  }

  async getPredictionAccuracy(organizationId: string, days = 30): Promise<{
    total: number;
    accurate: number;
    falsePositives: number;
    accuracyRate: number;
    byType: Record<PredictionType, { total: number; accurate: number }>;
    bySeverity: Record<PredictionSeverity, { total: number; accurate: number }>;
  }> {
    const cutoff = new Date(Date.now() - days * 24 * 60 * 60 * 1000);

    const predictions = await this.predictionRepo
      .createQueryBuilder('p')
      .innerJoin('p.equipment', 'e')
      .where('e.organization_id = :orgId', { orgId: organizationId })
      .andWhere('p.created_at >= :cutoff', { cutoff })
      .andWhere('p.status IN (:...statuses)', { statuses: [PredictionStatus.RESOLVED, PredictionStatus.FALSE_POSITIVE, PredictionStatus.CONFIRMED] })
      .getMany();

    const byType: Record<PredictionType, { total: number; accurate: number }> = {} as any;
    const bySeverity: Record<PredictionSeverity, { total: number; accurate: number }> = {} as any;

    let total = 0;
    let accurate = 0;
    let falsePositives = 0;

    for (const p of predictions) {
      total++;
      if (p.feedback?.was_accurate) {
        accurate++;
      } else if (p.status === PredictionStatus.FALSE_POSITIVE) {
        falsePositives++;
      }

      if (!byType[p.prediction_type]) byType[p.prediction_type] = { total: 0, accurate: 0 };
      byType[p.prediction_type].total++;
      if (p.feedback?.was_accurate) byType[p.prediction_type].accurate++;

      if (!bySeverity[p.severity]) bySeverity[p.severity] = { total: 0, accurate: 0 };
      bySeverity[p.severity].total++;
      if (p.feedback?.was_accurate) bySeverity[p.severity].accurate++;
    }

    return {
      total,
      accurate,
      falsePositives,
      accuracyRate: total > 0 ? accurate / total : 0,
      byType,
      bySeverity,
    };
  }
}
